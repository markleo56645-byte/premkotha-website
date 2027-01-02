"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, Logo, LogoMark } from "./icons";
import dynamic from "next/dynamic";
// Code-split heavy pieces: player + rewarded-ad load on demand.
const VideoPlayer = dynamic(() => import("./VideoPlayer"), { ssr: false });
import { strings, num, fmtViews } from "@/lib/i18n";
import {
  AD_UNLOCK_SECONDS, CONTENT_LANGUAGES, contentLanguageLabel,
  defaultSettings, isContentLang,
} from "@/lib/types";
import type { ContentLang, Lang, Series, Settings } from "@/lib/types";
import { resolveContentPref } from "@/lib/content-detect";
const RewardedAd = dynamic(() => import("./RewardedAd"), { ssr: false });
function fmtTime(sec:number){if(!Number.isFinite(sec)||sec<0)return "0:00";const m=Math.floor(sec/60),ss=Math.floor(sec%60);return `${m}:${String(ss).padStart(2,"0")}`;}
/** v36: phone-sized Cloudinary poster variants (f_auto/q_auto) instead of
 *  the full-size original on every card/slide; non-Cloudinary URLs pass
 *  through untouched. */
function posterSrc(url: string, width: number): string {
  if (!url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) return url;
  if (/\/image\/upload\/(?:[^/]*,)?(?:w_|f_auto|q_auto)/.test(url)) return url;
  return url.replace("/image/upload/", `/image/upload/f_auto,q_auto,w_${width},c_limit/`);
}
/** v37: responsive poster variants — phone picks the smallest that
 *  still looks sharp instead of one oversized image for every card. */
function posterSrcSet(url: string, widths: number[]): string | undefined {
  if (!url.includes("res.cloudinary.com") || !url.includes("/image/upload/")) return undefined;
  return widths.map((w) => `${posterSrc(url, w)} ${w}w`).join(", ");
}

/** Viewer state as sent by the API (account or guest). */
export interface ViewerState {
  name: string; coins: number; vipUntil: string | null;
  unlocked: string[]; savedSeries: string[]; likedSeries: string[];
  progress: Record<string, number>; checkinDay: number; lastCheckin: string | null;
  adCoinDay?: string | null; adCoinCount?: number;
  autoUnlock?: boolean; notifCoinClaimed?: boolean; earnedCoins?: number;
  loggedIn: boolean; email: string | null;
}
type UserState = ViewerState;

// v10 arrangement (reference-style layout/order, PremKotha identity,
// ALL UI text English; series titles stay in their catalogue language):
// Discover | For You (feed) | Rewards | My Shows | Profile.
// Opens on Discover; the feed is one tap away.
type Tab = "discover" | "foryou" | "rewards" | "myshows" | "profile";
type DiscoverSub = "popular" | "rank" | "new" | "bangla" | "hindi";
type RankPeriod = "daily" | "weekly" | "monthly" | "categories";
type ContentPref = "all" | ContentLang;
/** Profile selector options, in real-drama-app order (v16). */
const CONTENT_OPTIONS: { code: ContentPref; label: string }[] = [
  { code: "all", label: "All" },
  ...CONTENT_LANGUAGES,
];
const contentPrefLabel = (pref: ContentPref) =>
  pref === "all" ? "All" : contentLanguageLabel(pref);
/** v37 slim catalogue shape (?slim=1): episodes are {n, videoUrl, locked}
 *  only — the UI never showed episode titles/subtitles/durations. */
type ApiSeries = Omit<Series, "episodes" | "views" | "likes" | "published" | "viewDays"> & {
  viewCount: number; viewsToday: number; viewsWeek: number; viewsMonth: number;
  likeCount: number; saveCount: number; episodeCount?: number;
  episodes: { n: number; videoUrl: string; locked: boolean }[];
};
type SeriesText = Pick<Series, "lang" | "titleBn" | "titleHi" | "hookBn" | "hookHi" | "genreBn" | "genreHi">;
const periodViews = (s: ApiSeries, p: RankPeriod) =>
  p === "daily" ? s.viewsToday : p === "weekly" ? s.viewsWeek
  : p === "monthly" ? s.viewsMonth : s.viewCount;
/** Newest first: admin createdAt when present, else catalogue order (new
 *  series are unshifted to the front by admin, seed order as fallback). */
const byNewest = (list: ApiSeries[]) =>
  list.map((s, i) => ({ s, i })).sort((a, b) => {
    const ta = a.s.createdAt ? Date.parse(a.s.createdAt) : NaN;
    const tb = b.s.createdAt ? Date.parse(b.s.createdAt) : NaN;
    if (!Number.isNaN(ta) && !Number.isNaN(tb)) return tb - ta;
    if (!Number.isNaN(ta)) return -1;
    if (!Number.isNaN(tb)) return 1;
    return a.i - b.i;
  }).map((x) => x.s);
const byViews = (list: ApiSeries[], p?: RankPeriod) =>
  [...list].sort((a, b) =>
    (p ? periodViews(b, p) - periodViews(a, p) : 0) || b.viewCount - a.viewCount);

// Catalogue text stays in the series' own language; UI chrome is English.
// Hindi series show their Hindi fields; every other language shows the
// main (titleBn/hookBn) fields admin entered for it.
const title = (s: SeriesText, _lang?: Lang) =>
  s.lang === "hi" ? s.titleHi || s.titleBn : s.titleBn || s.titleHi;
const hook = (s: SeriesText, _lang?: Lang) =>
  s.lang === "hi" ? s.hookHi || s.hookBn : s.hookBn || s.hookHi;
/** Genre label in English for the UI (catalogue genre stays bn/hi). */
const GENRE_EN: Record<string, string> = {
  "প্রেম": "Romance", "प्रेम": "Romance",
  "প্রতিশোধ": "Revenge", "बदला": "Revenge",
  "রহস্য": "Mystery", "रहस्य": "Mystery",
  "পারিবারিক": "Family", "पारिवारिक": "Family",
  "CEO": "CEO", "ড্রামা": "Drama", "ड्रामा": "Drama",
};
const genre = (s: SeriesText, _lang?: Lang) =>
  GENRE_EN[s.genreBn] ?? GENRE_EN[s.genreHi] ?? s.genreBn;
const todayDhakaClient = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());

