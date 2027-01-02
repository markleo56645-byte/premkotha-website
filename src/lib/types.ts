export type Lang = "bn" | "hi";

/** Content (drama) languages a viewer can pick, like real drama apps (v16).
 *  Series are tagged with one of these codes; existing bn/hi rows keep
 *  working, new languages simply have no dramas until admin adds them. */
export type ContentLang = "en" | "bn" | "hi" | "zh" | "ko" | "ta" | "te" | "ur";
export const CONTENT_LANGUAGES: { code: ContentLang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "bn", label: "Bangla" },
  { code: "hi", label: "Hindi" },
  { code: "zh", label: "Chinese" },
  { code: "ko", label: "Korean" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "ur", label: "Urdu" },
];
export const isContentLang = (v: unknown): v is ContentLang =>
  CONTENT_LANGUAGES.some((l) => l.code === v);
export const contentLanguageLabel = (code: string): string =>
  CONTENT_LANGUAGES.find((l) => l.code === code)?.label ?? code;

export interface Episode {
  n: number;
  titleBn: string;
  titleHi: string;
  /** HLS (.m3u8) or MP4 URL from separate video storage/CDN. */
  videoUrl: string;
  durationSec: number;
  subtitleBn: string;
  subtitleHi: string;
}

export interface Series {
  id: string;
  titleBn: string;
  titleHi: string;
  hookBn: string;
  hookHi: string;
  genreBn: string;
  genreHi: string;
  lang: ContentLang;
  /** Fallback gradient shown behind the poster image while it loads. */
  posterGradient: string;
  /** Real poster artwork: /posters/<id>.jpg, a URL, or admin-uploaded data URL. */
  posterUrl?: string;
  freeEpisodes: number;
  coinCost: number;
  published: boolean;
  /** Legacy display strings (v<=8 seed). Not shown anymore — real counts below. */
  views: string;
  likes: string;
  /** Real view count, incremented when an episode player opens (v9). */
  viewCount?: number;
  /** Real per-day view buckets, Dhaka date "YYYY-MM-DD" -> views (v9).
   *  Powers Daily/Weekly/Monthly Top Rank. Pruned to ~40 days. */
  viewDays?: Record<string, number>;
  /** Real like/save counters, adjusted on toggle (v10). Start at 0. */
  likeCount?: number;
  saveCount?: number;
  /** When the series was added (admin). Absent on old seed rows. */
  createdAt?: string;
  episodes: Episode[];
}

export interface PaymentRequest {
  id: string;
  /** Account id, or "guest:<guestId>" for a guest viewer. */
  ownerId: string;
  packId: string;
  method: "bkash" | "nagad";
  phone: string;
  trxId: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export interface UserState {
  name: string;
  coins: number;
  vipUntil: string | null;
  unlocked: string[];
  savedSeries: string[];
  likedSeries: string[];
  progress: Record<string, number>;
  checkinDay: number;
  lastCheckin: string | null;
  /** Rewarded-ad coin grants today (Dhaka date) — daily cap anti-farm. */
  adCoinDay?: string | null;
  adCoinCount?: number;
  /** Auto-unlock locked episodes with coins without asking (v9, default off). */
  autoUnlock?: boolean;
  /** One-time notification-permission coin already granted (v9). */
  notifCoinClaimed?: boolean;
  /** One-time 100-coin welcome granted at account creation (v46). */
  welcomeCoinClaimed?: boolean;
  /** Total coins earned from rewards (check-in/ad/notification), v10. */
  earnedCoins?: number;
}

export interface Account {
  id: string;
  email: string;
  name: string;
  /** scrypt "salt:hash" — absent for Google-only accounts. */
  passwordHash?: string;
  googleSub?: string;
  createdAt: string;
  state: UserState;
}

export interface Session {
  /** sha256 of the cookie token; raw token only lives in the cookie. */
  tokenHash: string;
  accountId: string;
  expiresAt: string;
}

export interface CoinPack {
  id: string;
  coins: number;
  bonus: number;
  priceBdt: number;
}

/** Launch prices — Mark can change these anytime in the admin panel. */
export const DEFAULT_COIN_PACKS: CoinPack[] = [
  { id: "pack-100", coins: 100, bonus: 0, priceBdt: 49 },
  { id: "pack-550", coins: 500, bonus: 50, priceBdt: 199 },
  { id: "pack-1200", coins: 1000, bonus: 200, priceBdt: 399 },
];
export const DEFAULT_VIP_PRICE_BDT = 99;

/** Admin-editable site settings, stored in the database. */
export interface Settings {
  vipPriceBdt: number;
  coinPacks: CoinPack[];
  /** Mark's own numbers, entered by him in admin. Empty = not set yet. */
  bkashNumber: string;
  nagadNumber: string;
  adCoinReward: number;
  checkinRewards: number[];
  /** Coin-rules migration marker (v46 = ep 20 / ad 30 / check-in 300). */
  coinRulesVersion?: number;
  /** B2 storage migration marker (v52 = Cloudinary URLs rewritten to b2: keys). */
  b2MigrationVersion?: number;
  /** One-time coin for enabling notifications (v9). */
  notificationCoinReward: number;
  /** Latest Android app version for in-app update notice (v17). */
  appVersionCode: number;
  appVersionName: string;
  appDownloadUrl: string;
  /** Cloudinary unsigned upload for admin video uploads (v23). */
  cloudinaryCloudName: string;
  cloudinaryUploadPreset: string;
}

export function defaultSettings(): Settings {
  return {
    vipPriceBdt: DEFAULT_VIP_PRICE_BDT,
    coinPacks: DEFAULT_COIN_PACKS.map((p) => ({ ...p })),
    bkashNumber: "",
    nagadNumber: "",
    adCoinReward: 25,
    // Daily streak ladder day 1..7 (v46: total 300, admin-editable).
    checkinRewards: [10, 20, 30, 40, 50, 60, 90],
    coinRulesVersion: 47,
    notificationCoinReward: 20,
    appVersionCode: 7,
    appVersionName: "7.0",
    appDownloadUrl: "",
    cloudinaryCloudName: "yymgvryx",
    cloudinaryUploadPreset: "premkotha_unsigned",
  };
}

export interface Db {
  series: Series[];
  settings: Settings;
  accounts: Account[];
  guests: Record<string, UserState>;
  sessions: Session[];
  payments: PaymentRequest[];
}

/** Fallback ad countdown when no ad network is configured yet. */
export const AD_UNLOCK_SECONDS = 5;
