import type { Db, Episode, Series, UserState } from "./types";
import { defaultSettings } from "./types";
import { drama2Series } from "./drama2";

/** Idempotent migration (v23): ensure Mark's real drama2 series exists in
 *  an already-seeded DB. Inserts at front if missing; if present, refreshes
 *  episode URLs/poster/rules while preserving view/like/save counters.
 *  Existing series, accounts, payments and settings are untouched. */
export function ensureRealSeries(db: Db): void {
  const i = db.series.findIndex((x) => x.id === "drama2");
  if (i === -1) db.series.unshift(drama2Series());
  else db.series[i] = drama2Series(db.series[i]);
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
    series: [
      drama2Series(),
      s({
        id: "gorib-meyeti",
        titleBn: "গরিব মেয়েটি আসলে কোটিপতির মেয়ে",
        titleHi: "गरीब लड़की असल में करोड़पति की बेटी",
        hookBn: "সবাই তাকে তুচ্ছ করত, কিন্তু তার আসল পরিচয় জানলে সবাই চমকে যাবে!",
        hookHi: "सब उसे छोटा समझते थे, लेकिन उसकी असली पहचान जानकर सब हैरान रह जाएंगे!",
        genreBn: "প্রেম", genreHi: "प्रेम", lang: "bn",
        posterGradient: "linear-gradient(160deg,#1d4ed8 0%,#7c3aed 55%,#db2777 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "১২.৮ লাখ", likes: "১২.৮ হা.", episodeCount: 60, seedOffset: 0,
      }),
      s({
        id: "protishodher-agun",
        titleBn: "প্রতিশোধের আগুন",
        titleHi: "बदले की आग",
        hookBn: "যে পরিবার তাকে রাস্তায় নামিয়েছিল, আজ সে-ই তাদের মালিক!",
        hookHi: "जिस परिवार ने उसे सड़क पर उतारा था, आज वही उनका मालिक है!",
        genreBn: "প্রতিশোধ", genreHi: "बदला", lang: "bn",
        posterGradient: "linear-gradient(160deg,#0b2a63 0%,#7f1d1d 60%,#e11d48 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "৯.৪ লাখ", likes: "৯.১ হা.", episodeCount: 80, seedOffset: 1,
      }),
      s({
        id: "ceo-gopon-stri",
        titleBn: "CEO-র গোপন স্ত্রী",
        titleHi: "CEO की गुप्त पत्नी",
        hookBn: "অফিসের সাধারণ কর্মচারী মেয়েটিই আসলে বসের স্ত্রী!",
        hookHi: "ऑफिस की साधारण कर्मचारी लड़की ही असल में बॉस की पत्नी है!",
        genreBn: "CEO", genreHi: "CEO", lang: "bn",
        posterGradient: "linear-gradient(160deg,#101d36 0%,#1d4ed8 55%,#fb7185 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "৮.২ লাখ", likes: "৭.৬ হা.", episodeCount: 60, seedOffset: 2,
      }),
      s({
        id: "shesh-chithi",
        titleBn: "শেষ চিঠির রহস্য",
        titleHi: "आखिरी चिट्ठी का रहस्य",
        hookBn: "বাবার শেষ চিঠিটা খুললেই বদলে যাবে পুরো পরিবারের ভাগ্য।",
        hookHi: "पिता की आखिरी चिट्ठी खुलते ही पूरे परिवार की किस्मत बदल जाएगी।",
        genreBn: "রহস্য", genreHi: "रहस्य", lang: "bn",
        posterGradient: "linear-gradient(160deg,#07101f 0%,#334155 55%,#b45309 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "৫.৭ লাখ", likes: "৫.২ হা.", episodeCount: 45, seedOffset: 3,
      }),
      s({
        id: "garib-ladki",
        titleBn: "গরিব মেয়ের আসল পরিচয়",
        titleHi: "गरीब लड़की की असली पहचान",
        hookBn: "যাকে সবাই অবহেলা করত, সে-ই আসলে এই বাড়ির উত্তরাধিকারী!",
        hookHi: "जिसे सब नजरअंदाज करते थे, वही इस घर की असली वारिस है!",
        genreBn: "পারিবারিক", genreHi: "पारिवारिक", lang: "hi",
        posterGradient: "linear-gradient(160deg,#4c0519 0%,#db2777 55%,#f5b942 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "१५.२ लाख", likes: "१४.९ हज़ार", episodeCount: 70, seedOffset: 4,
      }),
      s({
        id: "badle-ki-aag",
        titleBn: "প্রতিশোধের নতুন গল্প",
        titleHi: "पति ने पत्नी को घर से निकाला, लेकिन अगली सुबह सब बदल गया",
        hookBn: "এক রাতেই বদলে গেল সবকিছু — এখন প্রতিশোধের পালা!",
        hookHi: "एक रात में सब बदल गया — अब बदले की बारी है!",
        genreBn: "প্রতিশোধ", genreHi: "बदला", lang: "hi",
        posterGradient: "linear-gradient(160deg,#1d2c4d 0%,#e11d48 60%,#f5b942 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "११.६ लाख", likes: "१०.८ हज़ार", episodeCount: 60, seedOffset: 5,
      }),
      s({
        id: "ceo-gupt-patni",
        titleBn: "বসের গোপন প্রেম",
        titleHi: "बॉस का गुप्त प्रेम",
        hookBn: "অফিসে কেউ জানে না, বসের মন জুড়ে শুধু সে-ই!",
        hookHi: "ऑफिस में कोई नहीं जानता, बॉस के दिल में सिर्फ वही है!",
        genreBn: "প্রেম", genreHi: "प्रेम", lang: "hi",
        posterGradient: "linear-gradient(160deg,#0d1a33 0%,#2563eb 50%,#fb7185 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "७.९ लाख", likes: "७.१ हज़ार", episodeCount: 55, seedOffset: 1,
      }),
      s({
        id: "aakhri-chitthi",
        titleBn: "রহস্যময় চিঠি",
        titleHi: "रहस्यमयी चिट्ठी",
        hookBn: "একটা চিঠি, একটা গোপন সত্য, আর পুরো পরিবার হতবাক!",
        hookHi: "एक चिट्ठी, एक छिपा सच, और पूरा परिवार हैरान!",
        genreBn: "রহস্য", genreHi: "रहस्य", lang: "hi",
        posterGradient: "linear-gradient(160deg,#16263f 0%,#7c3aed 55%,#0ea5e9 100%)",
        freeEpisodes: 5, coinCost: 10, published: true,
        views: "६.३ लाख", likes: "५.८ हज़ार", episodeCount: 50, seedOffset: 2,
      }),
    ],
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
    coins: 60, // welcome coins so a new viewer can try unlocking
    vipUntil: null,
    unlocked: [],
    savedSeries: [],
    likedSeries: [],
    progress: {},
    checkinDay: 0,
    lastCheckin: null,
    autoUnlock: false,
    notifCoinClaimed: false,
    earnedCoins: 0,
  };
}
