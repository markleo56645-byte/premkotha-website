import type { Db, Episode, Series, UserState } from "./types";
import { defaultSettings } from "./types";
import { drama2Series } from "./drama2";
import { drama4Series } from "./drama4";
import { drama5Series } from "./drama5";
import { drama6Series } from "./drama6";
import { drama8Series } from "./drama8";
import { drama11Series } from "./drama11";
import { drama15Series } from "./drama15";
import { drama16Series } from "./drama16";
import { drama17Series } from "./drama17";
import { drama19Series } from "./drama19";
import { drama20Series } from "./drama20";
import { toB2Stored } from "./b2";

/** Idempotent migration (v23): ensure Mark's real drama2 series exists in
 *  an already-seeded DB. Inserts at front if missing; if present, refreshes
 *  episode URLs/poster/rules while preserving view/like/save counters.
 *  Existing series, accounts, payments and settings are untouched. */
/** Old fake/sample seed series (v25): Mark ordered them removed; only real
 *  uploaded dramas stay. Idempotent — filters them out on every load. */
export const FAKE_SEED_IDS = ["gorib-meyeti","protishodher-agun","ceo-gopon-stri","shesh-chithi","garib-ladki","badle-ki-aag","ceo-gupt-patni","aakhri-chitthi"];
export function removeFakeSeries(db: Db): void {
  db.series = db.series.filter((x) => !FAKE_SEED_IDS.includes(x.id));
}
/** v52 B2 migration (2027-01-02): rewrite every stored Cloudinary
 *  episode/poster URL to a "b2:<key>" value, once, via marker.
 *  Counters/accounts/payments/settings/coin rules untouched;
 *  idempotent (already-b2: and non-Cloudinary values pass through).
 *  Real-series factories also emit b2: keys, so drama19 inserts and
 *  existing rows refresh to B2 even if this marker was already set. */
export function migrateToB2(db: Db): void {
  if ((db.settings?.b2MigrationVersion ?? 0) >= 52) return;
  for (const x of db.series) {
    if (x.posterUrl) x.posterUrl = toB2Stored(x.posterUrl);
    for (const ep of x.episodes ?? []) ep.videoUrl = toB2Stored(ep.videoUrl);
  }
  db.settings = { ...db.settings, b2MigrationVersion: 52 };
}

export function ensureRealSeries(db: Db): void {
  removeFakeSeries(db);
  // Real series newest-first. Each is inserted at the front only when
  // missing; when present it is refreshed in place by its factory, which
  // preserves counters. v38 (Mark, 2027-01-01): drama4 is added, and
  // drama2 stays published/live with its Bangla title/hook and poster-v3
  // refreshed onto the existing DB row. v41 (Mark, 2027-01-01): drama5
  // "গ্রামের মেয়েটির প্রেমে CEO" (88 episodes) is added newest-first.
  // v42 (Mark, 2027-01-01): drama6 "বাচ্চার মাসির প্রেমে CEO"
  // (123 episodes) is added newest-first.
  // v43 (Mark, 2027-01-02): drama8 "চুক্তি করা মেয়েটির প্রেমে CEO"
  // (92 episodes, first Hindi series, lang "hi") is added newest-first.
  // v44 (Mark, 2027-01-02): drama11 (98 episodes, second Hindi series,
  // lang "hi", Hindi title) is added newest-first, and drama8's Hindi
  // title/poster-v4 refresh onto its existing row, counters preserved.
  // v48 (Mark, 2027-01-02): drama15 (85 episodes, third Hindi series,
  // lang "hi", Hindi title) is added newest-first.
  // v49 (Mark, 2027-01-02): drama16 (80 episodes, fourth Hindi series,
  // lang "hi", Hindi title, disclaimer intact) is added newest-first.
  // v50 (Mark, 2027-01-02): drama17 (78 episodes, fifth Bangla series,
  // lang "bn") is added newest-first.
  // v51 (Mark, 2027-01-02): drama19 (94 episodes, sixth Bangla series,
  // lang "bn", disclaimer intact, unique title) is added newest-first.
  // v57 (Mark, 2027-01-02): drama20 (42 episodes, seventh Bangla series,
  // lang "bn", disclaimer intact) is added newest-first.
  // No other series, account, payment or setting is touched.
  const real: { id: string; make: (existing?: Series) => Series }[] = [
    { id: "drama20", make: drama20Series },
    { id: "drama19", make: drama19Series },
    { id: "drama17", make: drama17Series },
    { id: "drama16", make: drama16Series },
    { id: "drama15", make: drama15Series },
    { id: "drama11", make: drama11Series },
    { id: "drama8", make: drama8Series },
    { id: "drama6", make: drama6Series },
    { id: "drama5", make: drama5Series },
    { id: "drama4", make: drama4Series },
    { id: "drama2", make: drama2Series },
  ];
  for (const { id, make } of [...real].reverse()) {
    const i = db.series.findIndex((x) => x.id === id);
    if (i === -1) db.series.unshift(make());
    else db.series[i] = make(db.series[i]);
  }
}

