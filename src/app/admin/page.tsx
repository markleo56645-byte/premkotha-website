"use client";
import { useCallback, useEffect, useState } from "react";
import { Logo } from "@/components/icons";
import type { PaymentRequest, Series } from "@/lib/types";

/** Admin panel — only for Mark. Password gate via ADMIN_PASSWORD env var. */
export default function AdminPage() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [error, setError] = useState("");
  const [series, setSeries] = useState<Series[]>([]);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState({
    titleBn: "", titleHi: "", hookBn: "", hookHi: "",
    genreBn: "প্রেম", genreHi: "प्रेम", lang: "bn",
    episodeCount: 60, freeEpisodes: 5, coinCost: 10, videoUrl: "", posterUrl: "",
  });
  const [epForm, setEpForm] = useState({ seriesId: "", videoUrl: "", subtitleBn: "", subtitleHi: "" });

  const headers = useCallback(
    () => ({ "Content-Type": "application/json", "x-admin-password": password }),
    [password]
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/series", { headers: headers() });
    if (!res.ok) return;
    const data = await res.json();
    setSeries(data.series);
    setPayments(data.payments);
  }, [headers]);

  useEffect(() => {
    const saved = sessionStorage.getItem("premkotha-admin");
    if (saved) setPassword(saved);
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
    await fetch("/api/admin/series", { method: "PATCH", headers: headers(), body: JSON.stringify(body) });
    load();
  }

  async function addSeries() {
    const res = await fetch("/api/admin/series", {
      method: "POST", headers: headers(), body: JSON.stringify(form),
    });
    const data = await res.json();
    setMsg(res.ok ? `সিরিজ যোগ হয়েছে: ${data.series.titleBn}` : `Error: ${data.error}`);
    if (res.ok) load();
  }

  async function addEpisode() {
    const res = await fetch("/api/admin/series", {
      method: "POST", headers: headers(),
      body: JSON.stringify({ action: "addEpisode", ...epForm }),
    });
    const data = await res.json();
    setMsg(res.ok ? "পর্ব যোগ হয়েছে" : `Error: ${data.error}`);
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
      <p className="admin-sub">সিরিজ/পর্ব যোগ করুন, ফ্রি পর্ব ঠিক করুন, publish করুন, bKash/Nagad payment অনুমোদন করুন।</p>
      {msg && <p style={{ color: "#4ade80", marginBottom: 16, fontWeight: 600 }}>{msg}</p>}

      <div className="admin-card">
        <h2>সিরিজ তালিকা / Series ({series.length})</h2>
        <div style={{ overflowX: "auto" }}>
          <table className="admin-table">
            <thead><tr>
              <th>সিরিজ</th><th>ভাষা</th><th>পর্ব</th><th>ফ্রি পর্ব</th><th>Coin</th><th>অবস্থা</th><th></th>
            </tr></thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.id}>
                  <td><b>{s.titleBn}</b><br /><span style={{ color: "var(--muted2)", fontSize: 12 }}>{s.id}</span></td>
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
                  <td><span className={`pill ${s.published ? "on" : "off"}`}>{s.published ? "Published" : "Hidden"}</span></td>
                  <td>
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