export default function PremKothaApp() {
  const [lang, setLang] = useState<Lang>("bn");
  const [tab, setTab] = useState<Tab>("discover");
  const [feedMode, setFeedMode] = useState<"following" | "foryou">("foryou");
  const [allSeries, setAllSeries] = useState<ApiSeries[]>([]);
  const [user, setUser] = useState<UserState | null>(null);
  const [vip, setVip] = useState(false);
  const [settings, setSettings] = useState<Settings>(defaultSettings());
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [payPack, setPayPack] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [sheetSeries, setSheetSeries] = useState<ApiSeries | null>(null);
  const [playing, setPlaying] = useState<{ series: ApiSeries; episode: number } | null>(null);
  const [unlockTarget, setUnlockTarget] = useState<{ series: ApiSeries; episode: number } | null>(null);
  const [toast, setToast] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [discoverSub, setDiscoverSub] = useState<DiscoverSub>("popular");
  const [rankPeriod, setRankPeriod] = useState<RankPeriod>("daily");
  const [showSplash, setShowSplash] = useState(true);
  const [contentPref, setContentPref] = useState<ContentPref>("all");
  const [notifSheet, setNotifSheet] = useState(false);
  const [commentSeries, setCommentSeries] = useState<ApiSeries | null>(null);
  const [rewardsTab, setRewardsTab] = useState<"wallet" | "rewards">("rewards");
  const [myShowsTab, setMyShowsTab] = useState<"watching" | "saved" | "completed">("watching");
  const [feedUiHidden, setFeedUiHidden] = useState(false);
  const L = strings(lang);

  // v40 GLOBAL single-player guard (above every component): whenever
  // ANY <video> starts playing, every other video is paused in the
  // same tick. Priority rule for the two known roles: a "feed" video
  // may never play while a "main" player video exists in the DOM
  // (For You -> main series), and a "main" video starting pauses the
  // feed; when the main player closes it unmounts, so the returning
  // feed is the only video left (main series -> For You). Capture
  // phase so no component handler can run first and re-play.
  useEffect(() => {
    const guard = (e: Event) => {
      const target = e.target as HTMLVideoElement | null;
      if (!target || target.tagName !== "VIDEO") return;
      const videos = Array.from(document.querySelectorAll("video"));
      const mainExists = videos.some((v) => v.dataset.pkRole === "main");
      if (target.dataset.pkRole === "feed" && mainExists) {
        target.pause();
        return;
      }
      videos.forEach((v) => { if (v !== target && !v.paused) v.pause(); });
    };
    document.addEventListener("play", guard, true);
    document.addEventListener("playing", guard, true);
    return () => {
      document.removeEventListener("play", guard, true);
      document.removeEventListener("playing", guard, true);
    };
  }, []);

  // v40: the moment the main player opens OR closes, pause the
  // opposite role immediately (belt-and-braces with the guard and
  // with the feed video unmounting while suspended).
  useEffect(() => {
    const role = playing ? "feed" : "main";
    document.querySelectorAll(`video[data-pk-role="${role}"]`)
      .forEach((v) => (v as HTMLVideoElement).pause());
  }, [playing]);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    // Clear the previous timer so an old toast never cuts a new one short.
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(""), 2600);
  }, []);

  const loadInFlightRef = useRef(false);
  const load = useCallback(async () => {
    if (loadInFlightRef.current) return;
    loadInFlightRef.current = true;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 45000);
    try {
      const res = await fetch("/api/catalog?slim=1", { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) throw new Error("catalog failed");
      const data = await res.json();
      try { sessionStorage.setItem("pk-catalog-v37", JSON.stringify({ t: Date.now(), data })); } catch {}
      setAllSeries(data.series ?? []);
      setUser(data.user ?? null);
      setVip(!!data.vip);
      if (data.settings) setSettings({ ...defaultSettings(), ...data.settings });
      setGoogleEnabled(!!data.googleEnabled);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      window.clearTimeout(timer);
      loadInFlightRef.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // v36: instant repeat opens — paint the last catalogue from this tab
    // session immediately, then refresh from the server in background.
    try {
      const raw = sessionStorage.getItem("pk-catalog-v37");
      if (raw) {
        const cached = JSON.parse(raw);
        if (cached?.data && Date.now() - cached.t < 10 * 60 * 1000) {
          setAllSeries(cached.data.series ?? []);
          setUser(cached.data.user ?? null);
          setVip(!!cached.data.vip);
          if (cached.data.settings) setSettings({ ...defaultSettings(), ...cached.data.settings });
          setGoogleEnabled(!!cached.data.googleEnabled);
          setLoading(false);
        }
      }
    } catch {}
    load();
  }, [load]);
  // Splash leaves the DOM after its animation (never blocks taps/a11y).
  useEffect(() => {
    const t = window.setTimeout(() => setShowSplash(false), 800);
    return () => window.clearTimeout(t);
  }, []);
  // Content language (UI stays English). A saved choice always wins
  // and is never overridden — choosing All in Profile is how Mark
  // himself keeps seeing every series. Only a viewer with nothing
  // saved is auto-detected on first load (v45): explicit bn/hi phone
  // language first, then timezone as the country signal
  // (Asia/Dhaka -> Bangla only, Asia/Kolkata -> Hindi only), else
  // All. The detected value is not saved, so travel re-detects.
  // catalogue below filters Discover, For You and Search together.
  useEffect(() => {
    let timeZone: string | undefined;
    try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
    const pref = resolveContentPref(
      localStorage.getItem("pk-content"), navigator.languages, timeZone);
    setContentPref(pref);
    if (pref === "bn" || pref === "hi") setLang(pref);
  }, []);
  const changeContent = useCallback((pref: ContentPref) => {
    setContentPref(pref);
    if (pref === "bn" || pref === "hi") setLang(pref);
    localStorage.setItem("pk-content", pref);
  }, []);
  const changeLang = useCallback((l: Lang) => changeContent(l), [changeContent]);

  // Notification permission sheet: once, after the splash, only when the
  // browser has not decided yet. ?notifsheet=1 forces it (screenshots).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("notifsheet") === "1") { setNotifSheet(true); return; }
    if (q.get("nosplash")) return;
    if (localStorage.getItem("pk-notif-sheet")) return;
    if (!("Notification" in window) || Notification.permission !== "default") return;
    const timer = window.setTimeout(() => setNotifSheet(true), 1900);
    return () => window.clearTimeout(timer);
  }, []);
  const dismissNotifSheet = useCallback(() => {
    localStorage.setItem("pk-notif-sheet", "1");
    setNotifSheet(false);
  }, []);
  const allowNotifications = useCallback(async () => {
    dismissNotifSheet();
    if (!("Notification" in window)) { showToast(strings().notifUnsupported); return; }
    try {
      const permission = Notification.permission === "granted"
        ? "granted" : await Notification.requestPermission();
      if (permission !== "granted") { showToast(strings().notifDenied); return; }
      const res = await fetch("/api/checkin", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "notificationCoin" }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.user) setUser(data.user);
      if (res.ok) showToast(`+${data.reward} coins`);
    } catch { showToast(strings().loadError); }
  }, [dismissNotifSheet, showToast]);

  // Deep link for screenshots/testing: /?tab=discover, /?play=seriesId:ep
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab");
    if (t === "home") setTab("foryou"); // legacy deep link
    else if (t && ["discover", "foryou", "rewards", "myshows", "profile"].includes(t)) setTab(t as Tab);
    const sub = q.get("sub");
    if (sub && ["popular", "rank", "new", "bangla", "hindi"].includes(sub)) setDiscoverSub(sub as DiscoverSub);
    const period = q.get("period");
    if (period && ["daily", "weekly", "monthly", "categories"].includes(period)) setRankPeriod(period as RankPeriod);
    const rt = q.get("rtab");
    if (rt === "wallet" || rt === "rewards") setRewardsTab(rt);
    const mt = q.get("mtab");
    if (mt === "watching" || mt === "saved" || mt === "completed") setMyShowsTab(mt);
    const content = q.get("content");
    if (content === "all" || isContentLang(content)) changeContent(content);
    if (q.get("search") === "1") setSearchOpen(true);
    if (q.get("login") === "1") setAuthOpen(true);
    if (q.get("notif") === "1") setNotifOpen(true);
    if (q.get("lang") === "hi") changeLang("hi");
    if (q.get("lang") === "bn") changeLang("bn");
    if (q.get("nosplash")) setShowSplash(false);
    if (q.get("auth") === "ok") showToast(strings().welcomeBack);
    if (q.get("auth") === "google-not-configured") showToast(strings().googleSoon);
    if (q.get("auth") === "google-failed") showToast(strings().googleFailed);
    if (q.get("auth")) window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const play = q.get("play");
    const sheetId = q.get("sheet");
    const commentId = q.get("comment");
    if (commentId && allSeries.length && !commentSeries) {
      const s = allSeries.find((x) => x.id === commentId);
      if (s) setCommentSeries(s);
    }
    if (sheetId && allSeries.length && !sheetSeries) {
      const s = allSeries.find((x) => x.id === sheetId);
      if (s) setSheetSeries(s);
    }
    if (play && allSeries.length && !playing) {
      const [id, ep] = play.split(":");
      const s = allSeries.find((x) => x.id === id);
      if (s) openEpisode(s, Number(ep) || 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSeries]);

  const catalogue = useMemo(
    () => contentPref === "all" ? allSeries
      : allSeries.filter((s) => s.lang === contentPref),
    [allSeries, contentPref]
  );
  const feedSeries = useMemo(() => {
    if (feedMode === "following" && user) {
      return catalogue.filter((s) => user.savedSeries.includes(s.id));
    }
    return catalogue;
  }, [catalogue, feedMode, user]);

  const isLocked = useCallback(
    (s: ApiSeries, ep: number) =>
      ep > s.freeEpisodes && !vip && !(user?.unlocked.includes(`${s.id}:${ep}`)),
    [user, vip]
  );

  // Real view counting: only when a player actually opens.
  const countView = useCallback((seriesId: string) => {
    setAllSeries((list) => list.map((x) => x.id === seriesId
      ? { ...x, viewCount: x.viewCount + 1, viewsToday: x.viewsToday + 1,
          viewsWeek: x.viewsWeek + 1, viewsMonth: x.viewsMonth + 1 }
      : x));
    fetch("/api/view", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seriesId }),
    }).catch(() => {});
  }, []);

  // v39: switching tabs closes the main player too, so its audio
  // (and the For You feed's, which unmounts) can never keep playing
  // under another tab. Only one video is ever audible.
  function goTab(t: Tab) { setPlaying(null); setTab(t); }

  async function openEpisode(s: ApiSeries, ep: number) {
    if (isLocked(s, ep)) {
      // Auto-unlock (Profile toggle, default off): spend coins without
      // the sheet only when the saved preference is on and balance covers
      // it. The server re-checks both before deducting.
      if (user?.autoUnlock && user.coins >= s.coinCost) {
        try {
          const res = await fetch("/api/unlock", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ seriesId: s.id, episode: ep, method: "auto" }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok) {
            setUser((u) => (u ? { ...u, coins: data.coins, unlocked: data.unlocked } : u));
            showToast(L.autoUnlocked);
            setSheetSeries(null);
            setPlaying({ series: s, episode: ep });
            countView(s.id);
            return;
          }
        } catch { /* fall through to the unlock sheet */ }
      }
      setUnlockTarget({ series: s, episode: ep });
      return;
    }
    setSheetSeries(null);
    setPlaying({ series: s, episode: ep });
    countView(s.id);
    fetch("/api/me", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "progress", seriesId: s.id, episode: ep }),
    }).then((r) => r.json()).then((d) => d.user && setUser(d.user)).catch(() => {});
  }

  async function doUnlock(method: "coin" | "ad") {
    if (!unlockTarget) return;
    const { series, episode } = unlockTarget;
    let res: Response, data: any;
    try {
      res = await fetch("/api/unlock", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesId: series.id, episode, method }),
      });
      data = await res.json();
    } catch { showToast(L.loadError); return; }
    if (!res.ok) {
      showToast(data.error === "not_enough_coins" ? L.notEnoughCoins
        : data.error === "ad_coin_limit" ? L.adCoinLimit : "Error");
      if (data.error === "not_enough_coins") { setUnlockTarget(null); goTab("rewards"); }
      return;
    }
    if (method === "ad") {
      // v46: ad grants coins to the wallet only; sheet stays open so
      // the viewer can now spend coins to unlock this episode.
      setUser((u) => (u ? { ...u, coins: data.coins, unlocked: data.unlocked } : u));
      showToast(`+${data.reward ?? 30} coins`);
      return;
    }
    setUser((u) => (u ? { ...u, coins: data.coins, unlocked: data.unlocked } : u));
    setUnlockTarget(null);
    showToast(L.unlocked);
    countView(series.id);
    await load();
    const fresh = allSeries.find((x) => x.id === series.id) ?? series;
    setPlaying({ series: fresh, episode });
  }

  async function toggle(action: "toggleSave" | "toggleLike", seriesId: string) {
    const key = action === "toggleSave" ? "savedSeries" : "likedSeries";
    const prev = user;
    const wasOn = !!user?.[key].includes(seriesId);
    if (user) {
      const list = wasOn
        ? user[key].filter((x) => x !== seriesId) : [...user[key], seriesId];
      setUser({ ...user, [key]: list });
      setAllSeries((all) => all.map((x) => x.id === seriesId ? {
        ...x,
        likeCount: Math.max(0, x.likeCount + (action === "toggleLike" ? (wasOn ? -1 : 1) : 0)),
        saveCount: Math.max(0, x.saveCount + (action === "toggleSave" ? (wasOn ? -1 : 1) : 0)),
      } : x));
    }
    try {
      const res = await fetch("/api/me", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, seriesId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error("toggle failed");
      if (data.user) setUser(data.user);
      if (typeof data.likeCount === "number") {
        setAllSeries((all) => all.map((x) => x.id === seriesId
          ? { ...x, likeCount: data.likeCount, saveCount: data.saveCount } : x));
      }
    } catch { setUser(prev); load(); showToast(L.loadError); }
  }

  return (
    <div className="stage">
      <aside className="side">
        <Logo size={34} />
        <h1>Prem<span className="kotha">Kotha</span></h1>
        <p>{L.tagline}. Short dramas — 1–2 minutes per episode, first episodes free.</p>
        <div className="feat"><span className="dot" /> First episodes free, then ads / coins / VIP</div>
        <div className="feat"><span className="dot" /> Language options: Bangla, Hindi, Chinese, Korean &amp; more</div>
        <div className="feat"><span className="dot" /> {L.madeBy}</div>
      </aside>

      <div className="phone">
        {showSplash && <div className="splash splash-v10" aria-hidden>
          <LogoMark size={62} />
          <div className="name">Prem<span className="kotha">Kotha</span></div>
        </div>}

        {loadError && !loading ? (
          <div className="screen"><div className="page">
            <div className="empty-state" role="alert">{L.loadError}
              <div style={{ marginTop: 14 }}>
                <button className="primary-btn" onClick={() => { setLoading(true); load(); }}>{L.retry}</button>
              </div>
            </div>
          </div></div>
        ) : loading ? (
          <div className="skeleton-wrap" aria-label="loading">
            <div className="skel skel-hero" />
            <div className="skel skel-line w60" />
            <div className="skel skel-line w40" />
            <div className="skel-row"><div className="skel skel-card" /><div className="skel skel-card" /><div className="skel skel-card" /></div>
          </div>
        ) : tab === "foryou" ? (
          <HomeFeed
            series={feedSeries} lang={lang} L={L} user={user}
            feedMode={feedMode} setFeedMode={setFeedMode}
            onRewards={() => goTab("rewards")}
            suspended={!!playing}
            onSearch={() => setSearchOpen(true)}
            onNotifications={() => setNotifOpen(true)}
            notifDot={!!user && user.lastCheckin !== todayDhakaClient()}
            isLocked={isLocked}
            onWatch={(s, ep) => openEpisode(s, ep)}
            onOpenSheet={setSheetSeries}
            onToggleSave={(id) => toggle("toggleSave", id)}
            onToggleLike={(id) => toggle("toggleLike", id)}
            onComment={setCommentSeries}
            showToast={showToast}
            uiHidden={feedUiHidden} setUiHidden={setFeedUiHidden}
            contentPref={contentPref} catalogueEmpty={catalogue.length === 0}
            onShowAll={() => changeContent("all")}
          />
        ) : (
          <>
            <TopBar L={L} coins={user?.coins ?? 0}
              notifDot={!!user && user.lastCheckin !== todayDhakaClient()}
              onSearch={() => setSearchOpen(true)}
              onNotifications={() => setNotifOpen(true)}
              onCoins={() => goTab("rewards")} />
            <div className="screen">
              {tab === "discover" && (
                <Discover series={catalogue} lang={lang} L={L}
                  contentPref={contentPref} onShowAll={() => changeContent("all")}
                  sub={discoverSub} setSub={setDiscoverSub}
                  period={rankPeriod} setPeriod={setRankPeriod}
                  progress={user?.progress ?? {}}
                  onOpenSheet={setSheetSeries}
                  onWatch={(s, ep) => openEpisode(s, ep)} />
              )}
              {tab === "rewards" && !user && <div className="page"><div className="empty-state">{L.loadError}</div></div>}
              {tab === "rewards" && user && (
                <Rewards lang={lang} L={L} user={user} vip={vip} settings={settings}
                  initialPack={payPack} tab={rewardsTab} setTab={setRewardsTab}
                  onDiscover={() => goTab("discover")}
                  onUser={setUser} showToast={showToast} />
              )}
              {tab === "myshows" && !user && <div className="page"><div className="empty-state">{L.loadError}</div></div>}
              {tab === "myshows" && user && (
                <MyShows series={allSeries} recommendedSeries={catalogue}
                  contentPref={contentPref} onShowAll={() => changeContent("all")}
                  lang={lang} L={L} user={user}
                  tab={myShowsTab} setTab={setMyShowsTab}
                  onOpenSheet={setSheetSeries}
                  onWatch={(s, ep) => openEpisode(s, ep)}
                  onDiscover={() => goTab("discover")} />
              )}
              {tab === "profile" && !user && <div className="page"><div className="empty-state">{L.loadError}</div></div>}
              {tab === "profile" && user && (
                <Profile lang={lang} contentPref={contentPref} setContent={changeContent} L={L}
                  user={user} vip={vip} showToast={showToast}
                  onLogin={() => setAuthOpen(true)}
                  onNotifications={() => setNotifOpen(true)}
                  onBuyCoins={() => { setRewardsTab("wallet"); goTab("rewards"); }}
                  onUser={(u, v) => { setUser(u); setVip(v); }} />
              )}
            </div>
          </>
        )}

        <nav className={`tabs tabs-5${tab === "foryou" && feedUiHidden && !playing ? " tabs-ui-hidden" : ""}`} aria-label="PremKotha" aria-hidden={tab === "foryou" && feedUiHidden && !playing}>
          <button aria-current={tab === "discover" ? "page" : undefined} className={tab === "discover" ? "active" : ""} onClick={() => goTab("discover")}>{Icon.compass}{L.discover}</button>
          <button aria-current={tab === "foryou" ? "page" : undefined} className={tab === "foryou" ? "active" : ""} onClick={() => goTab("foryou")}>{Icon.playCircle}{L.forYou}</button>
          <button aria-current={tab === "rewards" ? "page" : undefined} className={tab === "rewards" ? "active" : ""} onClick={() => goTab("rewards")}>{Icon.gift}{L.rewards}</button>
          <button aria-current={tab === "myshows" ? "page" : undefined} className={tab === "myshows" ? "active" : ""} onClick={() => goTab("myshows")}>{Icon.shows}{L.myShows}</button>
          <button aria-current={tab === "profile" ? "page" : undefined} className={tab === "profile" ? "active" : ""} onClick={() => goTab("profile")}>{Icon.user}{L.profile}</button>
        </nav>

        {sheetSeries && (
          <SeriesSheet key={sheetSeries.id} series={sheetSeries} lang={lang} L={L} isLocked={isLocked}
            progressEpisode={user?.progress[sheetSeries.id] ?? 1}
            playingEpisode={playing?.series.id === sheetSeries.id ? playing.episode : undefined}
            onClose={() => setSheetSeries(null)}
            onEpisode={(ep) => openEpisode(sheetSeries, ep)} />
        )}

        {playing && (
          <Player series={playing.series} episode={playing.episode} lang={lang} L={L}
            isLocked={isLocked}
            user={user} showToast={showToast}
            onToggleSave={(id) => toggle("toggleSave", id)}
            onToggleLike={(id) => toggle("toggleLike", id)}
            onComment={setCommentSeries}
            onClose={() => setPlaying(null)}
            onEpisode={(ep) => openEpisode(playing.series, ep)}
            onOpenSheet={() => setSheetSeries(playing.series)} />
        )}

        {unlockTarget && (
          <UnlockSheet series={unlockTarget.series} episode={unlockTarget.episode}
            lang={lang} L={L} coins={user?.coins ?? 0} vipPrice={settings.vipPriceBdt}
            adCoinReward={settings.adCoinReward ?? 30}
            onClose={() => setUnlockTarget(null)}
            onUnlock={doUnlock}
            onVip={() => { setUnlockTarget(null); setPlaying(null); setPayPack("vip-monthly"); setRewardsTab("wallet"); setTab("rewards"); }} />
        )}

        {authOpen && (
          <AuthSheet lang={lang} L={L} googleEnabled={googleEnabled}
            onClose={() => setAuthOpen(false)}
            onDone={(u, v) => { setUser(u); setVip(v); setAuthOpen(false); showToast(L.welcomeBack); load(); }}
            showToast={showToast} />
        )}

        {tab === "discover" && !playing && !sheetSeries && !unlockTarget && !authOpen && !searchOpen && !notifOpen && !notifSheet &&
          <InstallBanner lang={lang} showToast={showToast} />}
        {notifSheet && !showSplash && (
          <NotificationSheet L={L} reward={settings.notificationCoinReward ?? 20}
            onAllow={allowNotifications} onLater={dismissNotifSheet} />
        )}
        {commentSeries && (
          <div className="sheet-wrap" onClick={() => setCommentSeries(null)}>
            <div className="sheet comment-sheet" onClick={(e) => e.stopPropagation()}
              role="dialog" aria-modal="true" aria-label={L.comment}>
              <div className="grab" />
              <button className="sheet-close" onClick={() => setCommentSeries(null)} aria-label={L.close}>×</button>
              <h3>{L.comment}</h3>
              <div className="comment-empty">
                <span className="comment-empty-ic">{Icon.comment}</span>
                <b>{L.noComments}</b>
                <p>{L.noCommentsSub}</p>
              </div>
            </div>
          </div>
        )}
        {searchOpen && (
          <SearchOverlay series={catalogue} lang={lang} L={L}
            contentPref={contentPref} onShowAll={() => changeContent("all")}
            onClose={() => setSearchOpen(false)}
            onOpenSheet={(s) => { setSearchOpen(false); setSheetSeries(s); }} />
        )}
        {notifOpen && (
          <NotificationsPanel L={L} onClose={() => setNotifOpen(false)} />
        )}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}



/* ================= Top bar (main tabs) ================= */
function TopBar(props: {
  L: ReturnType<typeof strings>; coins: number; notifDot: boolean;
  onSearch: () => void; onNotifications: () => void; onCoins: () => void;
}) {
  const { L } = props;
  return (
    <header className="topbar">
      <span className="topbar-brand"><LogoMark size={23} /><span>Prem<span className="kotha">Kotha</span></span></span>
      <span className="topbar-actions">
        <button className="topbar-btn" onClick={props.onSearch} aria-label={L.search}>{Icon.search}</button>
        <button className="topbar-btn" onClick={props.onNotifications} aria-label={L.notifications}>
          {Icon.bell}{props.notifDot && <i className="notif-dot" />}
        </button>
        <button className="coin-pill" onClick={props.onCoins} aria-label={`${L.myCoins}: ${props.coins}`}>
          <span style={{ color: "var(--gold)", display: "grid" }}>{Icon.coin(17)}</span>
          {props.coins}
        </button>
      </span>
    </header>
  );
}

/* ================= Notification permission sheet (v10) =================
 * Bell, benefits list, Allow / Maybe Later. Allow requests the real
 * browser permission; the one-time coin is granted server-side only
 * after permission is actually granted. */
function NotificationSheet(props: {
  L: ReturnType<typeof strings>; reward: number;
  onAllow: () => void; onLater: () => void;
}) {
  const { L } = props;
  return (
    <div className="sheet-wrap notif-sheet-wrap" onClick={props.onLater}>
      <div className="sheet notif-sheet" onClick={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={L.notifications}>
        <div className="grab" />
        <span className="notif-sheet-bell">{Icon.bell}</span>
        <h3>{L.notifSheetTitle}</h3>
        <ul className="notif-benefits">
          <li><span className="benefit-check">{Icon.check}</span>{L.notifBenefit1}</li>
          <li><span className="benefit-check">{Icon.check}</span>{L.notifBenefit2}
            <b className="gold-text"> +{props.reward} coins</b></li>
          <li><span className="benefit-check">{Icon.check}</span>{L.notifBenefit3}</li>
        </ul>
        <button className="primary-btn" onClick={props.onAllow}>{L.allow}</button>
        <button className="ghost-btn" onClick={props.onLater}>{L.maybeLater}</button>
      </div>
    </div>
  );
}

/* ================= Language empty state (v16) =================
 * Honest empty state when the picked content language has no dramas
 * yet (e.g. Chinese/Korean before admin adds any). */
function LanguageEmpty(props: {
  pref: ContentPref; L: ReturnType<typeof strings>; onShowAll: () => void;
}) {
  const { L } = props;
  return (
    <div className="empty-state lang-empty">
      <b>No {contentPrefLabel(props.pref)} dramas yet</b>
      <p>{L.noLanguageDramasSub}</p>
      <div style={{ marginTop: 12 }}>
        <button className="primary-btn btn-inline" onClick={props.onShowAll}>
          {L.showAllLanguages}
        </button>
      </div>
    </div>
  );
}

/* ================= Search overlay ================= */
function SearchOverlay(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  contentPref: ContentPref; onShowAll: () => void;
  onClose: () => void; onOpenSheet: (s: ApiSeries) => void;
}) {
  const { series, lang, L } = props;
  const [query, setQuery] = useState("");
  const [chip, setChip] = useState<"all" | "bangla" | "hindi" | "drama" | "mystery">("all");
  const [visible, setVisible] = useState(30);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setVisible(30); }, [query, chip]);
  const q = query.trim().toLowerCase();
  const chipFiltered = series.filter((s) =>
    chip === "all" || chip === "drama" ? true
    : chip === "bangla" ? s.lang === "bn"
    : chip === "hindi" ? s.lang === "hi"
    : genre(s) === "Mystery");
  const results = byViews(chipFiltered.filter((s) => !q ||
    [s.titleBn, s.titleHi, s.genreBn, s.genreHi, genre(s), s.hookBn, s.hookHi]
      .some((x) => x.toLowerCase().includes(q))));
  // Bangla/Hindi quick chips only make sense when browsing All
  // languages; with a language picked, search stays inside it.
  const chips: { id: typeof chip; label: string }[] = [
    { id: "all", label: L.all },
    ...(props.contentPref === "all"
      ? [{ id: "bangla" as const, label: L.bangla },
         { id: "hindi" as const, label: L.hindi }]
      : []),
    { id: "drama", label: L.drama },
    { id: "mystery", label: L.mystery },
  ];
  return (
    <div className="overlay-page" role="dialog" aria-modal="true" aria-label={L.search}>
      <div className="overlay-head">
        <button className="icon-btn" onClick={props.onClose} aria-label={L.back}>{Icon.back}</button>
        <div className="search search-overlay">
          {Icon.search}
          <input ref={inputRef} value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder={L.search} type="search" aria-label={L.search} autoComplete="off" />
          {query && <button className="search-clear" onClick={() => setQuery("")} aria-label={L.close}>×</button>}
        </div>
      </div>
      <div className="overlay-body">
        <div className="chips search-chips">
          {chips.map((c) => (
            <button key={c.id} className={`chip ${chip === c.id ? "active" : ""}`}
              onClick={() => setChip(c.id)}>{c.label}</button>
          ))}
        </div>
        {results.length === 0
          ? (series.length === 0 && props.contentPref !== "all"
              ? <LanguageEmpty pref={props.contentPref} L={L} onShowAll={props.onShowAll} />
              : <div className="empty-state">{L.emptySearch}</div>)
          : (
            <>
            <div className="grid">
              {results.slice(0, visible).map((s) => (
                <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
              ))}
            </div>
            <ShowMore total={results.length} visible={visible}
              onMore={() => setVisible((v) => v + 30)} />
            </>
          )}
      </div>
    </div>
  );
}

