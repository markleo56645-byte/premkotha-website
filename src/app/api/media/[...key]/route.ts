import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { b2Presign } from "@/lib/b2";
import { verifyMediaSig } from "@/lib/media-proxy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Media proxy + disk cache (v54). See src/lib/media-proxy.ts for why:
 * B2 free Class B cap (2,500 downloads/day) was exceeded, so each file
 * is fetched from B2 once per instance and served from
 * /tmp/premkotha-cache afterwards. Cache cap ~1.5GB, oldest-mtime
 * eviction. Range requests served from cache (206). Concurrent
 * same-key requests share one B2 fetch. If the cache write fails the
 * fetched bytes are served directly (stream-through).
 */

const CACHE_DIR = "/tmp/premkotha-cache";
const CACHE_CAP_BYTES = 1.5 * 1024 * 1024 * 1024;
const inflight = new Map<string, Promise<Buffer>>();

function cachePath(key: string): string {
  return path.join(CACHE_DIR, key);
}

async function evictIfNeeded(keep: string): Promise<void> {
  try {
    const files: { p: string; size: number; mtime: number }[] = [];
    let total = 0;
    const walk = async (dir: string): Promise<void> => {
      for (const e of await fs.promises.readdir(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) await walk(p);
        else {
          const st = await fs.promises.stat(p);
          files.push({ p, size: st.size, mtime: st.mtimeMs });
          total += st.size;
        }
      }
    };
    await walk(CACHE_DIR);
    if (total <= CACHE_CAP_BYTES) return;
    files.sort((a, b) => a.mtime - b.mtime);
    for (const f of files) {
      if (total <= CACHE_CAP_BYTES) break;
      if (f.p === keep) continue;
      await fs.promises.unlink(f.p).catch(() => {});
      total -= f.size;
    }
  } catch {
    /* eviction is best-effort */
  }
}

/** Fetch from B2 once (deduped), write cache best-effort, return bytes. */
function fetchAndCache(key: string): Promise<Buffer> {
  const existing = inflight.get(key);
  if (existing) return existing;
  const job = (async (): Promise<Buffer> => {
    const url = b2Presign("GET", key, 3600);
    if (!url) throw new Error("b2-not-configured");
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`b2-${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    try {
      const dest = cachePath(key);
      await fs.promises.mkdir(path.dirname(dest), { recursive: true });
      const tmp = `${dest}.${process.pid}.tmp`;
      await fs.promises.writeFile(tmp, buf);
      await fs.promises.rename(tmp, dest);
      void evictIfNeeded(dest);
    } catch {
      /* cache write failed: serve bytes directly */
    }
    return buf;
  })();
  inflight.set(key, job);
  job.finally(() => inflight.delete(key)).catch(() => {});
  return job;
}

type Source = { size: number; stream: (start: number, end: number) => ReadableStream };

async function openSource(key: string): Promise<Source> {
  const dest = cachePath(key);
  try {
    const st = await fs.promises.stat(dest);
    if (st.size > 0) {
      // Touch mtime so eviction is LRU-ish.
      const now = new Date();
      fs.promises.utimes(dest, now, now).catch(() => {});
      return {
        size: st.size,
        stream: (start, end) =>
          Readable.toWeb(fs.createReadStream(dest, { start, end })) as ReadableStream,
      };
    }
  } catch {
    /* cache miss */
  }
  const buf = await fetchAndCache(key);
  return {
    size: buf.length,
    stream: (start, end) =>
      new ReadableStream({
        start(controller) {
          controller.enqueue(buf.subarray(start, end + 1));
          controller.close();
        },
      }),
  };
}

function parseRange(header: string | null, size: number): [number, number] | null | "invalid" {
  if (!header) return null;
  const m = header.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (m[1] === "" && m[2] === "")) return "invalid";
  let start: number, end: number;
  if (m[1] === "") {
    const suffix = Number(m[2]);
    if (suffix <= 0) return "invalid";
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start > end || start >= size) return "invalid";
  return [start, end];
}

async function handle(req: Request, params: { key: string[] }): Promise<Response> {
  const key = params.key.join("/");
  const url = new URL(req.url);
  if (!verifyMediaSig(key, url.searchParams.get("exp"), url.searchParams.get("sig"))) {
    return new Response("Forbidden", { status: 403 });
  }
  const isPoster = key.endsWith(".jpg");
  let source: Source;
  try {
    source = await openSource(key);
  } catch {
    return new Response("Media temporarily unavailable", {
      status: 503,
      headers: { "Retry-After": "60" },
    });
  }
  const headers: Record<string, string> = {
    "Content-Type": isPoster ? "image/jpeg" : "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": isPoster
      ? "public, max-age=21600"
      : "private, max-age=3600",
  };
  const range = parseRange(req.headers.get("range"), source.size);
  if (range === "invalid") {
    return new Response(null, {
      status: 416,
      headers: { ...headers, "Content-Range": `bytes */${source.size}` },
    });
  }
  const [start, end] = range ?? [0, source.size - 1];
  headers["Content-Length"] = String(end - start + 1);
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${source.size}`;
  return new Response(req.method === "HEAD" ? null : source.stream(start, end), {
    status: range ? 206 : 200,
    headers,
  });
}

export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  return handle(req, await ctx.params);
}
export async function HEAD(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  return handle(req, await ctx.params);
}
