"use client";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/icons";
import type { PaymentRequest, Series, Settings } from "@/lib/types";
import { CONTENT_LANGUAGES, contentLanguageLabel, defaultSettings } from "@/lib/types";

/** Admin panel — only for Mark. Password gate via ADMIN_PASSWORD env var. */
export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [series, setSeries] = useState<Series[]>([]);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [msg, setMsg] = useState("");
  const [msgErr, setMsgErr] = useState(false);
  const [form, setForm] = useState({
    titleBn: "", titleHi: "", hookBn: "", hookHi: "",
    genreBn: "প্রেম", genreHi: "प्रेम", lang: "bn",
    episodeCount: 60, freeEpisodes: 5, coinCost: 20, videoUrl: "", posterUrl: "",
  });
  const [epForm, setEpForm] = useState({ seriesId: "", videoUrl: "", subtitleBn: "", subtitleHi: "" });
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [dbMode, setDbMode] = useState("");
  const [stats, setStats] = useState({ accounts: 0, guests: 0, pendingPayments: 0 });
  const [manageId, setManageId] = useState("");
  const [posterDraft, setPosterDraft] = useState<Record<string, string>>({});
  const [epDraft, setEpDraft] = useState<Record<string, string>>({});
  const [subDraft, setSubDraft] = useState<Record<string, { bn: string; hi: string }>>({});
  const [up, setUp] = useState({ seriesId: "", newTitle: "", episode: "" });
  const [upFile, setUpFile] = useState<File | null>(null);
  const [upBusy, setUpBusy] = useState(false);
  const [upPct, setUpPct] = useState(0);

  const headers = useCallback(
    () => ({ "Content-Type": "application/json", "x-admin-password": password }),
    [password]
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/series", { headers: headers() });
    if (!res.ok) {
      if (res.status === 401) { setAuthed(false); sessionStorage.removeItem("premkotha-admin"); }
      else { setMsg("Could not load — please try again"); setMsgErr(true); }
      return;
    }
    const data = await res.json();
    setSeries(data.series);
    setPayments(data.payments);
    if (data.settings) setSettings(data.settings);
    setDbMode(data.dbMode ?? "");
    if (data.stats) setStats(data.stats);
  }, [headers]);

  useEffect(() => {
    const saved = sessionStorage.getItem("premkotha-admin");
    if (saved) { setPassword(saved); setAuthed(true); }
  }, []);

  async function login() {
    const res = await fetch("/api/admin/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) { setError("Wrong password"); return; }
    sessionStorage.setItem("premkotha-admin", password);
    setAuthed(true);
    setError("");
  }

  useEffect(() => { if (authed) load(); }, [authed, load]);

  async function patch(body: object) {
    const res = await fetch("/api/admin/series", { method: "PATCH", headers: headers(), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg(`Error: ${data.error ?? res.status}`); setMsgErr(true); }
    else setMsgErr(false);
    load();
    return res.ok;
  }

  async function saveSettings() {
    if (await patch({ action: "updateSettings", settings })) {
      setMsg("Settings saved — prices and numbers are now live on the website.");
    }
  }

  function uploadPoster(seriesId: string, file: File) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 720 / img.width);
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      patch({ seriesId, posterUrl: dataUrl }).then((ok) =>
        ok && setMsg("Poster set."));
    };
    img.onerror = () => { URL.revokeObjectURL(url); setMsg("Could not read the image"); setMsgErr(true); };
    img.src = url;
  }

  // Upload Video (v23): file -> Cloudinary (unsigned preset) -> episode URL
  // saved through the same admin API, so website + Android app update together.
  async function uploadVideo() {
    const cloud = (settings.cloudinaryCloudName || "").trim();
    const preset = (settings.cloudinaryUploadPreset || "").trim();
    if (!cloud || !preset) {
      setMsg("Video upload is not set up yet: enter the Cloudinary cloud name and upload preset in Settings below, save, then upload.");
      setMsgErr(true); return;
    }
    if (!upFile) { setMsg("Choose a video file first"); setMsgErr(true); return; }
    if (!up.seriesId && !up.newTitle.trim()) {
      setMsg("Select a series or enter a new series title"); setMsgErr(true); return;
    }
    setUpBusy(true); setUpPct(0); setMsgErr(false);
    try {
      const url = await new Promise<string>((resolve, reject) => {
        const fd = new FormData();
        fd.append("file", upFile);
        fd.append("upload_preset", preset);
        fd.append("folder", "premkotha");
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloud)}/video/upload`);
        xhr.upload.onprogress = (e) => { if (e.lengthComputable) setUpPct(Math.round((e.loaded / e.total) * 100)); };
        xhr.onload = () => {
          try {
            const d = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300 && d.secure_url) resolve(d.secure_url);
            else reject(new Error(d?.error?.message || `Upload failed (${xhr.status})`));
          } catch { reject(new Error(`Upload failed (${xhr.status})`)); }
        };
        xhr.onerror = () => reject(new Error("Upload failed — check your connection"));
        xhr.send(fd);
      });
      let seriesId = up.seriesId;
      if (!seriesId) {
        const res = await fetch("/api/admin/series", { method: "POST", headers: headers(),
          body: JSON.stringify({ titleBn: up.newTitle.trim(), titleHi: up.newTitle.trim(),
            lang: "bn", episodeCount: 1, freeEpisodes: 5, coinCost: 20, videoUrl: url }) });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || "Could not create the series");
        seriesId = d.series.id;
      } else if (up.episode.trim()) {
        const ok = await patch({ action: "updateEpisode", seriesId,
          episode: Number(up.episode), videoUrl: url });
        if (!ok) throw new Error("Uploaded, but saving the episode failed — paste the URL manually");
      } else {
        const res = await fetch("/api/admin/series", { method: "POST", headers: headers(),
          body: JSON.stringify({ action: "addEpisode", seriesId, videoUrl: url }) });
        if (!res.ok) throw new Error("Uploaded, but saving the episode failed — paste the URL manually");
      }
      setMsg("Video uploaded and published — it is now live on the website and in the Android app.");
      setUpFile(null); load();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Upload failed"); setMsgErr(true);
    } finally { setUpBusy(false); }
  }

  async function addSeries() {
    if (!form.titleBn.trim()) { setMsg("Enter the series title"); setMsgErr(true); return; }
    const res = await fetch("/api/admin/series", {
      method: "POST", headers: headers(), body: JSON.stringify(form),
    });
    const data = await res.json();
    setMsg(res.ok ? `Series added: ${data.series.titleBn}` : `Error: ${data.error}`);
    setMsgErr(!res.ok);
    if (res.ok) load();
  }

  async function addEpisode() {
    const res = await fetch("/api/admin/series", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ action: "addEpisode", ...epForm }),
    });
    const data = await res.json();
    setMsg(res.ok ? "Episode added" : `Error: ${data.error}`);
    setMsgErr(!res.ok);
    if (res.ok) load();
  }

  if (!authed) {
    return (
      <div className="admin-wrap" style={{ maxWidth: 460 }}>
        <Logo size={40} />
        <h1 style={{ marginTop: 18 }}>Admin Panel</h1>
        <p className="admin-sub">For Mark only. Enter the admin password.</p>
        <div className="admin-card">
          <label className="fl">Password</label>
          <input className="field" type="password" value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()} />
          {error && <p style={{ color: "var(--pink2)", marginTop: 10, fontSize: 14 }}>{error}</p>}
          <button className="primary-btn" style={{ marginTop: 16 }} onClick={login}>Login</button>
        </div>
      </div>
    );
  }

  const f = (k: keyof typeof form) => ({
    value: form[k] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm({ ...form, [k]: e.target.value }),
  });

  return (
    <div className="admin-wrap">
      <Logo size={36} />
      <h1 style={{ marginTop: 14 }}>Prem<span className="kotha">Kotha</span> Admin</h1>
      <p className="admin-sub">Add series/episodes, set free episodes, publish, and approve bKash/Nagad payments.
        <br />Database: <b>{dbMode === "postgres" ? "PostgreSQL (permanent)" : "JSON (local testing only)"}</b>
        {" "}· Account: {stats.accounts} · Guests: {stats.guests} · Pending payment: {stats.pendingPayments}</p>
      {msg && <p role="status" style={{ color: msgErr ? "var(--pink2)" : "#4ade80", marginBottom: 16, fontWeight: 600 }}>{msg}</p>}
      <button className="small-btn" style={{ marginBottom: 16 }} onClick={() => {
        sessionStorage.removeItem("premkotha-admin"); setAuthed(false); setPassword("");
      }}>Logout</button>

      <div className="admin-card">
        <h2>Prices &amp; payment numbers</h2>
        <div className="form-grid">
          <div><label className="fl">VIP price (৳/month)</label>
            <input className="field" type="number" min={0} value={settings.vipPriceBdt}
              onChange={(e) => setSettings({ ...settings, vipPriceBdt: Number(e.target.value) })} /></div>
          <div><label className="fl">Notification coin (one-time)</label>
            <input className="field" type="number" min={0} value={settings.notificationCoinReward ?? 20}
              onChange={(e) => setSettings({ ...settings, notificationCoinReward: Number(e.target.value) })} /></div>
          <div><label className="fl">Ad coin (each time)</label>
            <input className="field" type="number" min={0} value={settings.adCoinReward}
              onChange={(e) => setSettings({ ...settings, adCoinReward: Number(e.target.value) })} /></div>
          <div><label className="fl">Your bKash number (viewers send money here)</label>
            <input className="field" inputMode="tel" placeholder="01XXXXXXXXX" value={settings.bkashNumber}
              onChange={(e) => setSettings({ ...settings, bkashNumber: e.target.value })} /></div>
          <div><label className="fl">Android app version code (update notice)</label>
            <input className="field" type="number" min={0} value={settings.appVersionCode ?? 7}
              onChange={(e) => setSettings({ ...settings, appVersionCode: Number(e.target.value) })} /></div>
          <div><label className="fl">Android app version name</label>
            <input className="field" placeholder="7.0" value={settings.appVersionName ?? "7.0"}
              onChange={(e) => setSettings({ ...settings, appVersionName: e.target.value })} /></div>
          <div><label className="fl">Android app download link</label>
            <input className="field" placeholder="https://…" value={settings.appDownloadUrl ?? ""}
              onChange={(e) => setSettings({ ...settings, appDownloadUrl: e.target.value })} /></div>
          <div><label className="fl">Your Nagad number</label>
            <input className="field" inputMode="tel" placeholder="01XXXXXXXXX" value={settings.nagadNumber}
              onChange={(e) => setSettings({ ...settings, nagadNumber: e.target.value })} /></div>
          <div><label className="fl">Cloudinary cloud name (video upload)</label>
            <input className="field" placeholder="e.g. dxxxxxxx" value={settings.cloudinaryCloudName ?? ""}
              onChange={(e) => setSettings({ ...settings, cloudinaryCloudName: e.target.value })} /></div>
          <div><label className="fl">Cloudinary upload preset (unsigned)</label>
            <input className="field" placeholder="e.g. premkotha_unsigned" value={settings.cloudinaryUploadPreset ?? ""}
              onChange={(e) => setSettings({ ...settings, cloudinaryUploadPreset: e.target.value })} /></div>
        </div>
        <h3 style={{ margin: "18px 0 10px", fontSize: 15 }}>Coin packs</h3>
        {settings.coinPacks.map((pack, i) => (
          <div key={pack.id} className="form-grid" style={{ marginBottom: 10 }}>
            <div><label className="fl">Coin</label>
              <input className="field" type="number" value={pack.coins} onChange={(e) => {
                const coinPacks = [...settings.coinPacks];
                coinPacks[i] = { ...pack, coins: Number(e.target.value) };
                setSettings({ ...settings, coinPacks });
              }} /></div>
            <div><label className="fl">Bonus coins</label>
              <input className="field" type="number" value={pack.bonus} onChange={(e) => {
                const coinPacks = [...settings.coinPacks];
                coinPacks[i] = { ...pack, bonus: Number(e.target.value) };
                setSettings({ ...settings, coinPacks });
              }} /></div>
            <div><label className="fl">Price (৳)</label>
              <input className="field" type="number" value={pack.priceBdt} onChange={(e) => {
                const coinPacks = [...settings.coinPacks];
                coinPacks[i] = { ...pack, priceBdt: Number(e.target.value) };
                setSettings({ ...settings, coinPacks });
              }} /></div>
          </div>
        ))}
        <h3 style={{ margin: "18px 0 10px", fontSize: 15 }}>Check-in coins (Day 1–7 streak)</h3>
        <div className="form-grid">
          {settings.checkinRewards.map((r, i) => (
            <div key={i}><label className="fl">Day {i + 1}</label>
              <input className="field" type="number" min={0} value={r} onChange={(e) => {
                const checkinRewards = [...settings.checkinRewards];
                checkinRewards[i] = Number(e.target.value);
                setSettings({ ...settings, checkinRewards });
              }} /></div>
          ))}
        </div>
        <button className="primary-btn" style={{ marginTop: 8 }} onClick={saveSettings}>
          Save Settings
        </button>
      </div>

      <div className="admin-card">
        <h2>Series ({series.length})</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table">
            <thead><tr>
              <th>Series</th><th>Language</th><th>Episodes</th><th>Free</th><th>Coin</th><th>Views (real)</th><th>Status</th><th></th>
            </tr></thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.id}>
                  <td><div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    {s.posterUrl && <img className="admin-thumb" src={s.posterUrl} alt="" />}
                    <span><b>{s.titleBn}</b><br /><span style={{ color: "var(--muted2)", fontSize: 12 }}>{s.id}</span></span>
                  </div></td>
                  <td>{contentLanguageLabel(s.lang)}</td>
                  <td>{s.episodes.length}</td>
                  <td>
                    <input className="field" style={{ width: 64, padding: "7px 9px" }} type="number"
                      defaultValue={s.freeEpisodes}
                      onBlur={(e) => patch({ seriesId: s.id, freeEpisodes: Number(e.target.value) })} />
                  </td>
                  <td>
                    <input className="field" style={{ width: 64, padding: "7px 9px" }} type="number"
                      defaultValue={s.coinCost}
                      onBlur={(e) => patch({ seriesId: s.id, coinCost: Number(e.target.value) })} />
                  </td>
                  <td>{s.viewCount ?? 0}</td>
                  <td><span className={`pill ${s.published ? "on" : "off"}`}>{s.published ? "Published" : "Hidden"}</span></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="small-btn" style={{ marginRight: 8 }}
                      onClick={() => setManageId(manageId === s.id ? "" : s.id)}>
                      Poster/Episodes
                    </button>
                    <button className="small-btn"
                      onClick={() => patch({ seriesId: s.id, published: !s.published })}>
                      {s.published ? "Unpublish" : "Publish"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {series.filter((s) => s.id === manageId).map((s) => (
        <div className="admin-card" key={s.id}>
          <h2>{s.titleBn} — Poster &amp; episode videos</h2>
          <div className="form-grid">
            <div className="full"><label className="fl">Poster URL (https://… or /posters/…)</label>
              <input className="field" placeholder="https://…"
                value={posterDraft[s.id] ?? (s.posterUrl?.startsWith("data:") ? "" : s.posterUrl ?? "")}
                onChange={(e) => setPosterDraft({ ...posterDraft, [s.id]: e.target.value })} /></div>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
            <button className="small-btn gold"
              onClick={() => patch({ seriesId: s.id, posterUrl: posterDraft[s.id] ?? "" })
                .then((ok) => ok && setMsg("Poster URL set."))}>
              Save Poster URL
            </button>
            <label className="small-btn" style={{ cursor: "pointer" }}>
              Upload Image
              <input type="file" accept="image/*" style={{ display: "none" }}
                onChange={(e) => e.target.files?.[0] && uploadPoster(s.id, e.target.files[0])} />
            </label>
          </div>
          <h3 style={{ margin: "20px 0 6px", fontSize: 15 }}>
            Episode video URLs ({s.episodes.length} episodes) — paste the real drama HLS/MP4 links
          </h3>
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {s.episodes.map((ep) => {
              const key = `${s.id}:${ep.n}`;
              return (
                <div className="ep-row" key={key}>
                  <b>Episode {ep.n}</b>
                  <input className="field" placeholder="https://…/episode.m3u8 or .mp4"
                    value={epDraft[key] ?? ep.videoUrl}
                    onChange={(e) => setEpDraft({ ...epDraft, [key]: e.target.value })} />
                  <button className="small-btn gold"
                    onClick={() => patch({ action: "updateEpisode", seriesId: s.id, episode: ep.n, videoUrl: epDraft[key] ?? ep.videoUrl })
                      .then((ok) => ok && setMsg(`Episode ${ep.n} video set.`))}>
                    Save
                  </button>
                  <input className="field" placeholder="Subtitle (Bangla)" aria-label={`Episode ${ep.n} Bangla subtitle`}
                    value={subDraft[key]?.bn ?? ep.subtitleBn}
                    onChange={(e) => setSubDraft({ ...subDraft, [key]: { bn: e.target.value, hi: subDraft[key]?.hi ?? ep.subtitleHi } })} />
                  <input className="field" placeholder="Subtitle (Hindi)" aria-label={`Episode ${ep.n} Hindi subtitle`}
                    value={subDraft[key]?.hi ?? ep.subtitleHi}
                    onChange={(e) => setSubDraft({ ...subDraft, [key]: { bn: subDraft[key]?.bn ?? ep.subtitleBn, hi: e.target.value } })} />
                  <button className="small-btn"
                    onClick={() => patch({ action: "updateEpisode", seriesId: s.id, episode: ep.n,
                      subtitleBn: subDraft[key]?.bn ?? ep.subtitleBn,
                      subtitleHi: subDraft[key]?.hi ?? ep.subtitleHi })
                      .then((ok) => ok && setMsg(`Episode ${ep.n} subtitles set.`))}>
                    Save Subtitles
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="admin-card">
        <h2>Upload Video</h2>
        <p className="admin-sub">Upload an episode video file. It goes to Cloudinary storage and
          appears on the website and in the Android app together.</p>
        {(!settings.cloudinaryCloudName || !settings.cloudinaryUploadPreset) && (
          <p style={{ color: "var(--pink2)", fontWeight: 600 }}>
            Not set up yet: enter the Cloudinary cloud name and unsigned upload preset in
            Prices &amp; payment numbers above and press Save Settings first.
          </p>
        )}
        <div className="form-grid">
          <div><label className="fl">Series</label>
            <select className="field" value={up.seriesId}
              onChange={(e) => setUp({ ...up, seriesId: e.target.value })}>
              <option value="">— New series (enter title) —</option>
              {series.map((s) => <option key={s.id} value={s.id}>{s.titleBn}</option>)}
            </select></div>
          <div><label className="fl">New series title (if new)</label>
            <input className="field" value={up.newTitle}
              onChange={(e) => setUp({ ...up, newTitle: e.target.value })} /></div>
          <div><label className="fl">Episode number (blank = add as next episode)</label>
            <input className="field" type="number" min={1} value={up.episode}
              onChange={(e) => setUp({ ...up, episode: e.target.value })} /></div>
          <div><label className="fl">Video file (MP4)</label>
            <input className="field" type="file" accept="video/*"
              onChange={(e) => setUpFile(e.target.files?.[0] ?? null)} /></div>
        </div>
        {upBusy && <p style={{ fontWeight: 600 }}>Uploading… {upPct}%</p>}
        <button className="primary-btn" style={{ marginTop: 18 }} disabled={upBusy} onClick={uploadVideo}>
          {upBusy ? `Uploading… ${upPct}%` : "Upload Video"}
        </button>
      </div>

      <div className="admin-card">
        <h2>Add Series</h2>
        <div className="form-grid">
          <div><label className="fl">Title (Bangla / main) *</label><input className="field" {...f("titleBn")} /></div>
          <div><label className="fl">Title (Hindi)</label><input className="field" {...f("titleHi")} /></div>
          <div className="full"><label className="fl">Hook line (Bangla / main)</label><input className="field" {...f("hookBn")} /></div>
          <div className="full"><label className="fl">Hook line (Hindi)</label><input className="field" {...f("hookHi")} /></div>
          <div><label className="fl">Genre (Bangla / main)</label><input className="field" {...f("genreBn")} /></div>
          <div><label className="fl">Genre (Hindi)</label><input className="field" {...f("genreHi")} /></div>
          <div><label className="fl">Language</label>
            <select className="field" {...f("lang")}>
              {CONTENT_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select></div>
          <div><label className="fl">Total Episodes</label><input className="field" type="number" {...f("episodeCount")} /></div>
          <div><label className="fl">Free Episodes</label><input className="field" type="number" {...f("freeEpisodes")} /></div>
          <div><label className="fl">Coins per episode</label><input className="field" type="number" {...f("coinCost")} /></div>
          <div className="full"><label className="fl">Video URL (HLS .m3u8 / MP4 — from storage/CDN)</label>
            <input className="field" placeholder="https://…" {...f("videoUrl")} /></div>
          <div className="full"><label className="fl">Poster URL (optional)</label>
            <input className="field" placeholder="https://…" {...f("posterUrl")} /></div>
        </div>
        <button className="primary-btn" style={{ marginTop: 18 }} onClick={addSeries}>Add Series</button>
      </div>

      <div className="admin-card">
        <h2>Add Episode</h2>
        <div className="form-grid">
          <div><label className="fl">Series</label>
            <select className="field" value={epForm.seriesId}
              onChange={(e) => setEpForm({ ...epForm, seriesId: e.target.value })}>
              <option value="">— Select —</option>
              {series.map((s) => <option key={s.id} value={s.id}>{s.titleBn}</option>)}
            </select></div>
          <div><label className="fl">Video URL (HLS/MP4) *</label>
            <input className="field" placeholder="https://…" value={epForm.videoUrl}
              onChange={(e) => setEpForm({ ...epForm, videoUrl: e.target.value })} /></div>
          <div><label className="fl">Subtitle (Bangla)</label>
            <input className="field" value={epForm.subtitleBn}
              onChange={(e) => setEpForm({ ...epForm, subtitleBn: e.target.value })} /></div>
          <div><label className="fl">Subtitle (Hindi)</label>
            <input className="field" value={epForm.subtitleHi}
              onChange={(e) => setEpForm({ ...epForm, subtitleHi: e.target.value })} /></div>
        </div>
        <button className="primary-btn" style={{ marginTop: 18 }} onClick={addEpisode}>Add Episode</button>
      </div>

      <div className="admin-card">
        <h2>bKash / Nagad payment ({payments.filter((p) => p.status === "pending").length} pending)</h2>
        {payments.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>No payment requests yet.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="admin-table">
              <thead><tr><th>Pack</th><th>Method</th><th>Number</th><th>TrxID</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {[...payments].reverse().map((p) => (
                  <tr key={p.id}>
                    <td>{p.packId}</td><td>{p.method}</td><td>{p.phone}</td><td>{p.trxId}</td>
                    <td><span className={`pill ${p.status === "approved" ? "on" : p.status === "rejected" ? "off" : "wait"}`}>{p.status}</span></td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {p.status === "pending" && (
                        <>
                          <button className="small-btn gold" style={{ marginRight: 8 }}
                            onClick={() => patch({ action: "approvePayment", paymentId: p.id })}>Approve</button>
                          <button className="small-btn"
                            onClick={() => patch({ action: "rejectPayment", paymentId: p.id })}>Reject</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