/* ================= Notifications panel =================
 * Empty state (v10 arrangement). No invented announcements; real
 * alerts will appear here when push notifications are wired up. */
function NotificationsPanel(props: {
  L: ReturnType<typeof strings>; onClose: () => void;
}) {
  const { L } = props;
  return (
    <div className="overlay-page" role="dialog" aria-modal="true" aria-label={L.notifications}>
      <div className="overlay-head">
        <button className="icon-btn" onClick={props.onClose} aria-label={L.back}>{Icon.back}</button>
        <h2 className="overlay-title">{L.notifications}</h2>
      </div>
      <div className="overlay-body notif-empty-wrap">
        <div className="notif-empty">
          <span className="notif-empty-bell">{Icon.bell}</span>
          <b>{L.notifEmpty}</b>
          <p>{L.notifEmptySub}</p>
        </div>
      </div>
    </div>
  );
}

/* ================= Install to home screen (full-screen, no address bar) ================= */
function InstallBanner({ lang, showToast }: { lang: Lang; showToast: (m: string) => void }) {
  const [promptEvent, setPromptEvent] = useState<any>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || window.matchMedia("(display-mode: fullscreen)").matches
      || (navigator as any).standalone === true;
    if (standalone) return; // already installed: full screen, no banner
    if (localStorage.getItem("pk-install-dismissed")) return;
    const force = new URLSearchParams(window.location.search).get("install") === "1";
    if (new URLSearchParams(window.location.search).get("noinstall") === "1") return;
    const onPrompt = (e: Event) => { e.preventDefault(); setPromptEvent(e); setShow(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    // Show hint even without the event (e.g. iOS / menu install), after a short delay.
    const t = window.setTimeout(() => setShow(true), force ? 300 : 4000);
    const onInstalled = () => setShow(false);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); window.clearTimeout(t); };
  }, []);
  if (!show) return null;
  async function install() {
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => null);
      if (choice?.outcome === "accepted") setShow(false);
      setPromptEvent(null);
    } else {
      showToast(strings().installHint);
    }
  }
  function dismiss() { localStorage.setItem("pk-install-dismissed", "1"); setShow(false); }
  return (
    <div className="install-banner" role="dialog" aria-label="Install PremKotha">
      <LogoMark size={27} />
      <div className="ib-text">
        <div className="ib-title">{strings().installTitle}</div>
        <div className="ib-sub">{strings().installSub}</div>
      </div>
      <button className="ib-btn" onClick={install}>{strings().installBtn}</button>
      <button className="ib-close" onClick={dismiss} aria-label={strings().close}>×</button>
    </div>
  );
}

/* ================= Home feed ================= */
/* v34: ONE shared vertical pager — For You and series player use the
   exact same component, classes and gesture code (Mark: same same). */

/* v35: ONE shared seek bar — For You and series player identical,
   inside the slide (moves away with swipe, never stuck on screen).
   Draggable like YouTube/TikTok: finger drag, thumb grows, time
   preview bubble follows the thumb, live seek while dragging. */
