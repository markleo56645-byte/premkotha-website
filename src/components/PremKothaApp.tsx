"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, Logo, LogoMark } from "./icons";
import dynamic from "next/dynamic";
// Code-split heavy pieces: player + rewarded-ad load on demand.
const VideoPlayer = dynamic(() => import("./VideoPlayer"), { ssr: false });
import { strings, num, fmtViews } from "@/lib/i18n";
import { AD_UNLOCK_SECONDS, defaultSettings } from "@/lib/types";
import type { Lang, Series, Settings } from "@/lib/types";
const RewardedAd = dynamic(() => import("./RewardedAd"), { ssr: false });

/** Viewer state as sent by the API (account or guest). */
export interface ViewerState {
  name: string; coins: number; vipUntil: string | null;
  unlocked: string[]; savedSeries: string[]; likedSeries: string[];
  progress: Record<string, number>; checkinDay: number; lastCheckin: string | null;
  adCoinDay?: string | null; adCoinCount?: number;
  autoUnlock?: boolean; notifCoinClaimed?: boolean;
  loggedIn: boolean; email: string | null;
}
type UserState = ViewerState;

// v9 arrangement (ShortFree-style layout, PremKotha identity):
// Discover | For You (feed) | Rewards | My Shows | Profile.
// Opens on Discover like ShortFree; the feed is one tap away.
type Tab = "discover" | "foryou" | "rewards" | "myshows" | "profile";
type DiscoverSub = "popular" | "rank" | "new";
type RankPeriod = "daily" | "weekly" | "monthly";
type ApiSeries = Series & {
  viewCount: number; viewsToday: number; viewsWeek: number; viewsMonth: number;
  episodes: (Series["episodes"][number] & { locked: boolean })[];
};
const periodViews = (s: ApiSeries, p: RankPeriod) =>
  p === "daily" ? s.viewsToday : p === "weekly" ? s.viewsWeek : s.viewsMonth;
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

