import type { Series } from "./types";

/** Mark's drama20 (confirmed his own creation 2027-01-02, disclaimer intact,
 *  seventh Bangla series / eleventh series): 42 x ~90s episodes (last
 *  merged ep042+ep043 = 97s) 360x640, Bangla subtitles, no watermark.
 *  Title "বিষের ফাঁদ থেকে বাঁচানো মেয়েটির প্রেমে CEO", poster-v3, lang "bn".
 *  Stored on B2; poster + free eps via ImageKit, unlocked via Gcore. */
export const DRAMA20_POSTER = "b2:premkotha/drama20/poster-v3.jpg";
export const DRAMA20_EPISODES: { n: number; videoUrl: string; durationSec: number }[] = [
  { n: 1, videoUrl: "b2:premkotha/drama20/ep001.mp4", durationSec: 92 },
  { n: 2, videoUrl: "b2:premkotha/drama20/ep002.mp4", durationSec: 92 },
  { n: 3, videoUrl: "b2:premkotha/drama20/ep003.mp4", durationSec: 89 },
  { n: 4, videoUrl: "b2:premkotha/drama20/ep004.mp4", durationSec: 90 },
  { n: 5, videoUrl: "b2:premkotha/drama20/ep005.mp4", durationSec: 90 },
  { n: 6, videoUrl: "b2:premkotha/drama20/ep006.mp4", durationSec: 96 },
  { n: 7, videoUrl: "b2:premkotha/drama20/ep007.mp4", durationSec: 88 },
  { n: 8, videoUrl: "b2:premkotha/drama20/ep008.mp4", durationSec: 87 },
  { n: 9, videoUrl: "b2:premkotha/drama20/ep009.mp4", durationSec: 93 },
  { n: 10, videoUrl: "b2:premkotha/drama20/ep010.mp4", durationSec: 86 },
  { n: 11, videoUrl: "b2:premkotha/drama20/ep011.mp4", durationSec: 96 },
  { n: 12, videoUrl: "b2:premkotha/drama20/ep012.mp4", durationSec: 85 },
  { n: 13, videoUrl: "b2:premkotha/drama20/ep013.mp4", durationSec: 95 },
  { n: 14, videoUrl: "b2:premkotha/drama20/ep014.mp4", durationSec: 90 },
  { n: 15, videoUrl: "b2:premkotha/drama20/ep015.mp4", durationSec: 84 },
  { n: 16, videoUrl: "b2:premkotha/drama20/ep016.mp4", durationSec: 92 },
  { n: 17, videoUrl: "b2:premkotha/drama20/ep017.mp4", durationSec: 91 },
  { n: 18, videoUrl: "b2:premkotha/drama20/ep018.mp4", durationSec: 92 },
  { n: 19, videoUrl: "b2:premkotha/drama20/ep019.mp4", durationSec: 90 },
  { n: 20, videoUrl: "b2:premkotha/drama20/ep020.mp4", durationSec: 86 },
  { n: 21, videoUrl: "b2:premkotha/drama20/ep021.mp4", durationSec: 89 },
  { n: 22, videoUrl: "b2:premkotha/drama20/ep022.mp4", durationSec: 89 },
  { n: 23, videoUrl: "b2:premkotha/drama20/ep023.mp4", durationSec: 91 },
  { n: 24, videoUrl: "b2:premkotha/drama20/ep024.mp4", durationSec: 96 },
  { n: 25, videoUrl: "b2:premkotha/drama20/ep025.mp4", durationSec: 90 },
  { n: 26, videoUrl: "b2:premkotha/drama20/ep026.mp4", durationSec: 83 },
  { n: 27, videoUrl: "b2:premkotha/drama20/ep027.mp4", durationSec: 92 },
  { n: 28, videoUrl: "b2:premkotha/drama20/ep028.mp4", durationSec: 91 },
  { n: 29, videoUrl: "b2:premkotha/drama20/ep029.mp4", durationSec: 87 },
  { n: 30, videoUrl: "b2:premkotha/drama20/ep030.mp4", durationSec: 90 },
  { n: 31, videoUrl: "b2:premkotha/drama20/ep031.mp4", durationSec: 96 },
  { n: 32, videoUrl: "b2:premkotha/drama20/ep032.mp4", durationSec: 88 },
  { n: 33, videoUrl: "b2:premkotha/drama20/ep033.mp4", durationSec: 91 },
  { n: 34, videoUrl: "b2:premkotha/drama20/ep034.mp4", durationSec: 91 },
  { n: 35, videoUrl: "b2:premkotha/drama20/ep035.mp4", durationSec: 86 },
  { n: 36, videoUrl: "b2:premkotha/drama20/ep036.mp4", durationSec: 92 },
  { n: 37, videoUrl: "b2:premkotha/drama20/ep037.mp4", durationSec: 90 },
  { n: 38, videoUrl: "b2:premkotha/drama20/ep038.mp4", durationSec: 86 },
  { n: 39, videoUrl: "b2:premkotha/drama20/ep039.mp4", durationSec: 91 },
  { n: 40, videoUrl: "b2:premkotha/drama20/ep040.mp4", durationSec: 93 },
  { n: 41, videoUrl: "b2:premkotha/drama20/ep041.mp4", durationSec: 91 },
  { n: 42, videoUrl: "b2:premkotha/drama20/ep042.mp4", durationSec: 97 },
];

export function drama20Series(existing?: Series): Series {
  return {
    id: "drama20",
    titleBn: "বিষের ফাঁদ থেকে বাঁচানো মেয়েটির প্রেমে CEO",
    titleHi: "বিষের ফাঁদ থেকে বাঁচানো মেয়েটির প্রেমে CEO",
    hookBn: "বিষের ফাঁদে পড়া মেয়েটিকে বাঁচিয়ে CEO নিজেই তার প্রেমে পড়ে গেল — পরিবারের বাধা পেরিয়ে বিয়ের আসর পর্যন্ত পৌঁছাবে তো তাদের ভালোবাসা?",
    hookHi: "ज़हर के जाल में फँसी लड़की को बचाकर CEO खुद उसके प्यार में पड़ गया — क्या उनका प्यार परिवार की बाधा पार करके शादी तक पहुँचेगा?",
    genreBn: existing?.genreBn || "প্রেম", genreHi: existing?.genreHi || "प्रेम", lang: "bn",
    posterGradient: existing?.posterGradient || "linear-gradient(160deg,#450a0a 0%,#b91c1c 55%,#db2777 100%)",
    posterUrl: DRAMA20_POSTER,
    freeEpisodes: existing?.freeEpisodes ?? 5,
    coinCost: existing?.coinCost ?? 20,
    published: true,
    views: existing?.views ?? "", likes: existing?.likes ?? "",
    viewCount: existing?.viewCount ?? 0,
    likeCount: existing?.likeCount ?? 0,
    saveCount: existing?.saveCount ?? 0,
    viewDays: existing?.viewDays ?? {},
    createdAt: existing?.createdAt,
    episodes: DRAMA20_EPISODES.map((e) => ({
      ...e,
      titleBn: `পর্ব ${e.n}`, titleHi: `एपिसोड ${e.n}`,
      subtitleBn: "", subtitleHi: "",
    })),
  };
}
