export type Lang = "bn" | "hi";

export interface Episode {
  n: number; // episode number, 1-based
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
  lang: Lang; // primary catalogue language
  /** CSS gradient used as poster placeholder until real posters are uploaded. */
  posterGradient: string;
  posterUrl?: string;
  freeEpisodes: number; // first N episodes are free
  coinCost: number; // coins to unlock one locked episode
  published: boolean;
  views: string;
  likes: string;
  episodes: Episode[];
}

export interface PaymentRequest {
  id: string;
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
  vipUntil: string | null; // ISO date or null
  /** "seriesId:episodeNumber" keys the sample user has unlocked */
  unlocked: string[];
  savedSeries: string[];
  likedSeries: string[];
  /** seriesId -> last episode watched */
  progress: Record<string, number>;
  checkinDay: number; // 0..7
  lastCheckin: string | null;
}

export interface Db {
  series: Series[];
  user: UserState;
  payments: PaymentRequest[];
}

export interface CoinPack {
  id: string;
  coins: number;
  bonus: number;
  priceBdt: number; // SAMPLE price only — Mark has not approved real pricing
}

export const COIN_PACKS: CoinPack[] = [
  { id: "pack-100", coins: 100, bonus: 0, priceBdt: 49 },
  { id: "pack-550", coins: 500, bonus: 50, priceBdt: 199 },
  { id: "pack-1200", coins: 1000, bonus: 200, priceBdt: 399 },
];

export const VIP_PRICE_BDT = 99; // SAMPLE price only
export const AD_UNLOCK_SECONDS = 5; // simulated rewarded-ad length in this v1