const title = (s: Series, lang: Lang) => (lang === "bn" ? s.titleBn : s.titleHi);
const hook = (s: Series, lang: Lang) => (lang === "bn" ? s.hookBn : s.hookHi);
const genre = (s: Series, lang: Lang) => (lang === "bn" ? s.genreBn : s.genreHi);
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
  const L = strings(lang);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog");
      if (!res.ok) throw new Error("catalog failed");
      const data = await res.json();
      setAllSeries(data.series ?? []);
      setUser(data.user ?? null);
      setVip(!!data.vip);
      if (data.settings) setSettings(data.settings);
      setGoogleEnabled(!!data.googleEnabled);
      setLoadError(false);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // Splash leaves the DOM after its animation (never blocks taps/a11y).
  useEffect(() => {
    const t = window.setTimeout(() => setShowSplash(false), 2200);
    return () => window.clearTimeout(t);
  }, []);
  // Remember language choice across visits.
  useEffect(() => {
    const saved = localStorage.getItem("pk-lang");
    if (saved === "hi" || saved === "bn") setLang(saved);
  }, []);
  const changeLang = useCallback((l: Lang) => {
    setLang(l);
    localStorage.setItem("pk-lang", l);
  }, []);

  // Deep link for screenshots/testing: /?tab=discover, /?play=seriesId:ep
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab");
    if (t === "home") setTab("foryou"); // legacy deep link
    else if (t && ["discover", "foryou", "rewards", "myshows", "profile"].includes(t)) setTab(t as Tab);
    const sub = q.get("sub");
    if (sub && ["popular", "rank", "new"].includes(sub)) setDiscoverSub(sub as DiscoverSub);
    const period = q.get("period");
    if (period && ["daily", "weekly", "monthly"].includes(period)) setRankPeriod(period as RankPeriod);
    if (q.get("search") === "1") setSearchOpen(true);
    if (q.get("notif") === "1") setNotifOpen(true);
    if (q.get("lang") === "hi") changeLang("hi");
    if (q.get("nosplash")) setShowSplash(false);
    if (q.get("auth") === "ok") showToast(strings("bn").welcomeBack);
    if (q.get("auth") === "google-not-configured") showToast(strings("bn").googleSoon);
    if (q.get("auth") === "google-failed") showToast(strings("bn").googleFailed);
    if (q.get("auth")) window.history.replaceState(null, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const play = q.get("play");
    const sheetId = q.get("sheet");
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
    () => allSeries.filter((s) => s.lang === lang),
    [allSeries, lang]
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
      showToast(data.error === "not_enough_coins" ? L.notEnoughCoins : "Error");
      if (data.error === "not_enough_coins") { setUnlockTarget(null); setTab("rewards"); }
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
    if (user) {
      const list = user[key].includes(seriesId)
        ? user[key].filter((x) => x !== seriesId) : [...user[key], seriesId];
      setUser({ ...user, [key]: list });
    }
    try {
      const res = await fetch("/api/me", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, seriesId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error("toggle failed");
      if (data.user) setUser(data.user);
    } catch { setUser(prev); showToast(L.loadError); }
  }

  return (
    <div className="stage">
      <aside className="side">
        <Logo size={44} />
        <h1>Prem<span className="kotha">Kotha</span><br />প্রেমকথা</h1>
        <p>{L.tagline}। বাংলা ও হিন্দি ছোট ড্রামা — প্রতি পর্ব ১–২ মিনিট, প্রথম পর্বগুলো ফ্রি।</p>
        <div className="feat"><span className="dot" /> প্রথম পর্ব ফ্রি, পরে বিজ্ঞাপন / coin / VIP</div>
        <div className="feat"><span className="dot" /> বাংলা + हिन्दी — দুই ভাষাতেই ড্রামা</div>
        <div className="feat"><span className="dot" /> {L.madeBy}</div>
      </aside>

      <div className="phone">
        {showSplash && <div className="splash" aria-hidden>
          <LogoMark size={84} />
          <div className="name">Prem<span className="kotha">Kotha</span></div>
          <div className="tag">প্রতিদিন নতুন প্রেমের গল্প<br />প্রতি পর্বে নতুন মোড়</div>
          <div className="tag2">हर दिन नई प्रेम कहानी, हर एपिसोड में नया मोड़</div>
          <div className="by">{L.madeBy}</div>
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
            onRewards={() => setTab("rewards")}
            onSearch={() => setSearchOpen(true)}
            onNotifications={() => setNotifOpen(true)}
            notifDot={!!user && user.lastCheckin !== todayDhakaClient()}
            isLocked={isLocked}
            onWatch={(s) => openEpisode(s, user?.progress[s.id] ?? 1)}
            onOpenSheet={setSheetSeries}
            onToggleSave={(id) => toggle("toggleSave", id)}
            onToggleLike={(id) => toggle("toggleLike", id)}
            showToast={showToast}
          />
        ) : (
          <>
            <TopBar L={L} coins={user?.coins ?? 0}
              notifDot={!!user && user.lastCheckin !== todayDhakaClient()}
              onSearch={() => setSearchOpen(true)}
              onNotifications={() => setNotifOpen(true)}
              onCoins={() => setTab("rewards")} />
            <div className="screen">
              {tab === "discover" && (
                <Discover series={catalogue} lang={lang} setLang={changeLang} L={L}
                  sub={discoverSub} setSub={setDiscoverSub}
                  period={rankPeriod} setPeriod={setRankPeriod}
                  progress={user?.progress ?? {}}
                  onOpenSheet={setSheetSeries}
                  onWatch={(s, ep) => openEpisode(s, ep)} />
              )}
              {tab === "rewards" && !user && <div className="page"><div className="empty-state">{L.loadError}</div></div>}
              {tab === "rewards" && user && (
                <Rewards lang={lang} L={L} user={user} vip={vip} settings={settings}
                  initialPack={payPack}
                  onUser={setUser} showToast={showToast} />
              )}
              {tab === "myshows" && !user && <div className="page"><div className="empty-state">{L.loadError}</div></div>}
              {tab === "myshows" && user && (
                <MyShows series={allSeries} lang={lang} L={L} user={user}
                  onOpenSheet={setSheetSeries}
                  onWatch={(s, ep) => openEpisode(s, ep)}
                  onDiscover={() => setTab("discover")} />
              )}
              {tab === "profile" && !user && <div className="page"><div className="empty-state">{L.loadError}</div></div>}
              {tab === "profile" && user && (
                <Profile lang={lang} setLang={changeLang} L={L}
                  user={user} vip={vip} showToast={showToast}
                  onLogin={() => setAuthOpen(true)}
                  onBuyCoins={() => setTab("rewards")}
                  onUser={(u, v) => { setUser(u); setVip(v); }} />
              )}
            </div>
          </>
        )}

        <nav className="tabs tabs-5" aria-label="PremKotha">
          <button aria-current={tab === "discover" ? "page" : undefined} className={tab === "discover" ? "active" : ""} onClick={() => setTab("discover")}>{Icon.compass}{L.discover}</button>
          <button aria-current={tab === "foryou" ? "page" : undefined} className={tab === "foryou" ? "active" : ""} onClick={() => setTab("foryou")}>{Icon.playCircle}{L.forYou}</button>
          <button aria-current={tab === "rewards" ? "page" : undefined} className={tab === "rewards" ? "active" : ""} onClick={() => setTab("rewards")}>{Icon.gift}{L.rewards}</button>
          <button aria-current={tab === "myshows" ? "page" : undefined} className={tab === "myshows" ? "active" : ""} onClick={() => setTab("myshows")}>{Icon.shows}{L.myShows}</button>
          <button aria-current={tab === "profile" ? "page" : undefined} className={tab === "profile" ? "active" : ""} onClick={() => setTab("profile")}>{Icon.user}{L.profile}</button>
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
            onClose={() => setPlaying(null)}
            onEpisode={(ep) => openEpisode(playing.series, ep)}
            onOpenSheet={() => setSheetSeries(playing.series)} />
        )}

        {unlockTarget && (
          <UnlockSheet series={unlockTarget.series} episode={unlockTarget.episode}
            lang={lang} L={L} coins={user?.coins ?? 0} vipPrice={settings.vipPriceBdt}
            onClose={() => setUnlockTarget(null)}
            onUnlock={doUnlock}
            onVip={() => { setUnlockTarget(null); setPlaying(null); setPayPack("vip-monthly"); setTab("rewards"); }} />
        )}

        {authOpen && (
          <AuthSheet lang={lang} L={L} googleEnabled={googleEnabled}
            onClose={() => setAuthOpen(false)}
            onDone={(u, v) => { setUser(u); setVip(v); setAuthOpen(false); showToast(L.welcomeBack); load(); }}
            showToast={showToast} />
        )}

        {(tab === "discover" || tab === "foryou") && !playing && !sheetSeries && !unlockTarget && !authOpen && !searchOpen && !notifOpen &&
          <InstallBanner lang={lang} showToast={showToast} />}
        {searchOpen && (
          <SearchOverlay series={allSeries} lang={lang} L={L}
            onClose={() => setSearchOpen(false)}
            onOpenSheet={(s) => { setSearchOpen(false); setSheetSeries(s); }} />
        )}
        {notifOpen && (
          <NotificationsPanel series={catalogue} lang={lang} L={L} user={user}
            onClose={() => setNotifOpen(false)}
            onOpenSheet={(s) => { setNotifOpen(false); setSheetSeries(s); }}
            onRewards={() => { setNotifOpen(false); setTab("rewards"); }} />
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
      <span className="topbar-brand"><LogoMark size={30} /><span>Prem<span className="kotha">Kotha</span></span></span>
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

/* ================= Search overlay ================= */
function SearchOverlay(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  onClose: () => void; onOpenSheet: (s: ApiSeries) => void;
}) {
  const { series, lang, L } = props;
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const q = query.trim().toLowerCase();
  const results = q
    ? series.filter((s) =>
        [s.titleBn, s.titleHi, s.genreBn, s.genreHi, s.hookBn, s.hookHi]
          .some((x) => x.toLowerCase().includes(q)))
    : [];
  const popular = byViews(series.filter((s) => s.lang === lang)).slice(0, 6);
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
        {!q && (
          <>
            <div className="row-head"><h3>{Icon.flame} {L.popularSearches}</h3></div>
            <div className="chips chips-wrap">
              {popular.map((s) => (
                <button key={s.id} className="chip" onClick={() => props.onOpenSheet(s)}>{title(s, lang)}</button>
              ))}
            </div>
            <div className="empty-state">{L.searchHint}</div>
          </>
        )}
        {q && results.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
        {q && results.length > 0 && (
          <div className="grid">
            {results.map((s) => (
              <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= Notifications panel =================
 * Derived from the real catalogue + viewer state only: newest series,
 * and today's unclaimed check-in. No invented announcements. */
function NotificationsPanel(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  user: UserState | null;
  onClose: () => void; onOpenSheet: (s: ApiSeries) => void; onRewards: () => void;
}) {
  const { series, lang, L, user } = props;
  const newest = byNewest(series).slice(0, 4);
  const checkinPending = !!user && user.lastCheckin !== todayDhakaClient();
  return (
    <div className="overlay-page" role="dialog" aria-modal="true" aria-label={L.notifications}>
      <div className="overlay-head">
        <button className="icon-btn" onClick={props.onClose} aria-label={L.back}>{Icon.back}</button>
        <h2 className="overlay-title">{L.notifications}</h2>
      </div>
      <div className="overlay-body">
        {checkinPending && (
          <button className="notif-item" onClick={props.onRewards}>
            <span className="notif-ic gold">{Icon.gift}</span>
            <span className="notif-text"><b>{L.notifCheckin}</b><small>{L.notifCheckinSub}</small></span>
            <span className="notif-arrow">›</span>
          </button>
        )}
        {newest.map((s) => (
          <button key={s.id} className="notif-item" onClick={() => props.onOpenSheet(s)}>
            <span className="notif-thumb" style={{ background: s.posterGradient }}>
              {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt="" width={720} height={960} loading="lazy" decoding="async" />}
            </span>
            <span className="notif-text">
              <b>{L.notifNewSeries}: {title(s, lang)}</b>
              <small>{num(s.episodes.length, lang)} {L.episode} · {genre(s, lang)} · {Icon.eye(12)} {fmtViews(s.viewCount, lang)}</small>
            </span>
            <span className="notif-arrow">›</span>
          </button>
        ))}
        {!checkinPending && newest.length === 0 && (
          <div className="empty-state">{L.notifEmpty}</div>
        )}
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
    const onPrompt = (e: Event) => { e.preventDefault(); setPromptEvent(e); setShow(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    // Show hint even without the event (e.g. iOS / menu install), after a short delay.
    const t = window.setTimeout(() => setShow(true), force ? 300 : 4000);
    const onInstalled = () => setShow(false);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); window.clearTimeout(t); };
  }, []);
  if (!show) return null;
  const bn = lang === "bn";
  async function install() {
    if (promptEvent) {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => null);
      if (choice?.outcome === "accepted") setShow(false);
      setPromptEvent(null);
    } else {
      showToast(bn ? "ব্রাউজারের মেনু থেকে “Add to Home screen / Install app” চাপুন" : "ब्राउज़र मेनू से “Add to Home screen / Install app” दबाएँ");
    }
  }
  function dismiss() { localStorage.setItem("pk-install-dismissed", "1"); setShow(false); }
  return (
    <div className="install-banner" role="dialog" aria-label="Install PremKotha">
      <LogoMark size={36} />
      <div className="ib-text">
        <div className="ib-title">{bn ? "হোম স্ক্রিনে যোগ করুন" : "होम स्क्रीन पर जोड़ें"}</div>
        <div className="ib-sub">{bn ? "app-এর মতো পুরো পর্দায় চলবে" : "app की तरह पूरी स्क्रीन पर चलेगा"}</div>
      </div>
      <button className="ib-btn" onClick={install}>{bn ? "যোগ করুন" : "जोड़ें"}</button>
      <button className="ib-close" onClick={dismiss} aria-label={bn ? "বন্ধ করুন" : "बंद करें"}>×</button>
    </div>
  );
}

/* ================= Home feed ================= */
function HomeFeed(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>;
  user: UserState | null;
  feedMode: "following" | "foryou"; setFeedMode: (m: "following" | "foryou") => void;
  onRewards: () => void; onWatch: (s: ApiSeries) => void;
  onSearch: () => void; onNotifications: () => void; notifDot: boolean;
  onOpenSheet: (s: ApiSeries) => void;
  onToggleSave: (id: string) => void; onToggleLike: (id: string) => void;
  showToast: (m: string) => void;
  isLocked: (s: ApiSeries, ep: number) => boolean;
}) {
  const { series, lang, L, user } = props;
  const feedRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  // Only the visible slide loads/plays video (saves data + battery,
  // like real drama apps); the rest show their poster.
  useEffect(() => {
    const root = feedRef.current;
    if (!root) return;
    const slides = root.querySelectorAll(".slide");
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.idx || 0));
      }),
      { root, threshold: 0.6 }
    );
    slides.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [series]);
  useEffect(() => { setActive(0); feedRef.current?.scrollTo({ top: 0 }); }, [props.feedMode, lang]);

  return (
    <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>
      <div className="feed-top feed-top-v9">
        <span className="feed-logo" aria-label="PremKotha"><LogoMark size={30} /></span>
        <div className="feed-tabs">
          <button className={props.feedMode === "following" ? "active" : ""}
            onClick={() => props.setFeedMode("following")}>{L.following}</button>
          <button className={props.feedMode === "foryou" ? "active" : ""}
            onClick={() => props.setFeedMode("foryou")}>{L.forYou}</button>
        </div>
        <span className="feed-actions">
          <button className="gift-btn" onClick={props.onSearch} aria-label={L.search}>{Icon.search}</button>
          <button className="gift-btn" onClick={props.onNotifications} aria-label={L.notifications}>
            {Icon.bell}{props.notifDot && <i className="notif-dot" />}
          </button>
          <button className="coin-pill coin-pill-feed" onClick={props.onRewards}
            aria-label={`${L.myCoins}: ${user?.coins ?? 0}`}>
            <span style={{ color: "var(--gold)", display: "grid" }}>{Icon.coin(16)}</span>
            {user?.coins ?? 0}
          </button>
        </span>
      </div>

      <div className="feed" ref={feedRef}>
        {series.map((s, idx) => {
          const ep = user?.progress[s.id] ?? 1;
          const epData = s.episodes[ep - 1] ?? s.episodes[0];
          const liked = user?.likedSeries.includes(s.id);
          const saved = user?.savedSeries.includes(s.id);
          return (
            <section className="slide" key={s.id} data-idx={idx}>
              <div className="poster-fill" style={{ background: s.posterGradient }}>
                {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt={title(s, lang)} width={720} height={960} decoding="async" />}
              </div>
              {idx === active && epData?.videoUrl && (
                <VideoPlayer src={epData.videoUrl} muted loop autoPlay />
              )}
              <div className="shade" />
              <div className="big-title">{title(s, lang)}</div>

              <div className="rail">
                <button className={liked ? "on" : ""} aria-pressed={!!liked} aria-label={L.like}
                  onClick={() => props.onToggleLike(s.id)}>
                  <span className="ic">{Icon.heart(!!liked)}</span>{L.like}
                </button>
                <button onClick={() => props.onOpenSheet(s)} aria-label={L.episodes}>
                  <span className="ic">{Icon.list}</span>{num(s.episodes.length, lang)}
                </button>
                <button className={saved ? "on" : ""} aria-pressed={!!saved} aria-label={L.save}
                  onClick={() => props.onToggleSave(s.id)}>
                  <span className="ic">{Icon.bookmark(!!saved)}</span>{saved ? L.saved : L.save}
                </button>
                <button onClick={() => {
                  const url = `${window.location.origin}/series/${s.id}`;
                  if (navigator.share) navigator.share({ title: title(s, lang), url }).catch(() => {});
                  else { navigator.clipboard?.writeText(url).catch(() => {}); props.showToast(L.linkCopied); }
                }}>
                  <span className="ic">{Icon.share}</span>{L.share}
                </button>
              </div>

              <div className="slide-info">
                <div className="badges">
                  {props.isLocked(s, ep)
                    ? <span className="badge vip">{num(s.coinCost, lang)} coin</span>
                    : <span className="badge free">{L.free}</span>}
                  <span className="badge new">{L.newEpisode}</span>
                </div>
                <h2>{title(s, lang)}</h2>
                <div className="ep">{L.episode} {num(ep, lang)} / {num(s.episodes.length, lang)} · {genre(s, lang)}</div>
                <div className="hook">{hook(s, lang)}</div>
                <button className="watch-btn" onClick={() => props.onWatch(s)}>
                  {Icon.play(18)} {L.watchNow}
                </button>
              </div>
            </section>
          );
        })}
        {series.length === 0 && (
          <div className="empty-state">
            {props.feedMode === "following" ? L.emptyFollowing : L.emptyList}
            {props.feedMode === "following" && (
              <div style={{ marginTop: 14 }}>
                <button className="primary-btn" onClick={() => props.setFeedMode("foryou")}>{L.forYou}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================= Discover ================= */
function PosterCard({ s, lang, L, rank, onClick }: {
  s: ApiSeries; lang: Lang; L: ReturnType<typeof strings>;
  rank?: number; onClick: () => void;
}) {
  return (
    <button type="button" className="poster-card" onClick={onClick} aria-label={title(s, lang)}>
      <div className="poster" style={{ background: s.posterGradient }}>
        {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt={title(s, lang)} width={720} height={960} loading="lazy" decoding="async" />}
        <div className="poster-shade" />
        {s.freeEpisodes > 0 && <span className="badge free">{L.free}</span>}
        {rank !== undefined && <span className="rank">{num(rank, lang)}</span>}
        <span className="poster-views">{Icon.eye(12)} {fmtViews(s.viewCount, lang)}</span>
        <div className="p-title">{title(s, lang)}</div>
      </div>
      <div className="meta">{title(s, lang)}</div>
      <div className="sub">{num(s.episodes.length, lang)} {L.episode} · {genre(s, lang)}</div>
    </button>
  );
}

function Discover(props: {
  series: ApiSeries[]; lang: Lang; setLang: (l: Lang) => void;
  L: ReturnType<typeof strings>;
  sub: DiscoverSub; setSub: (s: DiscoverSub) => void;
  period: RankPeriod; setPeriod: (p: RankPeriod) => void;
  progress: Record<string, number>;
  onOpenSheet: (s: ApiSeries) => void; onWatch: (s: ApiSeries, ep: number) => void;
}) {
  const { series, lang, L, sub, period } = props;
  const [chip, setChip] = useState<string>("all");
  const genres = useMemo(
    () => Array.from(new Set(series.map((s) => genre(s, lang)))),
    [series, lang]
  );
  const popular = useMemo(() => byViews(series), [series]);
  const newest = useMemo(() => byNewest(series), [series]);
  const ranked = useMemo(() => byViews(series, period), [series, period]);
  const featured = popular[0];
  const chipFiltered = chip === "all" ? null : series.filter((s) => genre(s, lang) === chip);

  return (
    <div className="page page-v9">
      <div className="discover-head">
        <div className="subtabs" role="tablist" aria-label={L.discover}>
          <button role="tab" aria-selected={sub === "popular"}
            className={sub === "popular" ? "active" : ""} onClick={() => props.setSub("popular")}>{L.popular}</button>
          <button role="tab" aria-selected={sub === "rank"}
            className={sub === "rank" ? "active" : ""} onClick={() => props.setSub("rank")}>{L.topRank}</button>
          <button role="tab" aria-selected={sub === "new"}
            className={sub === "new" ? "active" : ""} onClick={() => props.setSub("new")}>{L.newTab}</button>
        </div>
        <div className="lang-toggle lang-toggle-sm">
          <button className={lang === "bn" ? "active" : ""} onClick={() => props.setLang("bn")}>বাংলা</button>
          <button className={lang === "hi" ? "active" : ""} onClick={() => props.setLang("hi")}>हिन्दी</button>
        </div>
      </div>

      {sub === "rank" ? (
        <>
          <div className="period-toggle" role="tablist" aria-label={L.topRank}>
            {(["daily", "weekly", "monthly"] as RankPeriod[]).map((p) => (
              <button key={p} role="tab" aria-selected={period === p}
                className={period === p ? "active" : ""} onClick={() => props.setPeriod(p)}>
                {p === "daily" ? L.daily : p === "weekly" ? L.weekly : L.monthly}
              </button>
            ))}
          </div>
          <div className="rank-list">
            {ranked.map((s, i) => (
              <button key={s.id} type="button" className="rank-item" onClick={() => props.onOpenSheet(s)}>
                <span className={`rank-num ${i < 3 ? "top" : ""}`}>{num(i + 1, lang)}</span>
                <span className="rank-thumb" style={{ background: s.posterGradient }}>
                  {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt={title(s, lang)} width={720} height={960} loading="lazy" decoding="async" />}
                </span>
                <span className="rank-text">
                  <b>{title(s, lang)}</b>
                  <small>{genre(s, lang)} · {num(s.episodes.length, lang)} {L.episode}</small>
                </span>
                <span className="rank-views">{Icon.eye(13)} {fmtViews(periodViews(s, period), lang)}</span>
              </button>
            ))}
            {ranked.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
          </div>
        </>
      ) : sub === "new" ? (
        <>
          <div className="row-head"><h3>{L.newReleases}</h3></div>
          <div className="grid">
            {newest.map((s) => (
              <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
            ))}
            {newest.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
          </div>
        </>
      ) : (
        <>
          {featured && (
            <div className="banner banner-v9" style={{ background: featured.posterGradient }}
              onClick={() => props.onOpenSheet(featured)}>
              {featured.posterUrl && <img className="banner-img" src={featured.posterUrl} alt={title(featured, lang)} width={720} height={960} decoding="async" fetchPriority="high" />}
              <div className="banner-shade" />
              <span className="badge vip" style={{ alignSelf: "flex-start" }}>{L.vipPremiere}</span>
              <div className="b-title">{title(featured, lang)}</div>
              <div className="b-sub">{hook(featured, lang)}</div>
              <div className="b-meta">{Icon.eye(13)} {fmtViews(featured.viewCount, lang)} {L.views}</div>
              <button type="button" className="banner-play" aria-label={L.watchNow}
                onClick={(e) => { e.stopPropagation(); props.onWatch(featured, props.progress[featured.id] ?? 1); }}>
                {Icon.play(20)}
              </button>
            </div>
          )}

          <div className="chips">
            <button className={`chip ${chip === "all" ? "active" : ""}`} onClick={() => setChip("all")}>{L.all}</button>
            {genres.map((g) => (
              <button key={g} className={`chip ${chip === g ? "active" : ""}`} onClick={() => setChip(g)}>{g}</button>
            ))}
          </div>

          {chipFiltered ? (
            <div className="grid" style={{ marginTop: 14 }}>
              {chipFiltered.map((s) => (
                <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
              ))}
              {chipFiltered.length === 0 && <div className="empty-state">{L.emptySearch}</div>}
            </div>
          ) : (
            <>
              <div className="row-head"><h3>{Icon.flame} {L.popularNow}</h3>
                <button type="button" className="see-all" onClick={() => props.setSub("rank")}>{L.seeAll}</button></div>
              <div className="poster-row">
                {popular.map((s) => (
                  <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
                ))}
              </div>
              <div className="row-head"><h3>{L.newReleases}</h3>
                <button type="button" className="see-all" onClick={() => props.setSub("new")}>{L.seeAll}</button></div>
              <div className="poster-row">
                {newest.map((s) => (
                  <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
                ))}
              </div>
              <div className="row-head"><h3><span className="gold-ic">{Icon.trophy}</span> {L.topRanked}</h3>
                <button type="button" className="see-all" onClick={() => props.setSub("rank")}>{L.seeAll}</button></div>
              <div className="poster-row">
                {ranked.map((s, i) => (
                  <PosterCard key={s.id} s={s} lang={lang} L={L} rank={i + 1}
                    onClick={() => props.onOpenSheet(s)} />
                ))}
              </div>
            </>
          )}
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
            {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt={title(s, lang)} width={720} height={960} decoding="async" />}
            <div className="poster-shade" />
            <div className="p-title">{title(s, lang)}</div>
          </div>
          <div>
            <h3>{title(s, lang)}</h3>
            <div className="sub" style={{ color: "var(--muted2)", fontSize: 13, marginTop: 4 }}>
              {num(s.episodes.length, lang)} {L.episode} · {genre(s, lang)} · {fmtViews(s.viewCount, lang)} {L.views}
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
            onComplete={() => props.onUnlock("ad")}
            onDismiss={() => setAdPlaying(false)} />
        ) : (
          <>
            <button className="unlock-opt" onClick={() => setAdPlaying(true)}>
              <span className="ic" style={{ background: "rgba(37,99,235,.2)", color: "#7db3ff" }}>{Icon.play(20)}</span>
              <span>{L.unlockAd}<small>{num(AD_UNLOCK_SECONDS, lang)}s</small></span>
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
  onClose: () => void; onEpisode: (ep: number) => void; onOpenSheet: () => void;
}) {
  const { series: s, episode, lang, L } = props;
  const ep = s.episodes[episode - 1];
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playingNow, setPlayingNow] = useState(false);
  const [progress, setProgress] = useState(0);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [muted, setMuted] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // Locked episodes never receive a video URL from the API; fetch via unlock API.
  const [src, setSrc] = useState(ep?.videoUrl ?? "");
  useEffect(() => {
    setSrc(ep?.videoUrl ?? "");
    setProgress(0); setCur(0); setDur(0); setVideoError(false);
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

  return (
    <div className="player">
      <div className="poster-fill" style={{ position: "absolute", inset: 0, background: s.posterGradient }}>
        {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt={title(s, lang)} width={720} height={960} decoding="async" />}
      </div>
      {src && !videoError && (
        <VideoPlayer key={`${src}-${retryKey}`} src={src} autoPlay muted={muted} videoRef={videoRef}
          onPlay={() => setPlayingNow(true)}
          onPause={() => setPlayingNow(false)}
          onError={() => setVideoError(true)}
          onTimeUpdate={(c, d) => { setCur(c); setDur(d); if (d) setProgress(c / d); }}
          onEnded={() => {
            const v = videoRef.current;
            // Only auto-advance after a real play-through (not on load error).
            if (v && Number.isFinite(v.duration) && v.currentTime > 1 &&
                episode < s.episodes.length) props.onEpisode(episode + 1);
          }} />
      )}
      <div className="shade" />
      <div className="player-top">
        <button className="icon-btn" onClick={props.onClose} aria-label={L.back}>{Icon.back}</button>
        <div>
          <div className="t">{title(s, lang)}</div>
          <div className="e">{L.episode} {num(episode, lang)} / {num(s.episodes.length, lang)}</div>
        </div>
        <button className="icon-btn" style={{ marginLeft: "auto" }}
          aria-label={muted ? L.soundOn : L.soundOff}
          onClick={() => setMuted(!muted)}>{Icon.volume(muted)}</button>
      </div>

      <div className="player-mid" onClick={togglePlay}>
        {videoError ? (
          <div className="video-error" role="alert">
            <p>{L.videoError}</p>
            <button className="primary-btn" onClick={(e) => { e.stopPropagation(); setRetryKey(retryKey + 1); }}>
              {L.retry}
            </button>
          </div>
        ) : !playingNow && <div className="play-big">{Icon.play(32)}</div>}
      </div>

      <div className="subtitles">
        <div className="bn">{lang === "bn" ? ep?.subtitleBn : ep?.subtitleHi}</div>
        <div className="hi">{lang === "bn" ? ep?.subtitleHi : ep?.subtitleBn}</div>
      </div>

      <div className="player-bottom">
        <div className="seek-row">
          <span>{fmt(cur)}</span>
          <input type="range" className="seek" min={0} max={1000}
            value={Math.round(progress * 1000)}
            aria-label={L.episode}
            onChange={(e) => {
              const v = videoRef.current;
              if (!v || !Number.isFinite(v.duration) || !v.duration) return;
              v.currentTime = (Number(e.target.value) / 1000) * v.duration;
            }} />
          <span>{fmt(dur)}</span>
        </div>
        <div className="player-actions">
          <button className="pill-btn" disabled={episode <= 1}
            onClick={() => props.onEpisode(episode - 1)}>‹ {L.prevEpisode}</button>
          <button className="pill-btn" onClick={props.onOpenSheet}>{Icon.list} {L.episodes}</button>
          <button className="pill-btn" disabled={episode >= s.episodes.length}
            onClick={() => props.onEpisode(episode + 1)}>{L.nextEpisode} ›</button>
        </div>
      </div>
    </div>
  );
}

/* ================= Rewards ================= */
function Rewards(props: {
  lang: Lang; L: ReturnType<typeof strings>; user: UserState; vip: boolean;
  settings: Settings;
  initialPack?: string | null;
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
  const rewards = settings.checkinRewards?.length ? settings.checkinRewards : [5, 5, 10, 10, 15, 15, 30];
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
      else if (d.reward) props.showToast(`+${num(d.reward, lang)} coin`);
    }).catch(() => props.showToast(L.loadError));
  }

  async function checkin() {
    const res = await fetch("/api/checkin", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "checkin" }),
    });
    const data = await res.json().catch(() => ({}));
    if (data.user) props.onUser(data.user);
    if (res.ok) props.showToast(`+${num(data.reward, lang)} coin`);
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
      if (res.ok) props.showToast(`+${num(data.reward, lang)} coin`);
      else if (res.status !== 409) props.showToast(L.loadError);
    } catch {
      props.showToast(L.loadError);
    } finally {
      setNotifBusy(false);
    }
  }

  return (
    <div className="page page-v9">
      <div className="coin-hero">
        <span style={{ color: "var(--gold)" }}>{Icon.coin(44)}</span>
        <div>
          <div className="amt">{num(user.coins, lang)}</div>
          <div className="lbl">{L.myCoins}{props.vip ? " · VIP ✓" : ""}</div>
        </div>
      </div>

      <div className="card">
        <h3>{L.checkin}</h3>
        <div className="checkin-row">
          {rewards.map((r, i) => {
            const doneCount = checkedToday ? user.checkinDay : user.checkinDay % rewards.length;
            return (
            <div key={i} className={`checkin-day ${i < doneCount ? "done" : ""} ${i === doneCount && !checkedToday ? "today" : ""}`}>
              {L.day} {num(i + 1, lang)}<b>+{num(r, lang)}</b>
            </div>
            );
          })}
        </div>
        <button className="primary-btn" disabled={checkedToday} onClick={checkin}>
          {checkedToday ? L.checkedIn : L.checkinBtn}
        </button>
        {adPlaying ? (
          <RewardedAd watchingLabel={L.adWatching} fallbackLabel={L.adFallback}
            onComplete={adCoinDone} onDismiss={() => setAdPlaying(false)} />
        ) : (
          <button className="ghost-btn" disabled={adLeft <= 0} onClick={() => setAdPlaying(true)}>
            {adLeft > 0
              ? `${L.watchAdCoin} · ${L.adCoinLeft} ${num(adLeft, lang)} ${L.adCoinTimes}`
              : L.adCoinLimit}
          </button>
        )}
      </div>

      <div className="card notif-card">
        <h3>{Icon.bell} {L.notifCoinTitle}</h3>
        <p className="card-sub">{L.notifCoinSub} · <b className="gold-text">+{num(settings.notificationCoinReward ?? 20, lang)} coin</b></p>
        <button className="primary-btn" disabled={!!user.notifCoinClaimed || notifBusy}
          onClick={enableNotifications}>
          {user.notifCoinClaimed ? L.notifClaimed : L.notifEnable}
        </button>
      </div>

      <div className="vip-card">
        <h3>{Icon.crown} {L.vipTitle}</h3>
        <p>{L.vipDesc}</p>
        <div className="vip-price">৳{num(settings.vipPriceBdt, lang)}<small>{L.perMonth}</small></div>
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
          {packs.map((p) => (
            <button key={p.id} className={`pack ${packId === p.id ? "sel" : ""}`}
              onClick={() => setPackId(p.id)}>
              <div className="coins">{num(p.coins, lang)}</div>
              <div className="bonus">{p.bonus ? `+${num(p.bonus, lang)} ${L.bonus}` : ""}</div>
              <div className="price">৳{num(p.priceBdt, lang)}</div>
            </button>
          ))}
        </div>

        <div className="pay-form" ref={payRef}>
          {packId === "vip-monthly" && (
            <div className="pay-number"><span>{L.vipTitle} — <b>৳{num(settings.vipPriceBdt, lang)}{L.perMonth}</b></span></div>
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
    </div>
  );
}

/* ================= My Shows =================
 * Continue watching / Saved / Finished. Finished is derived from
 * progress reaching the last episode — no extra tracking table. */
function MyShows(props: {
  series: ApiSeries[]; lang: Lang; L: ReturnType<typeof strings>; user: UserState;
  onOpenSheet: (s: ApiSeries) => void;
  onWatch: (s: ApiSeries, ep: number) => void;
  onDiscover: () => void;
}) {
  const { series, lang, L, user } = props;
  const withProgress = Object.entries(user.progress)
    .map(([id, ep]) => ({ s: series.find((x) => x.id === id), ep }))
    .filter((x) => x.s) as { s: ApiSeries; ep: number }[];
  const continuing = withProgress.filter(({ s, ep }) => ep < s.episodes.length);
  const finished = withProgress.filter(({ s, ep }) => ep >= s.episodes.length);
  const saved = series.filter((s) => user.savedSeries.includes(s.id));

  const continueCard = ({ s, ep }: { s: ApiSeries; ep: number }, done: boolean) => (
    <button type="button" key={s.id} className="poster-card"
      onClick={() => (done ? props.onOpenSheet(s) : props.onWatch(s, ep))}
      aria-label={title(s, lang)}>
      <div className="poster" style={{ background: s.posterGradient }}>
        {s.posterUrl && <img className="poster-img" src={s.posterUrl} alt={title(s, lang)} width={720} height={960} loading="lazy" decoding="async" />}
        <div className="poster-shade" />
        {done
          ? <span className="badge vip">{L.finishedBadge}</span>
          : <span className="play-chip">{Icon.play(16)}</span>}
        <span className="continue-progress"><i style={{ width: `${Math.min(100, Math.max(4, (ep / Math.max(1, s.episodes.length)) * 100))}%` }} /></span>
        <div className="p-title">{title(s, lang)}</div>
      </div>
      <div className="meta">{title(s, lang)}</div>
      <div className="sub">{L.episode} {num(ep, lang)} / {num(s.episodes.length, lang)}</div>
    </button>
  );

  return (
    <div className="page page-v9">
      <div className="row-head row-head-first"><h3>{L.continueWatching}</h3></div>
      {continuing.length ? (
        <div className="poster-row">{continuing.map((x) => continueCard(x, false))}</div>
      ) : (
        <div className="empty-state">{L.emptyContinue}
          <div style={{ marginTop: 12 }}>
            <button className="primary-btn btn-inline" onClick={props.onDiscover}>{L.discover}</button>
          </div>
        </div>
      )}

      <div className="row-head"><h3>{L.savedList}</h3></div>
      {saved.length ? (
        <div className="poster-row">
          {saved.map((s) => (
            <PosterCard key={s.id} s={s} lang={lang} L={L} onClick={() => props.onOpenSheet(s)} />
          ))}
        </div>
      ) : <div className="empty-state">{L.emptySaved}</div>}

      <div className="row-head"><h3>{L.finished}</h3></div>
      {finished.length ? (
        <div className="poster-row">{finished.map((x) => continueCard(x, true))}</div>
      ) : <div className="empty-state">{L.emptyFinished}</div>}
    </div>
  );
}

/* ================= Profile ================= */
function Profile(props: {
  lang: Lang; setLang: (l: Lang) => void;
  L: ReturnType<typeof strings>; user: UserState; vip: boolean;
  showToast: (m: string) => void;
  onLogin: () => void;
  onBuyCoins: () => void;
  onUser: (u: UserState, vip: boolean) => void;
}) {
  const { lang, L, user } = props;
  const [autoBusy, setAutoBusy] = useState(false);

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
    <div className="page page-v9">
      <div className="profile-head">
        <div className="avatar">{(user.loggedIn ? user.name : "P").slice(0, 1).toUpperCase()}</div>
        <div>
          <h3>{user.loggedIn ? user.name : L.guest}</h3>
          <p>{user.loggedIn
            ? `${user.email ?? ""}${props.vip && user.vipUntil ? ` · ${L.vipUntil} ${user.vipUntil.slice(0, 10)}` : ""}`
            : L.loginNote}</p>
        </div>
      </div>
      {user.loggedIn ? (
        <button className="ghost-btn" style={{ marginBottom: 18, marginTop: 0 }} onClick={async () => {
          try {
            const res = await fetch("/api/auth/logout", { method: "POST" });
            const data = await res.json();
            if (data.user) props.onUser(data.user, !!data.vip);
          } catch { props.showToast(L.loadError); }
        }}>{L.logout}</button>
      ) : (
        <button className="primary-btn" style={{ marginBottom: 18 }}
          onClick={props.onLogin}>{L.login}</button>
      )}

      <div className="wallet-card">
        <div className="wallet-main">
          <span style={{ color: "var(--gold)", display: "grid" }}>{Icon.wallet}</span>
          <div>
            <div className="wallet-amt">{num(user.coins, lang)} coin</div>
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
        <div className="menu-item">
          {L.language}
          <span className="lang-toggle">
            <button className={lang === "bn" ? "active" : ""} onClick={() => props.setLang("bn")}>বাংলা</button>
            <button className={lang === "hi" ? "active" : ""} onClick={() => props.setLang("hi")}>हिन्दी</button>
          </span>
        </div>
        <a className="menu-item" href="/privacy">
          {L.privacy}<span>›</span>
        </a>
      </div>
      <div className="sample-note">PremKotha · {L.madeBy}</div>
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