function SeekBar(props: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  resetKey: string; label: string; children?: React.ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  // v36: the seek bar polls the video clock ITSELF (500ms, only when the
  // displayed second/duration changes) — the whole feed/player no longer
  // re-renders 4x/second while a video plays.
  useEffect(() => {
    setCur(0); setDur(0); setScrub(null);
    const tick = () => {
      const v = props.videoRef.current; if (!v) return;
      const d = Number.isFinite(v.duration) ? v.duration : 0;
      setDur((prev) => (Math.abs(prev - d) > 0.5 ? d : prev));
      setCur((prev) => (Math.abs(prev - (v.currentTime || 0)) >= 0.5 ? v.currentTime || 0 : prev));
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.resetKey]);
  const ratio = scrub !== null ? scrub : dur ? cur / dur : 0;
  const shown = scrub !== null && dur ? scrub * dur : cur;
  function ratioAt(clientX: number) {
    const el = trackRef.current; if (!el) return 0;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
  }
  function seekTo(r: number) {
    const v = props.videoRef.current;
    if (v && Number.isFinite(v.duration) && v.duration) {
      v.currentTime = r * v.duration; setCur(v.currentTime);
    }
  }
  function down(e: React.PointerEvent) {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(true);
    const r = ratioAt(e.clientX); setScrub(r); seekTo(r);
  }
  function move(e: React.PointerEvent) {
    if (!dragging) return;
    const r = ratioAt(e.clientX); setScrub(r); seekTo(r);
  }
  function up() { setDragging(false); setScrub(null); }
  return (
    <div className="feed-seek-row ui-fade">
      {props.children}
      <span className="seek-time">{fmtTime(shown)}</span>
      <div ref={trackRef} className={`seek-bar${dragging ? " dragging" : ""}`} role="slider"
        aria-label={props.label} aria-valuemin={0} aria-valuemax={Math.round(dur)}
        aria-valuenow={Math.round(shown)} tabIndex={0}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          seekTo(Math.max(0, Math.min(1, ratio + (e.key === "ArrowRight" ? 0.05 : -0.05))));
        }}>
        <div className="seek-track"><div className="seek-fill" style={{ width: `${ratio * 100}%` }} /></div>
        <div className="seek-thumb" style={{ left: `${ratio * 100}%` }} />
        {dragging && dur > 0 && (
          <div className="seek-preview" style={{ left: `${Math.max(6, Math.min(94, ratio * 100))}%` }}>
            {fmtTime(shown)} / {fmtTime(dur)}
          </div>
        )}
      </div>
      <span className="seek-time">{fmtTime(dur)}</span>
    </div>
  );
}

function VerticalPager(props: {
  active: number; count: number; onChange: (idx: number) => void;
  children: React.ReactNode;
}) {
  // v36: drag moves the track by direct DOM transform — no React state
  // per pointermove, so swiping never re-renders the slide list.
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ y: number; t: number; id: number } | null>(null);
  const wheelLockRef = useRef(0);
  const activeRef = useRef(props.active);
  activeRef.current = props.active;
  const countRef = useRef(props.count);
  countRef.current = props.count;
  function apply(dragY: number) {
    const el = trackRef.current; if (!el) return;
    el.style.transform = `translateY(calc(${-activeRef.current * 100}% + ${dragY}px))`;
  }
  useEffect(() => { apply(0); }, [props.active]); // eslint-disable-line react-hooks/exhaustive-deps
  function go(dir: number) {
    props.onChange(Math.max(0, Math.min(countRef.current - 1, activeRef.current + dir)));
  }
  function onPointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea, .seek-bar")) return;
    dragRef.current = { y: e.clientY, t: Date.now(), id: e.pointerId };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = dragRef.current; if (!d || d.id !== e.pointerId) return;
    let dy = e.clientY - d.y;
    if ((activeRef.current === 0 && dy > 0) || (activeRef.current >= countRef.current - 1 && dy < 0)) dy *= 0.35;
    if (Math.abs(dy) > 4) trackRef.current?.classList.add("dragging");
    apply(dy);
  }
  function endDrag(e: React.PointerEvent) {
    const d = dragRef.current; if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    const dy = e.clientY - d.y;
    const dt = Math.max(1, Date.now() - d.t);
    const velocity = Math.abs(dy) / dt;
    trackRef.current?.classList.remove("dragging");
    apply(0);
    if (Math.abs(dy) > 60 || (Math.abs(dy) > 30 && velocity > 0.5)) go(dy < 0 ? 1 : -1);
  }
  function onWheel(e: React.WheelEvent) {
    const now = Date.now();
    if (now - wheelLockRef.current < 700 || Math.abs(e.deltaY) < 24) return;
    wheelLockRef.current = now;
    go(e.deltaY > 0 ? 1 : -1);
  }
  return (
    <div className="feed" onPointerDown={onPointerDown} onPointerMove={onPointerMove}
      onPointerUp={endDrag} onPointerCancel={endDrag} onWheel={onWheel}>
      <div ref={trackRef} className="feed-track">
        {props.children}
      </div>
    </div>
  );
}

function HomeFeed(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  user: UserState | null;
  feedMode: "following" | "foryou"; setFeedMode: (m: "following" | "foryou") => void;
  onRewards: () => void; onWatch: (s: ApiSeries, ep: number) => void;
  onSearch: () => void; onNotifications: () => void; notifDot: boolean;
  onOpenSheet: (s: ApiSeries) => void;
  onToggleSave: (id: string) => void; onToggleLike: (id: string) => void;
  onComment: (s: ApiSeries) => void;
  showToast: (m: string) => void;
  isLocked: (s: ApiSeries, ep: number) => boolean;
  uiHidden: boolean; setUiHidden: (h: boolean) => void;
  // v39: true while the main series player is open over the feed —
  // every feed video pauses so only the player's sound is heard.
  suspended: boolean;
  contentPref: ContentPref; catalogueEmpty: boolean; onShowAll: () => void;
}) {
  const { series, lang, L, user } = props;
  const [active, setActive] = useState(0);
  // v37: feed renders in pages of slides (extends as viewer nears the
  // end) so 100s of episodes across many series never build one huge list.
  const [feedLimit, setFeedLimit] = useState(90);
  const tapRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const uiHidden = props.uiHidden;
  // For You sound: try with sound, browser may force muted autoplay;
  // then first tap / sound button unmutes (user gesture allows sound).
  const [feedMuted, setFeedMuted] = useState(false);
  const feedVideoRef = useRef<HTMLVideoElement | null>(null);
  const feedWrapRef = useRef<HTMLDivElement | null>(null);
  // v39: main player opened over For You -> pause ALL feed videos in
  // the window (not only the active slide). Resume of the active
  // slide is handled by VideoPlayer's paused prop when the player
  // closes, keeping the previous sound state.
  // v40: ref mirror so delayed tap timers (280ms) created before the
  // main player opened cannot act on a stale suspended=false closure
  // and re-play/unmute the feed under the player.
  const suspendedRef = useRef(props.suspended);
  suspendedRef.current = props.suspended;
  // v40: feed position survives the hard unmount below.
  const feedPosRef = useRef<{ key: string; t: number }>({ key: "", t: 0 });
  useEffect(() => {
    if (!props.suspended) return;
    feedWrapRef.current?.querySelectorAll("video").forEach((v) => v.pause());
    feedVideoRef.current?.pause();
  }, [props.suspended]);
  const feedLastTapRef = useRef(0);
  const feedTapTimerRef = useRef<number | null>(null);
  const [feedFlash, setFeedFlash] = useState<{side:"left"|"right";label:string;key:number}|null>(null);
  useEffect(() => () => { if (feedTapTimerRef.current) window.clearTimeout(feedTapTimerRef.current); }, []);
  function setFeedSound(m: boolean) {
    if (suspendedRef.current) return;
    setFeedMuted(m);
    const v = feedVideoRef.current;
    if (v) { v.muted = m; v.volume = 1; if (!m) v.play().catch(() => {}); }
  }
  // Tap on the video (not a button, not a swipe) toggles every overlay:
  // first tap -> only the full-screen video, next tap -> options return.
  function onSlidePointerDown(e: React.PointerEvent) {
    tapRef.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  }
  function onSlidePointerUp(e: React.PointerEvent) {
    const start = tapRef.current;
    tapRef.current = null;
    if (!start) return;
    if ((e.target as HTMLElement).closest("button, a, input, select, textarea, .seek-bar")) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const dy = e.clientY - start.y;
    if (moved > 12 || Date.now() - start.t > 600) return;
    const now = Date.now();
    if (now - feedLastTapRef.current < 300) {
      feedLastTapRef.current = 0;
      if (feedTapTimerRef.current) window.clearTimeout(feedTapTimerRef.current);
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const right = e.clientX > rect.left + rect.width / 2;
      const v = feedVideoRef.current;
      if (v && Number.isFinite(v.duration) && v.duration) {
        v.currentTime = right ? Math.min(v.duration, v.currentTime + 10) : Math.max(0, v.currentTime - 10);
        setFeedFlash({ side: right ? "right" : "left", label: right ? "+10s" : "-10s", key: now });
        window.setTimeout(() => setFeedFlash(null), 650);
      }
      return;
    }
    feedLastTapRef.current = now;
    if (feedTapTimerRef.current) window.clearTimeout(feedTapTimerRef.current);
    feedTapTimerRef.current = window.setTimeout(() => {
      if (feedMuted) { setFeedSound(false); props.setUiHidden(false); return; }
      props.setUiHidden(!uiHidden);
    }, 280);
  }

  useEffect(() => { setActive(0); setFeedLimit(90); props.setUiHidden(false); }, [props.feedMode, lang, props.contentPref]);
  useEffect(() => { props.setUiHidden(false); }, [active]);
  // Mark rule: For You mixes episodes from different series (like real
  // apps); inside a series player only that series' episodes play in
  // order. Deterministic seeded shuffle per series + round-robin across
  // series, so the mix is stable between renders/visits and new series
  // join the mix automatically. With one series it is its episodes in
  // mixed (non-sequential) order.
  const feedSlides = useMemo(() => {
    const hash = (str: string) => {
      let h = 2166136261;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
      return h >>> 0;
    };
    const queues = series.map((s) =>
      s.episodes
        .map((epData) => ({ s, epData, k: hash(`${s.id}:${epData.n}`) }))
        // Playable (free/unlocked, URL present) episodes first in the
        // mix, locked ones after — feed never opens on a locked poster.
        .sort((a, b) => Number(!a.epData.videoUrl) - Number(!b.epData.videoUrl) || a.k - b.k)
        .map(({ s: ss, epData }) => ({ s: ss, epData }))
    );
    const out: typeof queues[number] = [];
    let added = true;
    while (added) {
      added = false;
      for (const q of queues) {
        const next = q.shift();
        if (next) { out.push(next); added = true; }
      }
    }
    return out;
  }, [series]);
  const visibleSlides = feedSlides.slice(0, feedLimit);
  useEffect(() => {
    if (active > feedLimit - 15 && feedLimit < feedSlides.length) {
      setFeedLimit((v) => v + 90);
    }
  }, [active, feedLimit, feedSlides.length]);
  // Only active ±2 slides exist in the DOM; spacers keep pager geometry.
  const feedStart = Math.max(0, active - 2);
  const feedEnd = Math.min(visibleSlides.length, active + 3);

  return (
    <div ref={feedWrapRef} className={`feed-wrap${uiHidden ? " ui-hidden" : ""}`} style={{ position: "relative", flex: 1, overflow: "hidden" }}>
      <div className="feed-top feed-top-v10 ui-fade">
        <span />
        <span className="feed-actions">
          <button className="gift-btn" onClick={props.onSearch} aria-label={L.search}>{Icon.search}</button>
          <button className="gift-btn" onClick={props.onNotifications} aria-label={L.notifications}>
            {Icon.bell}{props.notifDot && <i className="notif-dot" />}
          </button>
          <button className="coin-pill coin-pill-feed" onClick={props.onRewards}
            aria-label={`${L.myCoins}: ${user?.coins ?? 0}`}>
            <span style={{ color: "var(--gold)", display: "grid" }}>{Icon.coin(16)}</span>
          </button>
        </span>
      </div>

      <VerticalPager active={active} count={visibleSlides.length} onChange={setActive}>
        {feedStart > 0 && <div aria-hidden style={{ height: `${feedStart * 100}%` }} />}
        {visibleSlides.slice(feedStart, feedEnd).map(({ s, epData }, wi) => {
          const idx = feedStart + wi;
          const ep = epData.n;
          const liked = user?.likedSeries.includes(s.id);
          const saved = user?.savedSeries.includes(s.id);
          return (
            <section className="slide" key={`${s.id}:${ep}`} data-idx={idx} onPointerDown={onSlidePointerDown} onPointerUp={onSlidePointerUp}>
              <div className="poster-fill" style={{ background: s.posterGradient }}>
                {s.posterUrl && <img className="poster-img" src={posterSrc(s.posterUrl, 360)} srcSet={posterSrcSet(s.posterUrl, [360, 540])} sizes="(max-width: 600px) 100vw, 430px" alt={title(s, lang)} width={540} height={720} loading="lazy" decoding="async" />}
              </div>
              {idx === active && epData?.videoUrl && !props.suspended && (
                // v40: while the main player is open the feed video is
                // NOT in the DOM at all (poster only) — no paused-but-
                // mounted element exists that any effect/timer/race
                // could resurrect. Position is restored on return.
                <VideoPlayer src={epData.videoUrl} muted={feedMuted} loop autoPlay paused={props.suspended} videoRef={feedVideoRef}
                  role="feed"
                  startAt={feedPosRef.current.key === `${s.id}:${ep}` ? feedPosRef.current.t : 0}
                  onTimeUpdate={(t) => { feedPosRef.current = { key: `${s.id}:${ep}`, t }; }}
                  onAutoplayMuted={() => setFeedMuted(true)} />
              )}
              <div className="shade" />

              <div className="rail rail-v10 ui-fade">
                <button aria-label={feedMuted ? L.soundOn : L.soundOff} aria-pressed={feedMuted}
                  onClick={() => setFeedSound(!feedMuted)}>
                  <span className="ic">{Icon.volume(feedMuted)}</span>
                </button>
                <button className={liked ? "on" : ""} aria-pressed={!!liked} aria-label={L.like}
                  onClick={() => props.onToggleLike(s.id)}>
                  <span className="ic">{Icon.heart(!!liked)}</span>{fmtViews(s.likeCount)}
                </button>
                <button onClick={() => props.onComment(s)} aria-label={L.comment}>
                  <span className="ic">{Icon.comment}</span>
                </button>
                <button onClick={() => props.onOpenSheet(s)} aria-label={L.list}>
                  <span className="ic">{Icon.list}</span>
                </button>
                <button className={saved ? "on" : ""} aria-pressed={!!saved} aria-label={L.save}
                  onClick={() => props.onToggleSave(s.id)}>
                  <span className="ic">{Icon.bookmark(!!saved)}</span>{fmtViews(s.saveCount)}
                </button>
                <button onClick={() => {
                  const url = `${window.location.origin}/series/${s.id}`;
                  if (navigator.share) navigator.share({ title: title(s, lang), url }).catch(() => {});
                  else { navigator.clipboard?.writeText(url).catch(() => {}); props.showToast(L.linkCopied); }
                }}>
                  <span className="ic">{Icon.share}</span>
                </button>
              </div>

              {idx === active && feedFlash && (
                <div key={feedFlash.key} className={`seek-flash seek-flash-${feedFlash.side}`} aria-hidden>
                  <span>{feedFlash.side === "right" ? "»" : "«"}</span>{feedFlash.label}
                </div>
              )}
              <button type="button" className="feed-series-name ui-fade" onClick={() => props.onWatch(s, ep)}>
                {title(s, lang)} · {L.episode} {ep}
              </button>
              {idx === active && epData?.videoUrl && (
                <SeekBar videoRef={feedVideoRef} resetKey={`${s.id}:${ep}`} label={L.episode} />
              )}
              <button type="button" className="watch-now-pill ui-fade" onClick={() => props.onWatch(s, ep)}>
                {Icon.play(16)} {L.watchNow}
              </button>
            </section>
          );
        })}
        {visibleSlides.length > feedEnd && (
          <div aria-hidden style={{ height: `${(visibleSlides.length - feedEnd) * 100}%` }} />
        )}
        {series.length === 0 && (
          props.catalogueEmpty && props.contentPref !== "all" ? (
            <LanguageEmpty pref={props.contentPref} L={L} onShowAll={props.onShowAll} />
          ) : (
            <div className="empty-state">
              {props.feedMode === "following" ? L.emptyFollowing : L.emptyList}
              {props.feedMode === "following" && (
                <div style={{ marginTop: 14 }}>
                  <button className="primary-btn" onClick={() => props.setFeedMode("foryou")}>{L.forYou}</button>
                </div>
              )}
            </div>
          )
        )}
      </VerticalPager>
    </div>
  );
}

