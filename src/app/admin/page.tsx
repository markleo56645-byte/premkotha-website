"use client";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/icons";
import type { PaymentRequest, Series, Settings } from "@/lib/types";
import { defaultSettings } from "@/lib/types";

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
    episodeCount: 60, freeEpisodes: 5, coinCost: 10, videoUrl: "", posterUrl: "",
  });
  const [epForm, setEpForm] = useState({ seriesId: "", videoUrl: "", subtitleBn: "", subtitleHi: "" });
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [dbMode, setDbMode] = useState("");
  const [stats, setStats] = useState({ accounts: 0, guests: 0, pendingPayments: 0 });
  const [manageId, setManageId] = useState("");
  const [posterDraft, setPosterDraft] = useState<Record<string, string>>({});
  const [epDraft, setEpDraft] = useState<Record<string, string>>({});
  const [subDraft, setSubDraft] = useState<Record<string, { bn: string; hi: string }>>({});

  const headers = useCallback(
    () => ({ "Content-Type": "application/json", "x-admin-password": password }),
    [password]
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/series", { headers: headers() });
    if (!res.ok) {
      if (res.status === 401) { setAuthed(false); sessionStorage.removeItem("premkotha-admin"); }
      else { setMsg("Load হলো না — আবার চেষ্টা করুন"); setMsgErr(true); }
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
    if (!res.ok) { setError("ভুল password / Wrong password"); return; }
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
      setMsg("Settings সেভ হয়েছে — দাম ও নম্বর এখন ওয়েবসাইটে চালু।");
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
        ok && setMsg("Poster বসেছে।"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); setMsg("ছবি পড়া গেল না"); setMsgErr(true); };
    img.src = url;
  }

  async function addSeries() {
    if (!form.titleBn.trim()) { setMsg("সিরিজের বাংলা নাম দিন"); setMsgErr(true); return; }
    const res = await fetch("/api/admin/series", {
      method: "POST", headers: headers(), body: JSON.stringify(form),
    });
    const data = await res.json();
    setMsg(res.ok ? `সিরিজ যোগ হয়েছে: ${data.series.titleBn}` : `Error: ${data.error}`);
    setMsgErr(!res.ok);
    if (res.ok) load();
  }

  async function addEpisode() {
    const res = await fetch("/api/admin/series", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ action: "addEpisode", ...epForm }),
    });
    const data = await res.json();
    setMsg(res.ok ? "পর্ব যোগ হয়েছে" : `Error: ${data.error}`);
    setMsgErr(!res.ok);
    if (res.ok) load();
  }

  if (!authed) {
    return (
      <div className="admin-wrap" style={{ maxWidth: 460 }}>
        <Logo size={40} />
        <h1 style={{ marginTop: 18 }}>Admin Panel</h1>
        <p className="admin-sub">শুধু Mark-এর জন্য। Password দিন।<br />For Mark only. Enter the admin password.</p>
        <div className="admin-card">
          <label className="fl">Password</label>
          <input className="field" type="password" value={password}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && login()} />
          {error && <p style={{ color: "var(--pink2)", marginTop: 10, fontSize: 14 }}>{error}</p>}
          <button className="primary-btn" style={{ marginTop: 16 }} onClick={login}>ঢুকুন / Login</button>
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
      <p className="admin-sub">সিরিজ/পর্ব যোগ করুন, ফ্রি পর্ব ঠিক করুন, publish করুন, bKash/Nagad payment অনুমোদন করুন।
        <br />Database: <b>{dbMode === "postgres" ? "PostgreSQL (স্থায়ী)" : "JSON (শুধু local পরীক্ষা)"}</b>
        {" "}· Account: {stats.accounts} · অতিথি: {stats.guests} · Pending payment: {stats.pendingPayments}</p>
      {msg && <p role="status" style={{ color: msgErr ? "var(--pink2)" : "#4ade80", marginBottom: 16, fontWeight: 600 }}>{msg}</p>}
      <button className="small-btn" style={{ marginBottom: 16 }} onClick={() => {
        sessionStorage.removeItem("premkotha-admin"); setAuthed(false); setPassword("");
      }}>Logout</button>

      <div className="admin-card">
        <h2>দাম ও payment নম্বর / Prices &amp; payment numbers</h2>
        <div className="form-grid">
          <div><label className="fl">VIP দাম (৳/মাস)</label>
            <input className="field" type="number" min={0} value={settings.vipPriceBdt}
              onChange={(e) => setSettings({ ...settings, vipPriceBdt: Number(e.target.value) })} /></div>
          <div><label className="fl">নোটিফিকেশন চালু করলে coin (একবার)</label>
            <input className="field" type="number" min={0} value={settings.notificationCoinReward ?? 20}
              onChange={(e) => setSettings({ ...settings, notificationCoinReward: Number(e.target.value) })} /></div>
          <div><label className="fl">বিজ্ঞাপনে coin (প্রতিবার)</label>
            <input className="field" type="number" min={0} value={settings.adCoinReward}
              onChange={(e) => setSettings({ ...settings, adCoinReward: Number(e.target.value) })} /></div>
          <div><label className="fl">আপনার bKash নম্বর (দর্শক এই নম্বরে টাকা পাঠাবে)</label>
            <input className="field" inputMode="tel" placeholder="01XXXXXXXXX" value={settings.bkashNumber}
              onChange={(e) => setSettings({ ...settings, bkashNumber: e.target.value })} /></div>
          <div><label className="fl">আপনার Nagad নম্বর</label>
            <input className="field" inputMode="tel" placeholder="01XXXXXXXXX" value={settings.nagadNumber}
              onChange={(e) => setSettings({ ...settings, nagadNumber: e.target.value })} /></div>
        </div>
        <h3 style={{ margin: "18px 0 10px", fontSize: 15 }}>Coin প্যাক</h3>
        {settings.coinPacks.map((pack, i) => (
          <div key={pack.id} className="form-grid" style={{ marginBottom: 10 }}>
            <div><label className="fl">Coin</label>
              <input className="field" type="number" value={pack.coins} onChange={(e) => {
                const coinPacks = [...settings.coinPacks];
                coinPacks[i] = { ...pack, coins: Number(e.target.value) };
                setSettings({ ...settings, coinPacks });
              }} /></div>
            <div><label className="fl">বোনাস coin</label>
              <input className="field" type="number" value={pack.bonus} onChange={(e) => {
                const coinPacks = [...settings.coinPacks];
                coinPacks[i] = { ...pack, bonus: Number(e.target.value) };
                setSettings({ ...settings, coinPacks });
              }} /></div>
            <div><label className="fl">দাম (৳)</label>
              <input className="field" type="number" value={pack.priceBdt} onChange={(e) => {
                const coinPacks = [...settings.coinPacks];
                coinPacks[i] = { ...pack, priceBdt: Number(e.target.value) };
                setSettings({ ...settings, coinPacks });
              }} /></div>
          </div>
        ))}
        <h3 style={{ margin: "18px 0 10px", fontSize: 15 }}>Check-in coin (দিন ১–৭, প্রতিদিন বাড়ে)</h3>
        <div className="form-grid">
          {settings.checkinRewards.map((r, i) => (
            <div key={i}><label className="fl">দিন {i + 1}</label>
              <input className="field" type="number" min={0} value={r} onChange={(e) => {
                const checkinRewards = [...settings.checkinRewards];
                checkinRewards[i] = Number(e.target.value);
                setSettings({ ...settings, checkinRewards });
              }} /></div>
          ))}
        </div>
        <button className="primary-btn" style={{ marginTop: 8 }} onClick={saveSettings}>
          Settings সেভ করুন
        </button>
      </div>

      <div className="admin-card">
        <h2>সিরিজ তালিকা / Series ({series.length})</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table">
            <thead><tr>
              <th>সিরিজ</th><th>ভাষা</th><th>পর্ব</th><th>ফ্রি পর্ব</th><th>Coin</th><th>Views (আসল)</th><th>অবস্থা</th><th></th>
            </tr></thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.id}>
                  <td><div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    {s.posterUrl && <img className="admin-thumb" src={s.posterUrl} alt="" />}
                    <span><b>{s.titleBn}</b><br /><span style={{ color: "var(--muted2)", fontSize: 12 }}>{s.id}</span></span>
                  </div></td>
                  <td>{s.lang === "bn" ? "বাংলা" : "हिन्दी"}</td>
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
                      Poster/পর্ব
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
          <h2>{s.titleBn} — Poster ও পর্বের ভিডিও</h2>
          <div className="form-grid">
            <div className="full"><label className="fl">Poster URL (https://… অথবা /posters/…)</label>
              <input className="field" placeholder="https://…"
                value={posterDraft[s.id] ?? (s.posterUrl?.startsWith("data:") ? "" : s.posterUrl ?? "")}
                onChange={(e) => setPosterDraft({ ...posterDraft, [s.id]: e.target.value })} /></div>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
            <button className="small-btn gold"
              onClick={() => patch({ seriesId: s.id, posterUrl: posterDraft[s.id] ?? "" })
                .then((ok) => ok && setMsg("Poster URL বসেছে।"))}>
              Poster URL সেভ
            </button>
            <label className="small-btn" style={{ cursor: "pointer" }}>
              ছবি upload করুন
              <input type="file" accept="image/*" style={{ display: "none" }}
                onChange={(e) => e.target.files?.[0] && uploadPoster(s.id, e.target.files[0])} />
            </label>
          </div>
          <h3 style={{ margin: "20px 0 6px", fontSize: 15 }}>
            পর্বের ভিডিও URL ({s.episodes.length} পর্ব) — আসল ড্রামার HLS/MP4 link বসান
          </h3>
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            {s.episodes.map((ep) => {
              const key = `${s.id}:${ep.n}`;
              return (
                <div className="ep-row" key={key}>
                  <b>পর্ব {ep.n}</b>
                  <input className="field" placeholder="https://…/episode.m3u8 বা .mp4"
                    value={epDraft[key] ?? ep.videoUrl}
                    onChange={(e) => setEpDraft({ ...epDraft, [key]: e.target.value })} />
                  <button className="small-btn gold"
                    onClick={() => patch({ action: "updateEpisode", seriesId: s.id, episode: ep.n, videoUrl: epDraft[key] ?? ep.videoUrl })
                      .then((ok) => ok && setMsg(`পর্ব ${ep.n}-এর ভিডিও বসেছে।`))}>
                    সেভ
                  </button>
                  <input className="field" placeholder="Subtitle (বাংলা)" aria-label={`পর্ব ${ep.n} বাংলা subtitle`}
                    value={subDraft[key]?.bn ?? ep.subtitleBn}
                    onChange={(e) => setSubDraft({ ...subDraft, [key]: { bn: e.target.value, hi: subDraft[key]?.hi ?? ep.subtitleHi } })} />
                  <input className="field" placeholder="Subtitle (हिन्दी)" aria-label={`পর্ব ${ep.n} Hindi subtitle`}
                    value={subDraft[key]?.hi ?? ep.subtitleHi}
                    onChange={(e) => setSubDraft({ ...subDraft, [key]: { bn: subDraft[key]?.bn ?? ep.subtitleBn, hi: e.target.value } })} />
                  <button className="small-btn"
                    onClick={() => patch({ action: "updateEpisode", seriesId: s.id, episode: ep.n,
                      subtitleBn: subDraft[key]?.bn ?? ep.subtitleBn,
                      subtitleHi: subDraft[key]?.hi ?? ep.subtitleHi })
                      .then((ok) => ok && setMsg(`পর্ব ${ep.n}-এর subtitle বসেছে।`))}>
                    Subtitle সেভ
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="admin-card">
        <h2>নতুন সিরিজ যোগ করুন / Add series</h2>
        <div className="form-grid">
          <div><label className="fl">নাম (বাংলা) *</label><input className="field" {...f("titleBn")} /></div>
          <div><label className="fl">नाम (हिन्दी)</label><input className="field" {...f("titleHi")} /></div>
          <div className="full"><label className="fl">হুক লাইন (বাংলা)</label><input className="field" {...f("hookBn")} /></div>
          <div className="full"><label className="fl">हुक लाइन (हिन्दी)</label><input className="field" {...f("hookHi")} /></div>
          <div><label className="fl">ধরন (বাংলা)</label><input className="field" {...f("genreBn")} /></div>
          <div><label className="fl">प्रकार (हिन्दी)</label><input className="field" {...f("genreHi")} /></div>
          <div><label className="fl">ভাষা / Language</label>
            <select className="field" {...f("lang")}>
              <option value="bn">বাংলা</option><option value="hi">हिन्दी</option>
            </select></div>
          <div><label className="fl">মোট পর্ব / Episodes</label><input className="field" type="number" {...f("episodeCount")} /></div>
          <div><label className="fl">ফ্রি পর্ব / Free episodes</label><input className="field" type="number" {...f("freeEpisodes")} /></div>
          <div><label className="fl">প্রতি পর্ব coin</label><input className="field" type="number" {...f("coinCost")} /></div>
          <div className="full"><label className="fl">ভিডিও URL (HLS .m3u8 / MP4 — storage/CDN থেকে)</label>
            <input className="field" placeholder="https://…" {...f("videoUrl")} /></div>
          <div className="full"><label className="fl">Poster URL (ঐচ্ছিক)</label>
            <input className="field" placeholder="https://…" {...f("posterUrl")} /></div>
        </div>
        <button className="primary-btn" style={{ marginTop: 18 }} onClick={addSeries}>সিরিজ যোগ করুন</button>
      </div>

      <div className="admin-card">
        <h2>পর্ব যোগ করুন / Add episode</h2>
        <div className="form-grid">
          <div><label className="fl">সিরিজ</label>
            <select className="field" value={epForm.seriesId}
              onChange={(e) => setEpForm({ ...epForm, seriesId: e.target.value })}>
              <option value="">— বেছে নিন —</option>
              {series.map((s) => <option key={s.id} value={s.id}>{s.titleBn}</option>)}
            </select></div>
          <div><label className="fl">ভিডিও URL (HLS/MP4) *</label>
            <input className="field" placeholder="https://…" value={epForm.videoUrl}
              onChange={(e) => setEpForm({ ...epForm, videoUrl: e.target.value })} /></div>
          <div><label className="fl">Subtitle (বাংলা)</label>
            <input className="field" value={epForm.subtitleBn}
              onChange={(e) => setEpForm({ ...epForm, subtitleBn: e.target.value })} /></div>
          <div><label className="fl">Subtitle (हिन्दी)</label>
            <input className="field" value={epForm.subtitleHi}
              onChange={(e) => setEpForm({ ...epForm, subtitleHi: e.target.value })} /></div>
        </div>
        <button className="primary-btn" style={{ marginTop: 18 }} onClick={addEpisode}>পর্ব যোগ করুন</button>
      </div>

      <div className="admin-card">
        <h2>bKash / Nagad payment ({payments.filter((p) => p.status === "pending").length} pending)</h2>
        {payments.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>এখনো কোনো payment request আসেনি।</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="admin-table">
              <thead><tr><th>প্যাক</th><th>মাধ্যম</th><th>নম্বর</th><th>TrxID</th><th>অবস্থা</th><th></th></tr></thead>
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
