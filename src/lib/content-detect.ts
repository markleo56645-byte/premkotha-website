import { isContentLang } from "./types";
import type { ContentLang } from "./types";

export type DetectedContentPref = "all" | ContentLang;

/**
 * v45: first-visit content-language auto-detect (Mark, 2027-01-02).
 * A Bangladesh viewer should land on Bangla series only and an Indian
 * Hindi viewer on Hindi series only, the moment the site opens.
 *
 * Priority, and why:
 * 1. An explicit bn/hi phone/browser language wins first — a Bengali
 *    viewer in Kolkata (or a Hindi viewer in Dhaka) has already told
 *    the phone their language, and that beats geography.
 * 2. Otherwise the timezone acts as the country signal Mark asked
 *    for: Asia/Dhaka -> Bangla, Asia/Kolkata/Asia/Calcutta -> Hindi.
 *    This catches the common case of a phone left in English.
 * 3. Anything else -> All.
 *
 * This only runs when the viewer has NO saved choice. A saved choice
 * (including All, which is how Mark himself sees every series) is
 * never overridden, and the detected value is deliberately not saved,
 * so a viewer who travels gets re-detected on the next visit.
 */
export function detectContentPref(
  languages: readonly string[] | undefined,
  timeZone: string | undefined
): DetectedContentPref {
  for (const raw of languages ?? []) {
    const code = String(raw).toLowerCase().split("-")[0];
    if (code === "bn" || code === "hi") return code;
  }
  if (timeZone === "Asia/Dhaka") return "bn";
  if (timeZone === "Asia/Kolkata" || timeZone === "Asia/Calcutta") return "hi";
  return "all";
}

/**
 * Resolve the starting preference: a saved choice always wins
 * (saved "all" stays All — auto-detect must not override Mark);
 * only a viewer with nothing saved gets auto-detected.
 */
export function resolveContentPref(
  saved: string | null | undefined,
  languages: readonly string[] | undefined,
  timeZone: string | undefined
): DetectedContentPref {
  if (saved === "all" || isContentLang(saved)) return saved;
  return detectContentPref(languages, timeZone);
}