/* ================= Discover ================= */
function PosterCard({ s, lang, L, rank, viewsOverride, onClick }: {
  s: ApiSeries; lang: Lang; L: ReturnType<typeof strings>;
  rank?: number; viewsOverride?: number; onClick: () => void;
}) {
  return (
    <button type="button" className="poster-card" onClick={onClick} aria-label={title(s, lang)}>
      <div className="poster" style={{ background: s.posterGradient }}>
        {s.posterUrl && <img className="poster-img" src={posterSrc(s.posterUrl, 240)} srcSet={posterSrcSet(s.posterUrl, [240, 360])} sizes="(max-width: 600px) 33vw, 140px" alt={title(s, lang)} width={360} height={480} loading="lazy" decoding="async" />}
        <div className="poster-shade" />
        {rank !== undefined && <span className="rank rank-v10">{rank}</span>}
        <span className="poster-views">{Icon.eye(12)} {fmtViews(viewsOverride ?? s.viewCount)}</span>
        <div className="p-title">{title(s, lang)}</div>
      </div>
      <div className="meta">{title(s, lang)}</div>
      <div className="sub">{genre(s, lang)}</div>
    </button>
  );
}

/** Big banner carousel: view count top-left, title + genre at the
 *  bottom, dots underneath. Swipe/scroll or tap a dot. */
function BannerCarousel(props: {
  items: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  progress: Record<string, number>;
  onOpenSheet: (s: ApiSeries) => void; onWatch: (s: ApiSeries, ep: number) => void;
}) {
  const { items, lang, L } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  useEffect(() => { activeRef.current = 0; setActive(0); trackRef.current?.scrollTo({ left: 0 }); }, [items]);
  if (!items.length) return null;
  return (
    <div className="banner-carousel">
      <div className="banner-track" ref={trackRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.min(items.length - 1, Math.max(0,
            Math.round(el.scrollLeft / Math.max(1, el.clientWidth))));
          if (i !== activeRef.current) { activeRef.current = i; setActive(i); }
        }}>
        {items.map((s, bi) => (
          <div key={s.id} className="banner banner-v10" style={{ background: s.posterGradient }}
            onClick={() => props.onOpenSheet(s)}>
            {s.posterUrl && <img className="banner-img" src={posterSrc(s.posterUrl, 640)} srcSet={posterSrcSet(s.posterUrl, [430, 640])} sizes="(max-width: 600px) 100vw, 430px" alt={title(s, lang)} width={640} height={853} loading={bi === 0 ? "eager" : "lazy"} fetchPriority={bi === 0 ? "high" : "low"} decoding="async" />}
            <div className="banner-shade" />
            <span className="banner-views">{Icon.eye(13)} {fmtViews(s.viewCount)}</span>
            <div className="b-title">{title(s, lang)}</div>
            <div className="b-genre">{genre(s, lang)} · {s.episodes.length} {L.episodes}</div>
            <button type="button" className="banner-play" aria-label={L.watchNow}
              onClick={(e) => { e.stopPropagation(); props.onWatch(s, props.progress[s.id] ?? 1); }}>
              {Icon.play(20)}
            </button>
          </div>
        ))}
      </div>
      <div className="banner-dots" role="tablist" aria-label={L.popularShows}>
        {items.map((s, i) => (
          <button key={s.id} type="button" aria-label={`${i + 1}`}
            className={i === active ? "active" : ""}
            onClick={() => trackRef.current?.scrollTo({
              left: i * trackRef.current.clientWidth, behavior: "smooth" })} />
        ))}
      </div>
    </div>
  );
}

/** v37: grids render one page of posters at a time (more series are
 *  coming); nothing is removed, the rest loads on tap. */
function ShowMore(props: { total: number; visible: number; onMore: () => void }) {
  if (props.total <= props.visible) return null;
  return (
    <button type="button" className="show-more-btn" onClick={props.onMore}>
      Show more ({props.total - props.visible})
    </button>
  );
}

function CategoryGrids(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  onOpenSheet: (s: ApiSeries) => void;
}) {
  const { series, lang, L } = props;
  const genres = useMemo(
    () => Array.from(new Set(series.map((s) => genre(s)))),
    [series]);
  return (
    <>
      {genres.map((g) => {
        const items = byViews(series.filter((s) => genre(s) === g));
        if (!items.length) return null;
        return <GenreGrid key={g} genreName={g} items={items} lang={lang} L={L}
          onOpenSheet={props.onOpenSheet} />;
      })}
    </>
  );
}

function GenreGrid(props: {
  genreName: string; items: ApiSeries[]; lang: Lang;
  L: ReturnType<typeof strings>; onOpenSheet: (s: ApiSeries) => void;
}) {
  const [visible, setVisible] = useState(6);
  return (
    <div>
      <div className="row-head"><h3>{props.genreName}</h3></div>
      <div className="grid">
        {props.items.slice(0, visible).map((s) => (
          <PosterCard key={s.id} s={s} lang={props.lang} L={props.L}
            onClick={() => props.onOpenSheet(s)} />
        ))}
      </div>
      <ShowMore total={props.items.length} visible={visible}
        onMore={() => setVisible((v) => v + 12)} />
    </div>
  );
}