/**
 * Seed catalogue for v1.
 *
 * - Series titles/hooks below are original titles written for PremKotha.
 * - Posters are original AI-generated artwork in public/posters/<id>.jpg
 *   (no text baked in; the UI overlays the title).
 * - Episode videos point to openly available test/sample streams
 *   (public HLS test streams, verified 200 + CORS) ONLY so the player,
 *   swipe feed and unlock flow can be tested. They are NOT PremKotha dramas.
 *   Real episodes will be Mark's own AI dramas / licensed dramas uploaded
 *   through the admin panel, with video files in separate storage + CDN.
 */
export const SAMPLE_VIDEOS = [
  "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  "https://test-streams.mux.dev/pts_shift/master.m3u8",
  "https://test-streams.mux.dev/tos_ismc/main.m3u8",
  "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8",
  "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8",
  "https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8",
  "https://storage.googleapis.com/shaka-demo-assets/bbb-dark-truths-hls/hls.m3u8",
];

/** Dead seed host (403 since 2026): repair existing DB rows on load. */
export function repairDeadSeedVideos(db: Db): void {
  db.series.forEach((s, si) => {
    s.episodes?.forEach((ep, ei) => {
      if (ep.videoUrl?.includes("commondatastorage.googleapis.com/gtv-videos")) {
        ep.videoUrl = SAMPLE_VIDEOS[(ei + si) % SAMPLE_VIDEOS.length];
      }
    });
  });
}

function makeEpisodes(count: number, seedOffset: number): Episode[] {
  return Array.from({ length: count }, (_, i) => ({
    n: i + 1,
    titleBn: `পর্ব ${i + 1}`,
    titleHi: `एपिसोड ${i + 1}`,
    videoUrl: SAMPLE_VIDEOS[(i + seedOffset) % SAMPLE_VIDEOS.length],
    durationSec: 75 + ((i * 7) % 45),
    subtitleBn: "তুমি যা ভাবছো, সত্যিটা তার চেয়ে অনেক বড়…",
    subtitleHi: "तुम जो सोच रहे हो, सच उससे कहीं बड़ा है…",
  }));
}

function s(partial: Omit<Series, "episodes"> & { episodeCount: number; seedOffset: number }): Series {
  const { episodeCount, seedOffset, ...rest } = partial;
  return {
    ...rest,
    posterUrl: rest.posterUrl ?? `/posters/${rest.id}.jpg`,
    viewCount: rest.viewCount ?? 0,
    likeCount: rest.likeCount ?? 0,
    saveCount: rest.saveCount ?? 0,
    viewDays: rest.viewDays ?? {},
    episodes: makeEpisodes(episodeCount, seedOffset),
  };
}

export function seedDb(): Db {
  return {
    series: [drama20Series(), drama19Series(), drama17Series(), drama16Series(), drama15Series(), drama11Series(), drama8Series(), drama6Series(), drama5Series(), drama4Series(), drama2Series()],
    settings: defaultSettings(),
    accounts: [],
    guests: {},
    sessions: [],
    payments: [],
  };
}

/** Fresh viewer state for a new guest or a new account. */
export function newUserState(name = "Guest Viewer"): UserState {
  return {
    name,
    coins: 0, // v46: no guest coins; welcome 100 is for account creation
    vipUntil: null,
    unlocked: [],
    savedSeries: [],
    likedSeries: [],
    progress: {},
    checkinDay: 0,
    lastCheckin: null,
    autoUnlock: false,
    notifCoinClaimed: false,
    welcomeCoinClaimed: false,
    earnedCoins: 0,
  };
}

/** v46 (Mark, 2027-01-02): one-time 100-coin welcome, granted ONLY when
 *  a new account is created (email/password or Google). Never on login,
 *  never retroactively to existing accounts, never twice. Returns the
 *  amount granted (0 if already claimed). */
export const WELCOME_COINS = 100;
export function grantWelcomeCoins(state: UserState): number {
  if (state.welcomeCoinClaimed) return 0;
  state.welcomeCoinClaimed = true;
  state.coins += WELCOME_COINS;
  state.earnedCoins = (state.earnedCoins ?? 0) + WELCOME_COINS;
  return WELCOME_COINS;
}
