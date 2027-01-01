import type { Lang } from "./types";

/**
 * v10: ALL UI text is English (Mark's correction). Series titles, hooks
 * and subtitles stay in their catalogue language (Bangla/Hindi); only
 * the interface chrome is English. `lang` now only selects catalogue
 * content, never UI strings.
 */
export const t = {
  en: {
    following: "Following", forYou: "For You",
    home: "Home", discover: "Discover", rewards: "Rewards", profile: "Profile",
    myShows: "My Shows", popular: "Popular", topRank: "Top Rank", newTab: "New",
    bangla: "Bangla", hindi: "Hindi", all: "All",
    popularNow: "Popular Shows", popularShows: "Popular Shows",
    newReleases: "New Releases", topRanked: "Top Ranked",
    bestOfDrama: "Best of Drama", categories: "Categories",
    daily: "Daily", weekly: "Weekly", monthly: "Monthly",
    views: "views", notifications: "Notifications",
    notifNewSeries: "New series is here", notifCheckin: "Today's check-in coins are waiting",
    notifCheckinSub: "Claim them from the Rewards tab",
    notifEmpty: "No notifications yet",
    notifEmptySub: "New episodes, coin rewards and updates will show up here.",
    savedList: "Saved", finished: "Completed",
    currentlyWatching: "Currently Watching", completed: "Completed",
    recommended: "Recommended for You",
    emptySaved: "Nothing saved yet — tap the bookmark on a drama you like.",
    emptyFinished: "No completed series yet — finish a series and it will appear here.",
    wallet: "My Wallet", buyCoins: "Buy Coins",
    autoUnlock: "Auto-unlock", autoUnlockSub: "Locked episodes open automatically when you have coins",
    autoUnlocked: "Auto-unlock: episode opened",
    notifCoinTitle: "Turn on notifications",
    notifCoinSub: "Get new-episode alerts, plus a one-time coin bonus",
    notifEnable: "Enable Notifications", notifClaimed: "Notification coins claimed ✓",
    notifDenied: "Notifications are blocked — enable them in your browser settings to get the coins",
    notifUnsupported: "Notifications are not supported in this browser — no coins granted",
    allow: "Allow", maybeLater: "Maybe Later",
    notifSheetTitle: "Never miss a new episode",
    notifBenefit1: "New episode alerts for your favourite dramas",
    notifBenefit2: "Daily check-in coin reminders",
    notifBenefit3: "Exclusive new drama updates, first",
    adCoinLeft: "left today:", adCoinTimes: "more times",
    searchHint: "Search by title or genre", popularSearches: "Popular Searches",
    watchFromStart: "Watch from the start", resume: "Continue where you left off",
    finishedBadge: "Completed ✓", episodesCount: "Episodes",
    search: "Search dramas…", free: "FREE", newEpisode: "New Episode",
    episode: "Episode", episodes: "Episodes", save: "Save", saved: "Saved",
    share: "Share", like: "Like", comment: "Comment", list: "List",
    more: "More", less: "Less",
    noComments: "No comments yet", noCommentsSub: "Be the first to share your thoughts on this drama.",
    popularToday: "Popular Today", newArrivals: "New Arrivals", seeAll: "See All ›",
    vipPremiere: "VIP Premiere", watchNow: "Watch Now",
    unlockTitle: "This episode is locked",
    unlockAd: "Watch an ad — unlock 3 episodes free",
    unlockCoin: "coins to unlock",
    unlockVip: "Get VIP — all episodes free",
    adWatching: "Ad playing…",
    checkin: "Daily Check-in", streak: "Daily Streak",
    checkinBtn: "Claim Today's Coins", checkedIn: "Claimed Today",
    claim: "Claim", claimed: "Claimed",
    day: "Day", watchAdCoin: "Watch an ad for coins",
    earnedCoins: "Earned Coins", coinBalance: "Coin Balance",
    dailyRewards: "Daily Rewards", oneTimeRewards: "One-Time Rewards",
    taskWatchAd: "Watch a rewarded ad", taskWatchAdSub: "Earn coins for every ad you finish",
    taskWatchEpisode: "Watch an episode", taskWatchEpisodeSub: "Pick a drama and start watching",
    taskCheckin: "Daily check-in", taskCheckinSub: "Come back every day for bigger rewards",
    taskNotifications: "Enable notifications", taskNotificationsSub: "One-time bonus for turning alerts on",
    taskShare: "Share PremKotha", taskShareSub: "Tell your friends about PremKotha",
    taskCommunity: "Join our community", taskCommunitySub: "Updates, polls and new drama news",
    taskFollow: "Follow PremKotha", taskFollowSub: "Follow us for new drama drops",
    go: "Go", watch: "Watch", shareBtn: "Share", join: "Join", follow: "Follow",
    comingSoon: "Coming soon",
    coinPacks: "Coin Packs", bonus: "Bonus",
    vipTitle: "PremKotha VIP", vipDesc: "Every episode of every series, ad-free",
    perMonth: "/month", buyVip: "Get VIP",
    payWith: "Pay with bKash / Nagad and enter your TrxID",
    phone: "Mobile number", trxId: "TrxID", submit: "Submit",
    paySent: "Thank you! Your coins/VIP will be activated after verification.",
    guest: "Guest Viewer", login: "Login", hiThere: "Hi there",
    loginNote: "Login to keep your coins, VIP and My Shows everywhere",
    myCoins: "My Coins", vipStatus: "VIP", vipOff: "VIP not active",
    continueWatching: "Currently Watching", myList: "My List",
    language: "Content Language", contentLanguage: "Content Language",
    settings: "Settings", moreOptions: "More Options",
    social: "Social", community: "Community", followUs: "Follow Us",
    version: "Version",
    notEnoughCoins: "Not enough coins — earn more on the Rewards tab",
    unlocked: "Episodes unlocked!",
    nextEpisode: "Next Episode", prevEpisode: "Previous Episode",
    tagline: "A new love story every day, a new twist in every episode",
    madeBy: "Made by Byte Dynamics",
    logout: "Logout", register: "Create Account", haveAccount: "Already have an account? Login",
    noAccount: "No account yet? Create one", yourName: "Your name", email: "Email",
    password: "Password (at least 6 characters)", googleLogin: "Continue with Google",
    googleSoon: "Google login is coming soon", authError: "Something went wrong — please try again",
    emailTaken: "An account with this email already exists — please login",
    wrongCred: "Wrong email or password", weakPass: "Password must be at least 6 characters",
    welcomeBack: "Welcome!", sendMoneyTo: "Send money to this number", copy: "Copy",
    copied: "Copied", numberNotSet: "Payment number is not set yet — coming soon",
    adFallback: "Ad setup pending — sample countdown for now",
    emptyList: "Nothing here yet — save a drama you like",
    emptySearch: "Nothing found — try another title",
    vipUntil: "VIP until", trxUsed: "This TrxID was already submitted",
    loadError: "Could not load — check your connection and try again", retry: "Try Again",
    emptyFollowing: "Nothing saved yet — saved dramas will appear here",
    emptyContinue: "You have not started watching yet — pick a drama from Discover",
    videoError: "Video could not play — please try again",
    fillPayment: "Enter both your mobile number and TrxID",
    invalidPhone: "Enter a valid mobile number (starts with 01, 11 digits)",
    invalidTrx: "Enter a valid TrxID",
    adCoinLimit: "Daily ad coins finished — come back tomorrow",
    vipSelected: "VIP selected — complete payment below and enter your TrxID",
    privacy: "Privacy Policy", close: "Close", back: "Back",
    linkCopied: "Link copied", googleFailed: "Google login failed — please try again",
    soundOn: "Sound on", soundOff: "Sound off",
    installTitle: "Add to Home Screen",
    installSub: "Runs full-screen, like an app",
    installBtn: "Add",
    installHint: "Tap “Add to Home screen / Install app” in your browser menu",
    banglaShows: "Bangla Shows", hindiShows: "Hindi Shows",
    showAllLanguages: "Show All Languages",
    noLanguageDramasSub: "New dramas in this language will appear here.",
    contentLanguageSub: "Choose the language of the dramas you see",
    drama: "Drama", mystery: "Mystery",
  },
} as const;

export type Strings = (typeof t)["en"];
/** UI strings are always English; lang only picks catalogue content. */
export const strings = (_lang?: Lang): Strings => t.en;

/** Numbers are always English digits in the UI. */
export function num(n: number, _lang?: Lang): string {
  return String(n);
}

/** Compact real view count: 950 -> 950, 12500 -> 12.5K, 2300000 -> 2.3M. */
export function fmtViews(n: number, _lang?: Lang): string {
  const v = Math.max(0, Math.floor(n || 0));
  if (v >= 1_000_000) return `${trimZero(v / 1_000_000)}M`;
  if (v >= 1_000) return `${trimZero(v / 1_000)}K`;
  return String(v);
}
function trimZero(x: number): string {
  const r = Math.round(x * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