function Discover(props: {
  series: ApiSeries[]; lang: Lang;
  L: ReturnType<typeof strings>;
  contentPref: ContentPref; onShowAll: () => void;
  sub: DiscoverSub; setSub: (s: DiscoverSub) => void;
  period: RankPeriod; setPeriod: (p: RankPeriod) => void;
  progress: Record<string, number>;
  onOpenSheet: (s: ApiSeries) => void; onWatch: (s: ApiSeries, ep: number) => void;
}) {
  const { series, lang, L, sub, period } = props;
  const popular = useMemo(() => byViews(series), [series]);
  const newest = useMemo(() => byNewest(series), [series]);
  const ranked = useMemo(
    () => byViews(series, period === "categories" ? undefined : period),
    [series, period]);
  const langSeries = (l: ContentLang) => byViews(series.filter((s) => s.lang === l));
  const PAGE = 18;
  const [visible, setVisible] = useState(PAGE);
  useEffect(() => { setVisible(PAGE); }, [sub, period, series]);
  const more = () => setVisible((v) => v + PAGE);

  const subtabs: { id: DiscoverSub; label: string }[] = [
    { id: "popular", label: L.popular },
    { id: "rank", label: L.topRank },
    { id: "new", label: L.newTab },
    { id: "bangla", label: L.bangla },
    { id: "hindi", label: L.hindi },
  ];
  const rankChips: { id: RankPeriod; label: string }[] = [
    { id: "daily", label: L.daily },
    { id: "weekly", label: L.weekly },
    { id: "monthly", label: L.monthly },
    { id: "categories", label: L.categories },
  ];

  return (
    <div className="page page-v9 page-v10">
      <div className="subtabs subtabs-v10" role="tablist" aria-label={L.discover}>
        {subtabs.map((s) => (
          <button key={s.id} role="tab" aria-selected={sub === s.id}
            className={sub === s.id ? "active" : ""}
            onClick={() => props.setSub(s.id)}>{s.label}</button>
        ))}
      </div>

      {series.length === 0 && props.contentPref !== "all" ? (
        <LanguageEmpty pref={props.contentPref} L={L} onShowAll={props.onShowAll} />
      ) : sub === "rank" ? (
        <>
          <div className="chips rank-chips" role="tablist" aria-label={L.topRank}>
            {rankChips.map((c) => (
              <button key={c.id} role="tab" aria-selected={period === c.id}
                className={`chip ${period === c.id ? "active" : ""}`}
                onClick={() => props.setPeriod(c.id)}>{c.label}</button>
            ))}
          </div>
          {period === "categories" ? (
            <CategoryGrids series={series} lang={lang} L={L} onOpenSheet={props.onOpenSheet} />
          ) : (
            <>
              <div className="grid">
                {ranked.slice(0, 6).map((s, i) => (
                  <PosterCard key={s.id} s={s} lang={lang} L={L} rank={i + 1}
                    viewsOverride={periodViews(s, period)}
                    onClick={() => props.onOpenSheet(s)} />
                ))}
                {ranked.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
              </div>
              <div className="row-head"><h3>{L.bestOfDrama}</h3></div>
              <div className="poster-row">
                {popular.slice(0, 12).map((s) => (
                  <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
                ))}
              </div>
            </>
          )}
        </>
      ) : sub === "new" ? (
        <>
          <div className="row-head row-head-first"><h3>{L.newReleases}</h3></div>
          <div className="grid">
            {newest.slice(0, visible).map((s) => (
              <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
            ))}
            {newest.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
          </div>
          <ShowMore total={newest.length} visible={visible} onMore={more} />
        </>
      ) : sub === "bangla" || sub === "hindi" ? (
        <>
          <BannerCarousel items={langSeries(sub === "bangla" ? "bn" : "hi").slice(0, 4)}
            lang={lang} L={L} progress={props.progress}
            onOpenSheet={props.onOpenSheet} onWatch={props.onWatch} />
          <div className="row-head"><h3>{sub === "bangla" ? L.banglaShows : L.hindiShows}</h3></div>
          <div className="grid">
            {langSeries(sub === "bangla" ? "bn" : "hi").slice(0, visible).map((s) => (
              <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
            ))}
            {langSeries(sub === "bangla" ? "bn" : "hi").length === 0 &&
              (props.contentPref !== "all"
                ? <LanguageEmpty pref={sub === "bangla" ? "bn" : "hi"} L={L} onShowAll={props.onShowAll} />
                : <div className="empty-state">{L.emptySearch}</div>)}
          </div>
          <ShowMore total={langSeries(sub === "bangla" ? "bn" : "hi").length}
            visible={visible} onMore={more} />
        </>
      ) : (
        <>
          <BannerCarousel items={popular.slice(0, 4)} lang={lang} L={L}
            progress={props.progress}
            onOpenSheet={props.onOpenSheet} onWatch={props.onWatch} />
          <div className="row-head"><h3>{L.popularShows}</h3></div>
          <div className="grid">
            {popular.slice(0, visible).map((s) => (
              <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
            ))}
            {popular.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
          </div>
          <ShowMore total={popular.length} visible={visible} onMore={more} />
          <CategoryGrids series={series} lang={lang} L={L} onOpenSheet={props.onOpenSheet} />
        </>
      )}
    </div>
  );
}

/* ================= Series sheet ================= */
function SeriesSheet(props: {
  series: ApiSeries; lang: Lang; L: ReturnType<typeof strings>;
  isLocked: (s: ApiSeries, ep: number) => boolean;
  playingEpisode?: number;
  progressEpisode?: number;
  onClose: () => void; onEpisode: (ep: number) => void;
}) {
  const { series: s, lang, L } = props;
  const ranges = useMemo(() => {
    const out: [number, number][] = [];
    for (let start = 1; start <= s.episodes.length; start += 30) {
      out.push([start, Math.min(start + 29, s.episodes.length)]);
    }
    return out;
  }, [s.episodes.length]);
  const [range, setRange] = useState(0);
  const [from, to] = ranges[range] ?? [1, s.episodes.length];

  return (
    <div className="sheet-wrap" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title(s, lang)}>
        <div className="grab" />
        <button className="sheet-close" onClick={props.onClose} aria-label={L.close}>×</button>
        <div className="sheet-head">
          <div className="poster" style={{ background: s.posterGradient }}>
            {s.posterUrl && <img className="poster-img" src={posterSrc(s.posterUrl, 240)} srcSet={posterSrcSet(s.posterUrl, [240, 360])} sizes="(max-width: 600px) 33vw, 140px" alt={title(s, lang)} width={360} height={480} loading="lazy" decoding="async" />}
            <div className="poster-shade" />
            <div className="p-title">{title(s, lang)}</div>
          </div>
          <div>
            <h3>{title(s, lang)}</h3>
            <div className="sub" style={{ color: "var(--muted2)", fontSize: 13, marginTop: 4 }}>
              {s.episodes.length} {L.episodes} · {genre(s, lang)} · {fmtViews(s.viewCount)} {L.views}
            </div>
            <div className="hook">{hook(s, lang)}</div>
          </div>
        </div>

        <div className="range-tabs">
          {ranges.map(([a, b], i) => (
            <button key={a} className={`chip ${range === i ? "active" : ""}`}
              onClick={() => setRange(i)}>
              {num(a, lang)}–{num(b, lang)}
            </button>
          ))}
        </div>

        <div className="ep-grid">
          {s.episodes.slice(from - 1, to).map((ep) => {
            const locked = props.isLocked(s, ep.n);
            return (
              <button key={ep.n}
                className={`ep-btn ${locked ? "locked" : "free"} ${props.playingEpisode === ep.n ? "playing" : ""}`}
                onClick={() => props.onEpisode(ep.n)}>
                {locked ? Icon.lock(15) : null}
                {num(ep.n, lang)}
                <small>{locked ? `${num(s.coinCost, lang)} coin` : L.free}</small>
              </button>
            );
          })}
        </div>

        <button className="watch-btn" onClick={() => props.onEpisode(props.progressEpisode ?? 1)}>
          {Icon.play(18)} {L.watchNow} — {L.episode} {num(props.progressEpisode ?? 1, lang)}
        </button>
      </div>
    </div>
  );
}

/* ================= Unlock sheet ================= */
function UnlockSheet(props: {
  series: ApiSeries; episode: number; lang: Lang;
  L: ReturnType<typeof strings>; coins: number; vipPrice: number;
  adCoinReward: number;
  onClose: () => void;
  onUnlock: (method: "coin" | "ad") => void;
  onVip: () => void;
}) {
  const { series: s, lang, L } = props;
  const [adPlaying, setAdPlaying] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <div className="sheet-wrap" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={L.unlockTitle}>
        <div className="grab" />
        <button className="sheet-close" onClick={props.onClose} aria-label={L.close}>×</button>
        <h3 style={{ fontSize: 19 }}>{L.unlockTitle}</h3>
        <p style={{ color: "var(--muted)", fontSize: 14, marginTop: 6, lineHeight: 1.6 }}>
          {title(s, lang)} · {L.episode} {num(props.episode, lang)}
        </p>

        {adPlaying ? (
          <RewardedAd watchingLabel={L.adWatching} fallbackLabel={L.adFallback}
            onComplete={() => { setAdPlaying(false); props.onUnlock("ad"); }}
            onDismiss={() => setAdPlaying(false)} />
        ) : (
          <>
            <button className="unlock-opt" onClick={() => setAdPlaying(true)}>
              <span className="ic" style={{ background: "rgba(37,99,235,.2)", color: "#7db3ff" }}>{Icon.play(20)}</span>
              <span>{L.unlockAd} (+{num(props.adCoinReward, lang)} coins)
                <small>{num(AD_UNLOCK_SECONDS, lang)}s</small></span>
            </button>
            <button className="unlock-opt" disabled={busy}
              onClick={() => { setBusy(true); props.onUnlock("coin"); }}>
              <span className="ic" style={{ background: "rgba(245,185,66,.16)", color: "var(--gold)" }}>{Icon.coin(24)}</span>
              <span>{num(s.coinCost, lang)} {L.unlockCoin}
                <small>{L.myCoins}: {num(props.coins, lang)}</small></span>
            </button>
            <button className="unlock-opt gold" onClick={props.onVip}>
              <span className="ic" style={{ background: "rgba(245,185,66,.2)", color: "var(--gold)" }}>{Icon.crown}</span>
              <span>{L.unlockVip}
                <small>৳{num(props.vipPrice, lang)}{L.perMonth}</small></span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/* ================= Player ================= */
function Player(props: {
  series: ApiSeries; episode: number; lang: Lang;
  L: ReturnType<typeof strings>;
  isLocked: (s: ApiSeries, ep: number) => boolean;
  user: UserState | null; showToast: (m: string) => void;
  onToggleSave: (id: string) => void; onToggleLike: (id: string) => void;
  onComment: (s: ApiSeries) => void;
  onClose: () => void; onEpisode: (ep: number) => void; onOpenSheet: () => void;
}) {
  const { series: s, episode, lang, L } = props;
  const ep = s.episodes[episode - 1];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playingNow, setPlayingNow] = useState(false);
  const [muted, setMuted] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [uiHidden, setUiHidden] = useState(false);
  const tapRef = useRef<{ x: number; y: number; t: number; onControl: boolean; swiped: boolean } | null>(null);
  const lastTapRef = useRef(0);
  const [seekFlash, setSeekFlash] = useState<{ side: "left" | "right"; label: string; key: number } | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const uiTimerRef = useRef<number | null>(null);
  const lastTimeRef = useRef(-1);
  const endedRef = useRef(0);
  // Single tap toggles all options (or unmutes first); double tap
  // right side +10s, left side -10s, with a brief indicator.
  function goEpisode(dir: 1 | -1) {
    const next = episode + dir;
    if (next >= 1 && next <= s.episodes.length) props.onEpisode(next);
  }
  function onPlayerPointerDown(e: React.PointerEvent) {
    tapRef.current = { x: e.clientX, y: e.clientY, t: Date.now(),
      onControl: !!(e.target as HTMLElement).closest("button, a, input, select, textarea, .seek-bar"),
      swiped: false };
  }
  // Fire the swipe during the move (not only on release): browsers can
  // cancel pointerup, and starting on rail/buttons must not block it.
  // Only the seek slider is excluded so scrubbing still works.
  function onPlayerPointerUp(e: React.PointerEvent) {
    const start = tapRef.current;
    tapRef.current = null;
    if (!start) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const dy = e.clientY - start.y;
    void dy;
    // Swipe itself is handled by the shared VerticalPager (same as For You).
    if (start.onControl) return;
    if (moved > 12 || Date.now() - start.t > 600) return;
    const now = Date.now();
    if (now - lastTapRef.current < 300) {
      lastTapRef.current = 0;
      if (uiTimerRef.current) window.clearTimeout(uiTimerRef.current);
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const right = e.clientX > rect.left + rect.width / 2;
      const v = videoRef.current;
      if (v && Number.isFinite(v.duration)) {
        v.currentTime = right
          ? Math.min(v.duration, v.currentTime + 10)
          : Math.max(0, v.currentTime - 10);
        setSeekFlash({ side: right ? "right" : "left", label: right ? "+10s" : "-10s", key: now });
        if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => setSeekFlash(null), 650);
      }
      return;
    }
    lastTapRef.current = now;
    if (uiTimerRef.current) window.clearTimeout(uiTimerRef.current);
    uiTimerRef.current = window.setTimeout(() => {
      if (muted) {
        const v = videoRef.current;
        setMuted(false); setUiHidden(false);
        if (v) { v.muted = false; v.volume = 1; v.play().catch(() => {}); }
      } else setUiHidden((h) => !h);
    }, 280);
  }
  useEffect(() => () => {
    if (uiTimerRef.current) window.clearTimeout(uiTimerRef.current);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
  }, []);

  // Locked episodes never receive a video URL from the API; fetch via unlock API.
  const [src, setSrc] = useState(ep?.videoUrl ?? "");
  useEffect(() => {
    setSrc(ep?.videoUrl ?? "");
    lastTimeRef.current = -1; setVideoError(false);
    if (ep && !ep.videoUrl) {
      fetch("/api/unlock", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seriesId: s.id, episode, method: "vip" }),
      }).then((r) => r.json()).then((d) => {
        if (d.videoUrl) setSrc(d.videoUrl); else setVideoError(true);
      }).catch(() => setVideoError(true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.id, episode, retryKey]);

  function togglePlay() {
    const v = videoRef.current;
    if (!v || videoError) return;
    if (v.paused) v.play().catch(() => setVideoError(true));
    else v.pause();
  }
  const fmt = (sec: number) => {
    if (!Number.isFinite(sec) || sec < 0) return "0:00";
    const m = Math.floor(sec / 60), ss = Math.floor(sec % 60);
    return `${m}:${String(ss).padStart(2, "0")}`;
  };

  const epStart = Math.max(0, episode - 3);
  const epEnd = Math.min(s.episodes.length, episode + 2);
  return (
    <div className={`player${uiHidden ? " ui-hidden" : ""}`} onPointerDown={onPlayerPointerDown} onPointerUp={onPlayerPointerUp} onPointerCancel={() => { tapRef.current = null; }}>
      <VerticalPager active={episode - 1} count={s.episodes.length} onChange={(idx) => props.onEpisode(idx + 1)}>
        {epStart > 0 && <div aria-hidden style={{ height: `${epStart * 100}%` }} />}
        {s.episodes.slice(epStart, epEnd).map((epData, wi) => {
          const idx = epStart + wi;
          return (
          <section className="slide" key={epData.n} aria-hidden={idx !== episode - 1}>
            {(
              <div className="poster-fill" style={{ position: "absolute", inset: 0, background: s.posterGradient }}>
                {s.posterUrl && <img className="poster-img" src={posterSrc(s.posterUrl, 360)} srcSet={posterSrcSet(s.posterUrl, [360, 540])} sizes="(max-width: 600px) 100vw, 430px" alt="" width={540} height={720} loading="lazy" decoding="async" />}
              </div>
            )}
            {idx === episode - 1 && src && !videoError && (
              <VideoPlayer key={`${src}-${retryKey}`} src={src} autoPlay muted={muted} videoRef={videoRef} role="main"
                onAutoplayMuted={() => setMuted(true)}
                onPlay={() => setPlayingNow(true)}
                onPause={() => setPlayingNow(false)}
                onError={() => setVideoError(true)}
                onEnded={() => {
                  if (endedRef.current === episode) return;
                  endedRef.current = episode;
                  if (episode < s.episodes.length) props.onEpisode(episode + 1);
                }} />
            )}
            <div className="shade" />
            {idx === episode - 1 && src && !videoError && (
              <SeekBar videoRef={videoRef} resetKey={`${s.id}:${episode}:${src}`} label={L.episode}>
                <button className="seek-play" aria-label={playingNow ? "Pause" : "Play"}
                  onClick={togglePlay}>{playingNow ? "❚❚" : Icon.play(16)}</button>
              </SeekBar>
            )}
          </section>
          );
        })}
        {s.episodes.length > epEnd && (
          <div aria-hidden style={{ height: `${(s.episodes.length - epEnd) * 100}%` }} />
        )}
      </VerticalPager>
      <div className="player-top ui-fade">
        <button className="icon-btn" onClick={props.onClose} aria-label={L.back}>{Icon.back}</button>
        <button className="icon-btn" style={{ marginLeft: "auto" }}
          aria-label={muted ? L.soundOn : L.soundOff}
          onClick={() => { const v = videoRef.current; const next = !muted; setMuted(next); if (v) { v.muted = next; v.volume = 1; if (!next) v.play().catch(() => {}); } }}>{Icon.volume(muted)}</button>
      </div>

      <div className="player-mid">
        {videoError ? (
          <div className="video-error" role="alert">
            <p>{L.videoError}</p>
            <button className="primary-btn" onClick={(e) => { e.stopPropagation(); setRetryKey(retryKey + 1); }}>
              {L.retry}
            </button>
          </div>
        ) : !playingNow && !uiHidden && (
          <button className="play-big ui-fade" aria-label="Play" onClick={togglePlay}>{Icon.play(32)}</button>
        )}
      </div>


      {seekFlash && (
        <div key={seekFlash.key} className={`seek-flash seek-flash-${seekFlash.side}`} aria-hidden>
          <span>{seekFlash.side === "right" ? "»" : "«"}</span>{seekFlash.label}
        </div>
      )}
      <div className="rail rail-v10 player-rail ui-fade">
        <button className={props.user?.likedSeries.includes(s.id) ? "on" : ""}
          aria-pressed={!!props.user?.likedSeries.includes(s.id)} aria-label={L.like}
          onClick={() => props.onToggleLike(s.id)}>
          <span className="ic">{Icon.heart(!!props.user?.likedSeries.includes(s.id))}</span>{fmtViews(s.likeCount)}
        </button>
        <button onClick={() => props.onComment(s)} aria-label={L.comment}>
          <span className="ic">{Icon.comment}</span>
        </button>
        <button onClick={props.onOpenSheet} aria-label={L.list}>
          <span className="ic">{Icon.list}</span>
        </button>
        <button className={props.user?.savedSeries.includes(s.id) ? "on" : ""}
          aria-pressed={!!props.user?.savedSeries.includes(s.id)} aria-label={L.save}
          onClick={() => props.onToggleSave(s.id)}>
          <span className="ic">{Icon.bookmark(!!props.user?.savedSeries.includes(s.id))}</span>{fmtViews(s.saveCount)}
        </button>
        <button onClick={() => {
          const url = `${window.location.origin}/series/${s.id}`;
          if (navigator.share) navigator.share({ title: title(s, lang), url }).catch(() => {});
          else { navigator.clipboard?.writeText(url).catch(() => {}); props.showToast(L.linkCopied); }
        }} aria-label={L.share}>
          <span className="ic">{Icon.share}</span>
        </button>
      </div>

    </div>
  );
}

/* ================= Rewards ================= */
function Rewards(props: {
  lang: Lang; L: ReturnType<typeof strings>; user: UserState; vip: boolean;
  settings: Settings;
  initialPack?: string | null;
  tab: "wallet" | "rewards"; setTab: (t: "wallet" | "rewards") => void;
  onDiscover: () => void;
  onUser: (u: UserState) => void; showToast: (m: string) => void;
}) {
  const { lang, L, user, settings } = props;
  const packs = settings.coinPacks;
  const [packId, setPackId] = useState<string>(
    props.initialPack ?? packs[1]?.id ?? packs[0]?.id ?? "vip-monthly");
  // Default to the payment method Mark actually set a number for.
  const [method, setMethod] = useState<"bkash" | "nagad">(
    settings.bkashNumber ? "bkash" : "nagad");
  const [payBusy, setPayBusy] = useState(false);
  const payRef = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState("");
  const [trxId, setTrxId] = useState("");
  const [adPlaying, setAdPlaying] = useState(false);
  const rewards = settings.checkinRewards?.length ? settings.checkinRewards : [10, 20, 30, 40, 50, 60, 90];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
  const checkedToday = user.lastCheckin === today;

  function adCoinDone() {
    setAdPlaying(false);
    fetch("/api/checkin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "adCoin" }),
    }).then(async (r) => {
      const d = await r.json();
      if (d.user) props.onUser(d.user);
      if (r.status === 429) props.showToast(L.adCoinLimit);
      else if (d.reward) props.showToast(`+${d.reward} coins`);
    }).catch(() => props.showToast(L.loadError));
  }

  async function checkin() {
    const res = await fetch("/api/checkin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "checkin" }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.user) props.onUser(data.user);
    if (res.ok) props.showToast(`+${data.reward} coins`);
    else if (res.status !== 409) props.showToast(L.loadError);
  }

  async function submitPayment() {
    if (!phone.trim() || !trxId.trim()) { props.showToast(L.fillPayment); return; }
    if (!/^(\+?880|0)1[3-9]\d{8}$/.test(phone.replace(/[\s-]/g, ""))) {
      props.showToast(L.invalidPhone); return;
    }
    if (!/^[A-Za-z0-9]{6,20}$/.test(trxId.trim())) {
      props.showToast(L.invalidTrx); return;
    }
    setPayBusy(true);
    try {
      const res = await fetch("/api/payment-request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packId, method, phone: phone.trim(), trxId: trxId.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        props.showToast(L.paySent);
        setPhone(""); setTrxId("");
      } else if (data.error === "trx_already_used") props.showToast(L.trxUsed);
      else if (data.error === "invalid_phone") props.showToast(L.invalidPhone);
      else if (data.error === "invalid_trx") props.showToast(L.invalidTrx);
      else props.showToast(L.authError);
    } catch { props.showToast(L.loadError); }
    finally { setPayBusy(false); }
  }

  const adUsedToday = user.adCoinDay === today ? (user.adCoinCount ?? 0) : 0;
  const adLeft = Math.max(0, 10 - adUsedToday);
  const [notifBusy, setNotifBusy] = useState(false);

  // Notification coin: granted once, only after the browser really
  // grants permission. Denied/unsupported -> honest message, no coin.
  async function enableNotifications() {
    if (user.notifCoinClaimed) return;
    if (typeof window === "undefined" || !("Notification" in window)) {
      props.showToast(L.notifUnsupported);
      return;
    }
    setNotifBusy(true);
    try {
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      if (permission !== "granted") {
        props.showToast(L.notifDenied);
        return;
      }
      const res = await fetch("/api/checkin", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "notificationCoin" }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.user) props.onUser(data.user);
      if (res.ok) props.showToast(`+${data.reward} coins`);
      else if (res.status !== 409) props.showToast(L.loadError);
    } catch {
      props.showToast(L.loadError);
    } finally {
      setNotifBusy(false);
    }
  }

  const doneCount = checkedToday ? user.checkinDay : user.checkinDay % rewards.length;
  const taskRow = (
    icon: React.ReactNode, titleText: string, subText: string,
    actionLabel: string, onAction: () => void, disabled = false, rewardText?: string
  ) => (
    <div className="task-row">
      <span className="task-ic">{icon}</span>
      <span className="task-text"><b>{titleText}</b><small>{subText}</small></span>
      {rewardText && <span className="task-reward">{rewardText}</span>}
      <button className="task-btn" disabled={disabled} onClick={onAction}>{actionLabel}</button>
    </div>
  );

  return (
    <div className="page page-v9 page-v10">
      <div className="wallet-tabs" role="tablist" aria-label={L.rewards}>
        <button role="tab" aria-selected={props.tab === "wallet"}
          className={props.tab === "wallet" ? "active" : ""}
          onClick={() => props.setTab("wallet")}>{L.wallet}</button>
        <button role="tab" aria-selected={props.tab === "rewards"}
          className={props.tab === "rewards" ? "active" : ""}
          onClick={() => props.setTab("rewards")}>{L.rewards}</button>
      </div>

      <div className="coin-hero coin-hero-v10">
        <span style={{ color: "var(--gold)" }}>{Icon.coin(52)}</span>
        <div>
          <div className="amt">{user.coins}</div>
          <div className="lbl">{L.coinBalance}{props.vip ? " · VIP ✓" : ""}</div>
          <div className="earned">{L.earnedCoins}: <b>{user.earnedCoins ?? 0}</b></div>
        </div>
      </div>

      {props.tab === "rewards" ? (
        <>
          <div className="card streak-card">
            <h3><span className="flame-ic">{Icon.flame}</span> {L.streak}</h3>
            <div className="checkin-row streak-row">
              {rewards.map((r, i) => (
                <div key={i} className={`checkin-day streak-day ${i < doneCount ? "done" : ""} ${i === doneCount && !checkedToday ? "today" : ""}`}>
                  <span className="streak-flame">{i < doneCount ? Icon.check : Icon.flame}</span>
                  {L.day} {i + 1}<b>{r}</b>
                </div>
              ))}
            </div>
            <button className="primary-btn" disabled={checkedToday} onClick={checkin}>
              {checkedToday ? L.claimed : `${L.claim} ${rewards[doneCount % rewards.length]} coins`}
            </button>
          </div>

          <div className="row-head"><h3>{L.dailyRewards}</h3></div>
          <div className="card task-card">
            {adPlaying ? (
              <RewardedAd watchingLabel={L.adWatching} fallbackLabel={L.adFallback}
                onComplete={adCoinDone} onDismiss={() => setAdPlaying(false)} />
            ) : taskRow(
              Icon.play(20), L.taskWatchAd,
              `${L.taskWatchAdSub} · ${L.adCoinLeft} ${adLeft} ${L.adCoinTimes}`,
              adLeft > 0 ? L.watch : L.claimed,
              () => setAdPlaying(true), adLeft <= 0,
              `+${settings.adCoinReward ?? 30}`)}
            {taskRow(Icon.playCircle, L.taskWatchEpisode, L.taskWatchEpisodeSub,
              L.go, props.onDiscover)}
            {taskRow(Icon.flame, L.taskCheckin, L.taskCheckinSub,
              checkedToday ? L.claimed : L.claim, checkin, checkedToday,
              `+${rewards[doneCount % rewards.length]}`)}
          </div>

          <div className="row-head"><h3>{L.oneTimeRewards}</h3></div>
          <div className="card task-card">
            {taskRow(Icon.bell, L.taskNotifications, L.taskNotificationsSub,
              user.notifCoinClaimed ? L.claimed : L.go,
              enableNotifications, !!user.notifCoinClaimed || notifBusy,
              `+${settings.notificationCoinReward ?? 20}`)}
            {taskRow(Icon.share, L.taskShare, L.taskShareSub, L.shareBtn, () => {
              const url = window.location.origin;
              if (navigator.share) navigator.share({ title: "PremKotha", url }).catch(() => {});
              else { navigator.clipboard?.writeText(url).catch(() => {}); props.showToast(L.linkCopied); }
            })}
            {taskRow(Icon.user, L.taskCommunity, L.taskCommunitySub, L.join,
              () => props.showToast(L.comingSoon))}
            {taskRow(Icon.heart(false), L.taskFollow, L.taskFollowSub, L.follow,
              () => props.showToast(L.comingSoon))}
          </div>
        </>
      ) : (
        <>
          <div className="vip-card">
            <h3>{Icon.crown} {L.vipTitle}</h3>
            <p>{L.vipDesc}</p>
            <div className="vip-price">৳{settings.vipPriceBdt}<small>{L.perMonth}</small></div>
            <button className="primary-btn" style={{ marginTop: 14 }}
              onClick={() => {
                setPackId("vip-monthly");
                props.showToast(L.vipSelected);
                payRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}>{L.buyVip}{packId === "vip-monthly" ? " ✓" : ""}</button>
          </div>

          <div className="card">
            <h3>{L.coinPacks}</h3>
            <div className="pack-grid">
              {packs.map((pk) => (
                <button key={pk.id} className={`pack ${packId === pk.id ? "sel" : ""}`}
                  onClick={() => setPackId(pk.id)}>
                  <div className="coins">{pk.coins}</div>
                  <div className="bonus">{pk.bonus ? `+${pk.bonus} ${L.bonus}` : ""}</div>
                  <div className="price">৳{pk.priceBdt}</div>
                </button>
              ))}
            </div>

            <div className="pay-form" ref={payRef}>
              {packId === "vip-monthly" && (
                <div className="pay-number"><span>{L.vipTitle} — <b>৳{settings.vipPriceBdt}{L.perMonth}</b></span></div>
              )}
              <div style={{ color: "var(--muted)", fontSize: 14 }}>{L.payWith}</div>
              {(method === "bkash" ? settings.bkashNumber : settings.nagadNumber) ? (
                <div className="pay-number">
                  <span>{L.sendMoneyTo} ({method === "bkash" ? "bKash" : "Nagad"}):{" "}
                    <b>{method === "bkash" ? settings.bkashNumber : settings.nagadNumber}</b></span>
                  <button className="small-btn" onClick={() => {
                    navigator.clipboard?.writeText(method === "bkash" ? settings.bkashNumber : settings.nagadNumber);
                    props.showToast(L.copied);
                  }}>{L.copy}</button>
                </div>
              ) : (
                <div className="pay-number warn">{L.numberNotSet}</div>
              )}
              <div className="pay-methods">
                <button className={`pay-method ${method === "bkash" ? "sel-bkash" : ""}`}
                  onClick={() => setMethod("bkash")}>bKash</button>
                <button className={`pay-method ${method === "nagad" ? "sel-nagad" : ""}`}
                  onClick={() => setMethod("nagad")}>Nagad</button>
              </div>
              <input className="field" inputMode="tel" placeholder={L.phone} aria-label={L.phone}
                autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <input className="field" placeholder={L.trxId} aria-label={L.trxId}
                autoComplete="off" value={trxId} onChange={(e) => setTrxId(e.target.value)} />
              <button className="primary-btn" onClick={submitPayment}
                disabled={payBusy || !(method === "bkash" ? settings.bkashNumber : settings.nagadNumber)}>
                {L.submit}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ================= My Shows =================
 * Continue watching / Saved / Finished. Finished is derived from
 * progress reaching the last episode — no extra tracking table. */
function MyShows(props: {
  series: ApiSeries[]; recommendedSeries: ApiSeries[];
  contentPref: ContentPref; onShowAll: () => void;
  lang: Lang; L: ReturnType<typeof strings>; user: UserState;
  tab: "watching" | "saved" | "completed";
  setTab: (t: "watching" | "saved" | "completed") => void;
  onOpenSheet: (s: ApiSeries) => void;
  onWatch: (s: ApiSeries, ep: number) => void;
  onDiscover: () => void;
}) {
  const { series, lang, L, user, tab } = props;
  const withProgress = Object.entries(user.progress)
    .map(([id, ep]) => ({ s: series.find((x) => x.id === id), ep }))
    .filter((x) => x.s) as { s: ApiSeries; ep: number }[];
  const continuing = withProgress.filter(({ s, ep }) => ep < s.episodes.length);
  const finished = withProgress.filter(({ s, ep }) => ep >= s.episodes.length);
  const saved = series.filter((s) => user.savedSeries.includes(s.id));
  // Recommended respects the content-language pick; the viewer's own
  // watching/saved/completed lists above never hide their shows.
  const [visible, setVisible] = useState(18);
  useEffect(() => { setVisible(18); }, [tab]);
  const recommended = byViews(props.recommendedSeries.filter((s) =>
    !user.savedSeries.includes(s.id) && !(s.id in user.progress))).slice(0, 6);

  const continueCard = ({ s, ep }: { s: ApiSeries; ep: number }, done: boolean) => (
    <button type="button" key={s.id} className="poster-card"
      onClick={() => (done ? props.onOpenSheet(s) : props.onWatch(s, ep))}
      aria-label={title(s, lang)}>
      <div className="poster" style={{ background: s.posterGradient }}>
        {s.posterUrl && <img className="poster-img" src={posterSrc(s.posterUrl, 240)} srcSet={posterSrcSet(s.posterUrl, [240, 360])} sizes="(max-width: 600px) 33vw, 140px" alt={title(s, lang)} width={360} height={480} loading="lazy" decoding="async" />}
        <div className="poster-shade" />
        {done
          ? <span className="badge vip">{L.finishedBadge}</span>
          : <span className="play-chip">{Icon.play(16)}</span>}
        <span className="poster-views">{Icon.eye(12)} {fmtViews(s.viewCount)}</span>
        <span className="continue-progress"><i style={{ width: `${Math.min(100, Math.max(4, (ep / Math.max(1, s.episodes.length)) * 100))}%` }} /></span>
        <div className="p-title">{title(s, lang)}</div>
      </div>
      <div className="meta">{title(s, lang)}</div>
      <div className="sub">{genre(s)} · {L.episode} {ep} / {s.episodes.length}</div>
    </button>
  );

  const tabs: { id: typeof tab; label: string }[] = [
    { id: "watching", label: L.currentlyWatching },
    { id: "saved", label: L.savedList },
    { id: "completed", label: L.completed },
  ];

  return (
    <div className="page page-v9 page-v10">
      <div className="subtabs subtabs-v10 myshows-tabs" role="tablist" aria-label={L.myShows}>
        {tabs.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id}
            className={tab === x.id ? "active" : ""}
            onClick={() => props.setTab(x.id)}>{x.label}</button>
        ))}
      </div>

      {tab === "watching" && (continuing.length ? (
        <><div className="grid">{continuing.slice(0, visible).map((x) => continueCard(x, false))}</div><ShowMore total={continuing.length} visible={visible} onMore={() => setVisible((v) => v + 18)} /></>
      ) : (
        <div className="empty-state">{L.emptyContinue}
          <div style={{ marginTop: 12 }}>
            <button className="primary-btn btn-inline" onClick={props.onDiscover}>{L.discover}</button>
          </div>
        </div>
      ))}
      {tab === "saved" && (saved.length ? (
        <div className="grid">
          {saved.slice(0, visible).map((s) => (
            <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
          ))}
        </div>
      ) : <div className="empty-state">{L.emptySaved}</div>)}
      {tab === "completed" && (finished.length ? (
        <><div className="grid">{finished.slice(0, visible).map((x) => continueCard(x, true))}</div><ShowMore total={finished.length} visible={visible} onMore={() => setVisible((v) => v + 18)} /></>
      ) : <div className="empty-state">{L.emptyFinished}</div>)}

      <div className="row-head"><h3>{L.recommended}</h3></div>
      <div className="grid">
        {recommended.map((s) => (
          <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
        ))}
        {recommended.length === 0 &&
          (props.recommendedSeries.length === 0 && props.contentPref !== "all"
            ? <LanguageEmpty pref={props.contentPref} L={L} onShowAll={props.onShowAll} />
            : <div className="empty-state">{L.emptyList}</div>)}
      </div>
    </div>
  );
}

/* ================= Profile ================= */
function Profile(props: {
  lang: Lang; contentPref: ContentPref; setContent: (p: ContentPref) => void;
  L: ReturnType<typeof strings>; user: UserState; vip: boolean;
  showToast: (m: string) => void;
  onLogin: () => void;
  onNotifications: () => void;
  onBuyCoins: () => void;
  onUser: (u: UserState, vip: boolean) => void;
}) {
  const { L, user } = props;
  const [autoBusy, setAutoBusy] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  // ?langlist=1 opens the language list (screenshots/testing).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("langlist") === "1") {
      setLangOpen(true);
    }
  }, []);

  async function toggleAutoUnlock() {
    const next = !user.autoUnlock;
    props.onUser({ ...user, autoUnlock: next }, props.vip); // optimistic
    setAutoBusy(true);
    try {
      const res = await fetch("/api/me", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "setAutoUnlock", value: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error("save failed");
      if (data.user) props.onUser(data.user, !!data.vip);
    } catch {
      props.onUser(user, props.vip); // roll back
      props.showToast(L.loadError);
    } finally {
      setAutoBusy(false);
    }
  }

  return (
    <div className="page page-v9 page-v10">
      <div className="profile-head profile-head-v10">
        <div className="avatar">{(user.loggedIn ? user.name : "P").slice(0, 1).toUpperCase()}</div>
        <div className="profile-head-text">
          <h3>{user.loggedIn ? user.name : L.hiThere}</h3>
          <p>{user.loggedIn
            ? `${user.email ?? ""}${props.vip && user.vipUntil ? ` · ${L.vipUntil} ${user.vipUntil.slice(0, 10)}` : ""}`
            : L.loginNote}</p>
        </div>
        {user.loggedIn ? (
          <button className="profile-login-btn ghost" onClick={async () => {
            try {
              const res = await fetch("/api/auth/logout", { method: "POST" });
              const data = await res.json();
              if (data.user) props.onUser(data.user, !!data.vip);
            } catch { props.showToast(L.loadError); }
          }}>{L.logout}</button>
        ) : (
          <button className="profile-login-btn" onClick={props.onLogin}>{L.login}</button>
        )}
      </div>

      <div className="wallet-card">
        <div className="wallet-main">
          <span style={{ color: "var(--gold)", display: "grid" }}>{Icon.wallet}</span>
          <div>
            <div className="wallet-amt">{user.coins} coins</div>
            <div className="wallet-lbl">{L.wallet}{props.vip ? ` · VIP ✓` : ` · ${L.vipOff}`}</div>
          </div>
        </div>
        <button className="wallet-buy" onClick={props.onBuyCoins}>{L.buyCoins}</button>
      </div>

      <div className="menu-list">
        <div className="menu-item">
          <span className="menu-text"><b>{L.autoUnlock}</b><small>{L.autoUnlockSub}</small></span>
          <button type="button" role="switch" aria-checked={!!user.autoUnlock}
            aria-label={L.autoUnlock} disabled={autoBusy}
            className={`switch ${user.autoUnlock ? "on" : ""}`} onClick={toggleAutoUnlock}>
            <i />
          </button>
        </div>
        <button type="button" className="menu-item" aria-expanded={langOpen}
          onClick={() => setLangOpen(!langOpen)}>
          <span className="menu-text"><b>{L.contentLanguage}</b>
            <small>{L.contentLanguageSub}</small></span>
          <span className="menu-value">{contentPrefLabel(props.contentPref)}</span>
          <span className="menu-arrow">{langOpen ? "⌄" : "›"}</span>
        </button>
        {langOpen && (
          <div className="lang-list" role="radiogroup" aria-label={L.contentLanguage}>
            {CONTENT_OPTIONS.map((opt) => {
              const selected = props.contentPref === opt.code;
              return (
                <button key={opt.code} type="button" role="radio"
                  aria-checked={selected}
                  className={`lang-row${selected ? " selected" : ""}`}
                  onClick={() => props.setContent(opt.code)}>
                  <span>{opt.label}</span>
                  {selected && <span className="lang-check">{Icon.check}</span>}
                </button>
              );
            })}
          </div>
        )}
        <button type="button" className="menu-item" aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}>
          <span className="menu-text"><b>{L.moreOptions}</b></span>
          <span className="menu-arrow">{moreOpen ? "⌄" : "›"}</span>
        </button>
        {moreOpen && (
          <>
            <button type="button" className="menu-item menu-sub" onClick={props.onNotifications}>
              {L.notifications}<span className="menu-arrow">›</span>
            </button>
            <a className="menu-item menu-sub" href="/privacy">
              {L.privacy}<span className="menu-arrow">›</span>
            </a>
          </>
        )}
      </div>

      <div className="row-head"><h3>{L.social}</h3></div>
      <div className="menu-list">
        <button type="button" className="menu-item"
          onClick={() => props.showToast(L.comingSoon)}>
          <span className="menu-text"><b>{L.community}</b><small>{L.taskCommunitySub}</small></span>
          <span className="menu-arrow">›</span>
        </button>
        <button type="button" className="menu-item"
          onClick={() => props.showToast(L.comingSoon)}>
          <span className="menu-text"><b>{L.followUs}</b><small>{L.taskFollowSub}</small></span>
          <span className="menu-arrow">›</span>
        </button>
        <button type="button" className="menu-item" onClick={() => {
          const url = window.location.origin;
          if (navigator.share) navigator.share({ title: "PremKotha", url }).catch(() => {});
          else { navigator.clipboard?.writeText(url).catch(() => {}); props.showToast(L.linkCopied); }
        }}>
          <span className="menu-text"><b>{L.taskShare}</b><small>{L.taskShareSub}</small></span>
          <span className="menu-arrow">›</span>
        </button>
      </div>

      <div className="version-banner">
        <LogoMark size={25} />
        <div>
          <b>Prem<span className="kotha">Kotha</span></b>
          <small>{L.version} 46.0.0 · {L.madeBy}</small>
        </div>
      </div>
    </div>
  );
}

/* ================= Auth sheet (email/password + Google) ================= */
function AuthSheet(props: {
  lang: Lang; L: ReturnType<typeof strings>; googleEnabled: boolean;
  onClose: () => void;
  onDone: (u: UserState, vip: boolean) => void;
  showToast: (m: string) => void;
}) {
  const { L } = props;
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      props.showToast(L.authError); return;
    }
    if (password.length < 6) { props.showToast(L.weakPass); return; }
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        props.showToast(
          data.error === "email_taken" ? L.emailTaken :
          data.error === "weak_password" ? L.weakPass :
          data.error === "wrong_credentials" ? L.wrongCred : L.authError);
        return;
      }
      props.onDone(data.user, !!data.vip);
    } catch {
      props.showToast(L.authError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sheet-wrap" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={L.login}>
        <div className="grab" />
        <button className="sheet-close" onClick={props.onClose} aria-label={L.close}>×</button>
        <h3 style={{ fontSize: 20, marginBottom: 4 }}>
          {mode === "login" ? L.login : L.register}
        </h3>
        <p style={{ color: "var(--muted)", fontSize: 13.5, lineHeight: 1.6 }}>{L.loginNote}</p>

        <div className="pay-form">
          {mode === "register" && (
            <input className="field" placeholder={L.yourName} aria-label={L.yourName} value={name}
              onChange={(e) => setName(e.target.value)} autoComplete="name" />
          )}
          <input className="field" type="email" placeholder={L.email} aria-label={L.email} value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />
          <input className="field" type="password" placeholder={L.password} aria-label={L.password} value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
          <button className="primary-btn" disabled={busy || !email || !password} onClick={submit}>
            {mode === "login" ? L.login : L.register}
          </button>
          <a className="google-btn" href="/api/auth/google"
            onClick={(e) => { if (!props.googleEnabled) { e.preventDefault(); props.showToast(L.googleSoon); } }}>
            <span className="g-mark">G</span> {L.googleLogin}
          </a>
          <button className="ghost-btn" style={{ marginTop: 0 }}
            onClick={() => setMode(mode === "login" ? "register" : "login")}>
            {mode === "login" ? L.noAccount : L.haveAccount}
          </button>
        </div>
      </div>
    </div>
  );
}
