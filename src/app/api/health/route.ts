import { NextResponse } from "next/server";
import { dbMode, pingDb } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Uptime/health check for Render + monitoring (no secrets, no user data). */
export async function GET() {
  const started = Date.now();
  let db: "ok" | "error" = "ok";
  try {
    await pingDb();
  } catch {
    db = "error";
  }
  return NextResponse.json(
    {
      ok: db === "ok",
      service: "premkotha-website",
      version: "50.0.0",
      dbMode: dbMode(),
      db,
      dbMs: Date.now() - started,
      uptimeSec: Math.round(process.uptime()),
      time: new Date().toISOString(),
    },
    {
      status: db === "ok" ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
