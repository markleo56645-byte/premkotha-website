## v57 (2027-01-02)

- drama20 "বিষের ফাঁদ থেকে বাঁচানো মেয়েটির প্রেমে CEO" (42 episodes, Bangla, first 5 free, coin 20) added newest-first; poster/free via ImageKit (?v=57), unlocked via Gcore signed, locked withheld.

## v56 (2027-01-02)
Coin/VIP-unlocked episodes use Gcore signed CDN URLs (origin: private B2 bucket) when GCORE_CDN_DOMAIN + GCORE_TOKEN_KEY env are set; fallback v54 media proxy. Free episodes/posters stay ImageKit, locked URLs withheld.

# PremKotha — Website v10 (English UI, reference arrangement)

**What changed in v10** (arrangement/order follows Mark's reference
video exactly; original PremKotha name/colors/logo — near-black,
pink-red, gold VIP/coin; no reference-app branding/assets/posters;
**ALL UI text is English**, series titles stay in their catalogue
language, default content = All):

- **Black splash** with the PremKotha logo centered, then a
  **notification permission sheet** (bell, benefits list,
  Allow / Maybe Later) shown once; Allow requests the real browser
  permission and the one-time coin is granted only if granted.
- **Discover** landing: top bar (logo left, search, bell, coin pill
  right); sub-tabs **Popular / Top Rank / New / Bangla / Hindi**;
  big **banner carousel** with dots, view count top-left, genre at
  the bottom; **Popular Shows** 3-column poster grid with view
  counts and genre under the title; category grids below.
- **Top Rank:** Daily / Weekly / Monthly / Categories chips,
  numbered posters **1–6**, then a **Best of Drama** row.
  Categories shows the genre grids. **New Releases** grid;
  Bangla/Hindi tabs show that language's banner + grid.
- **For You** full-screen feed: Watch Now pill, title, description
  with More/Less, right rail heart+count / Comment / List /
  bookmark+count / Share. Like/save counts are real counters
  (start at 0, adjusted on toggle). Comments open an honest
  empty-state sheet (no comment backend yet).
- **Rewards:** **Wallet | Rewards** tabs, big coin balance,
  **Earned Coins** (real total of reward grants), daily streak
  flame **Day 1–7 = 20/40/60/80/100/150/250** with Claim,
  **Daily Rewards** (rewarded-ad / watch-episode / check-in tasks),
  **One-Time Rewards** (notifications coin, share, community/follow
  — community/follow are "Coming soon" until Mark gives real links).
  Wallet tab keeps VIP, coin packs and bKash/Nagad payment.
  Check-in ladder migrated in settings normalization: untouched old
  defaults become 20..250; admin-edited values are kept.
- **My Shows:** Currently Watching / Saved / Completed tabs +
  **Recommended for You** grid.
- **Profile:** "Hi there" + Login, My Wallet, Buy Coins,
  Auto-unlock toggle, Content Language (All/Bangla/Hindi),
  More Options (Notifications, Privacy), Social
  (Community / Follow Us / Share), version banner (11.0.0).
- **Notifications:** empty state. **Search:** back + rounded search
  + All/Bangla/Hindi/Drama/Mystery chips + poster grid.
- Bottom 5 tabs: **Discover / For You / Rewards / My Shows /
  Profile**. Admin, Privacy and series pages are English too.
- Backend unchanged: login/Google, payment, unlock, AdSense hooks,
  Nagad, check-in logic. Service worker **v11**
  (`premkotha-v11`), version **11.0.0** (package, `/api/health`,
  SW register bumped together). Screenshots: `screenshots-v11/`.
- **Tap-to-toggle video UI (v11):** in For You and the Player, one tap
  on the video fades every option away (rail, title, Watch Now, top/bottom
  bars, subtitles) leaving only the full-screen video; tap again and the
  options return. No website name/logo over the video. Buttons stay
  clickable, swipes do not toggle, double-tap play/pause in the Player.

---

## v9 (previous)

**v9-তে যা বদলালো / What changed in v9** (reference-style arrangement,
original PremKotha name/colors/logo — near-black, pink-red, gold VIP/coin):

- **৫টা bottom tab:** খুঁজুন (Discover) | তোমার জন্য (For You feed) |
  পুরস্কার (Rewards) | আমার শো (My Shows) | প্রোফাইল (Profile)।
  সাইট খোলে Discover-এ; feed এক tap দূরে। Following|For You toggle
  feed-এর ভেতরেই।
- **Top bar (সব main tab-এ):** PremKotha logo, search, bell
  (notifications), coin pill (tap করলে Rewards)।
- **Discover:** Popular / Top Rank / New sub-tab + বাংলা|हिन्दी toggle,
  বড় featured banner (play বোতামসহ), poster row (এখন জনপ্রিয় / নতুন
  এসেছে / শীর্ষে থাকা) — poster-এ আসল view count।
- **Top Rank:** আজ / এই সপ্তাহ / এই মাস toggle, নম্বরসহ ranked list
  (প্রথম ৩ সোনালি)। View আসলেই গোনা হয় — episode player খুললেই
  count বাড়ে, Dhaka দিন অনুযায়ী bucket; বানানো সংখ্যা নেই, শুরুতে ০।
- **Rewards:** প্রতিদিন বাড়তে থাকা check-in coin (দিন ১–৭:
  ৫/১০/১৫/২০/২৫/৩০/৫০, admin থেকে বদলানো যায়), বিজ্ঞাপনে coin
  (দিনে সর্বোচ্চ ১০ বার), নোটিফিকেশন চালু করলে একবারের coin
  (আসল permission পেলেই; admin-এ পরিমাণ বদলানো যায়), VIP card,
  coin pack, bKash/Nagad payment আগের মতোই।
- **আমার শো:** যেখানে থেমেছিলেন (progressসহ) / সংরক্ষিত / শেষ করা।
- **Profile:** wallet (coin + VIP), coin কিনুন, Auto-unlock toggle
  (চালু থাকলে coin থাকা অবস্থায় তালাবদ্ধ পর্ব নিজে খুলে যাবে —
  server-এও যাচাই হয়, default বন্ধ), ভাষা, login/logout, privacy।
- **Search:** নাম/ধরন দিয়ে খোঁজা (দুই ভাষার নামেই), জনপ্রিয় ড্রামার
  shortcut। **Notifications:** নতুন সিরিজ + আজকের check-in — আসল
  catalogue/state থেকে, বানানো খবর নেই।
- Backend আগের নিয়মেই: প্রথম ৫ পর্ব ফ্রি, তালাবদ্ধ পর্বের URL API
  পাঠায় না, coin/VIP/বিজ্ঞাপন unlock, email+Google login, Nagad
  payment, AdSense hook, admin panel। নতুন field সব পুরনো Neon
  database-এর JSONB-র ভেতরেই — আলাদা migration লাগে না।
- Service worker v9, version 9.0.0 (`/api/health`-এও)।

---

বাংলা ও হিন্দি ছোট ড্রামার ওয়েবসাইট। Byte Dynamics-এর তৈরি।
Bengali + Hindi short-drama website by Byte Dynamics, built the way real
drama websites are built, in PremKotha's own original design.

**v2-তে যা আসল হলো / What became real in v2**

- **আসল poster:** ৮ সিরিজেরই original AI poster artwork
  (`public/posters/<id>.jpg`, ছবিতে লেখা নেই — নাম UI-তে বসে)।
- **আসল database:** PostgreSQL (`DATABASE_URL` থাকলে)। টেবিল নিজে তৈরি
  হয়, catalogue/settings নিজে seed হয়। Account, guest, session, payment,
  সিরিজ/পর্ব, দাম — সব স্থায়ী। JSON store এখন শুধু local পরীক্ষার জন্য।
- **আসল login:** ইমেইল + password account (scrypt hash, session cookie),
  অতিথি হিসেবেও দেখা যায়; অতিথির coin/progress account খুললে সাথে যায়।
  Google sign-in-এর কোড তৈরি — Mark-এর Google OAuth key বসালেই চালু।
- **আসল বিজ্ঞাপনের hook:** AdSense rewarded কোড তৈরি
  (`NEXT_PUBLIC_ADSENSE_CLIENT` বসালে আসল বিজ্ঞাপন চলবে)। Google site/domain
  approve করলে আয় শুরু। ততদিন স্পষ্ট লেখা নমুনা গণনা চলে।
- **আসল দাম, admin থেকে বদলানো যায়:** VIP ৳৯৯/মাস, coin প্যাক
  ৳৪৯/৳১৯৯/৳৩৯৯ launch দাম — admin panel থেকে যেকোনো সময় বদলানো যায়।
  bKash/Nagad নম্বরও admin-এ Mark নিজে বসাবেন (কোডে কোনো নম্বর নেই);
  নম্বর বসালে দর্শক সেই নম্বর দেখে টাকা পাঠিয়ে TrxID জমা দেবে।
- **Admin panel বড় হলো:** দাম/নম্বর settings, poster URL বা ছবি upload,
  প্রতিটা পর্বের ভিডিও URL বসানো, payment approve (সেই দর্শকের account-এই
  coin/VIP যায়), account/guest সংখ্যা।
- **Design polish:** poster-ভিত্তিক feed/card/banner, loading skeleton,
  খালি অবস্থার বার্তা, মসৃণ sheet।

## কী দিয়ে তৈরি / Tech stack

- **Front end:** Next.js (React) + TypeScript
- **Server:** Node.js (Next.js API routes) — unlock যাচাই server-এই হয়;
  তালাবদ্ধ পর্বের ভিডিও URL unlock না হলে পাঠানোই হয় না
- **Database:** PostgreSQL (`pg`), schema `db/schema.sql`; Android অ্যাপ
  (Kotlin) পরে একই API ব্যবহার করবে
- **ভিডিও:** HLS player (hls.js) + MP4 fallback; ফাইল আলাদা storage/CDN-এ,
  database-এ শুধু URL (admin দিয়ে বসানো)
- **Admin:** `/admin`, password `ADMIN_PASSWORD` env থেকে

নিয়ম: প্রথম ৫ পর্ব ফ্রি, পরে বিজ্ঞাপন / coin / VIP। বাংলা + हिन्दी।

## Render-এ deploy / Deploy on Render

Blueprint sync করলেই হবে: Render dashboard → Blueprint `premkotha-website`
→ **Sync** (বা নতুন করে New → Blueprint → repo)। `render.yaml` web service-এর
সাথে **free PostgreSQL database `premkotha-db`** বানিয়ে `DATABASE_URL`
নিজে যুক্ত করে দেবে। `ADMIN_PASSWORD` আগেরটাই থাকবে (Environment পাতায়)।

⚠️ **Free Postgres-এর সীমা (Render docs, 2026-12-30 যাচাই):** ১ GB জায়গা,
এক workspace-এ একটাই free database, backup নেই, আর **তৈরির ৩০ দিন পর
মেয়াদ শেষ** — তারপর ১৪ দিনের মধ্যে paid plan-এ upgrade না করলে database
তথ্যসহ মুছে যাবে। তাই ৩০ দিন শেষ হওয়ার আগেই হয় database upgrade করতে
হবে, নয়তো `DATABASE_URL` অন্য Postgres host-এ সরাতে হবে। Render ইমেইলে
আগে জানিয়ে দেয়। (যদি workspace-এ আগেই অন্য free database থাকে, নতুনটা
তৈরি হবে না — তখন সেই database-এর connection string হাতে বসাতে হবে।)

Free web service ঘুমিয়ে পড়ে — প্রথমবার খুলতে ৩০–৬০ সেকেন্ড লাগতে পারে।

## Mark-এর বসানোর জিনিস / Things Mark sets

1. **bKash/Nagad নম্বর:** `/admin` → "দাম ও payment নম্বর" → নিজের নম্বর
   বসিয়ে সেভ। দাম বদলাতে চাইলে ওখানেই।
2. **Google login চালু করতে:** Google Cloud Console → APIs & Services →
   Credentials → Create OAuth client ID (Web application) → Authorized
   redirect URI: `https://premkotha-website.onrender.com/api/auth/google/callback`
   (নিজের domain হলে সেই domain) → Client ID + Secret Render-এর
   Environment-এ `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` হিসেবে বসান।
3. **বিজ্ঞাপন চালু করতে:** AdSense account খুলে site যোগ করে Google-এর
   approval নিন (নিজের domain থাকলে সহজ হয়) → publisher ID
   (`ca-pub-…`) Render Environment-এ `NEXT_PUBLIC_ADSENSE_CLIENT` আর ad
   unit-এর slot `NEXT_PUBLIC_ADSENSE_REWARDED_SLOT` বসিয়ে redeploy করুন
   (`NEXT_PUBLIC_` মান build-এর সময় বসে)। Approval-এর আগে আয় হবে না।
4. **আসল ড্রামা:** পর্বের ভিডিও video storage/CDN-এ তুলে `/admin` →
   সিরিজের "Poster/পর্ব" → প্রতিটা পর্বের URL বসান। Seed-এর test stream
   শুধু player পরীক্ষার জন্য; আসল পর্ব বসালে ওগুলো বদলে যাবে। অন্য
   প্ল্যাটফর্মের ড্রামা download করে তোলা যাবে না।
5. **নিজের domain:** কেনার আগে PremKotha নামের শেষ যাচাই
   (domain/trademark/Play Store), তারপর Render-এ custom domain যোগ।

## নিজের কম্পিউটারে চালানো / Run locally

```bash
npm install
npm run dev        # http://localhost:3000  (DATABASE_URL না থাকলে JSON store)
npm run build && npm run start
```

Admin: http://localhost:3000/admin — local password `premkotha-admin`
(`ADMIN_PASSWORD` দিয়ে বদলানো যায়; public-এ অবশ্যই বদলাতে হবে)।

## Environment variables

| নাম | কাজ |
|---|---|
| `ADMIN_PASSWORD` | Admin panel password |
| `DATABASE_URL` | PostgreSQL (Render Blueprint নিজে বসায়) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google sign-in |
| `NEXT_PUBLIC_ADSENSE_CLIENT` / `NEXT_PUBLIC_ADSENSE_REWARDED_SLOT` | AdSense বিজ্ঞাপন |
| `VIDEO_CDN_BASE` | ভিডিও CDN base (ঐচ্ছিক) |
| `PORT` | Render নিজে দেয় |

## v3 — বড় ড্রামা সাইটের মান (ফ্রি অংশ) / Big-site standard, free parts

Mark-এর নির্দেশে (2026-12-30) ওয়েবসাইটকে আসল বড় ড্রামা সাইটের
প্রযুক্তি-মানে তোলা হলো, যা ফ্রি-তে করা যায় সবটুকু:

- **গতি:** gzip/brotli compression, poster/icon-এ ১ বছরের immutable
  cache header, ছবির AVIF/WebP + ফোন-মাপের variant সেটিং, AdSense/CDN-এ
  preconnect, player (hls.js) ও rewarded-ad code-split — প্রথম পাতা হালকা।
- **ভিডিও CDN-প্রস্তুত:** পর্বের URL আপেক্ষিক পথ (`b1/ep-01.m3u8`) রাখলেই
  `VIDEO_CDN_BASE` থেকে চলবে। `VIDEO_CDN_SIGNING_KEY` বসালে দর্শককে
  দেওয়া CDN link স্বাক্ষরিত ও স্বল্পমেয়াদি হয় (BunnyCDN token auth);
  তালাবদ্ধ পর্বের URL unlock-এর আগে পাঠানোই হয় না — আগের নিয়মই আছে।
- **Database:** catalogue/session/payment query-তে index, connection
  pool tuning (`DATABASE_POOL_MAX`, default 10), আর write এখন শুধু
  বদলানো row-ই লেখে (coin unlock-এ পুরো database আর লেখা হয় না)।
- **PWA:** ফোনে "Install app" করা যায় — manifest + আসল icon (192/512/
  maskable), service worker offline shell ও poster cache। `/api` ও
  `/admin` কখনো cache হয় না, login/coin/VIP সবসময় live।
- **Health check:** `GET /api/health` — server + database অবস্থা
  (Render/monitoring-এর জন্য, কোনো গোপন তথ্য নেই)।

### ভিডিও storage/CDN চালু করা (যখন আসল পর্ব আসবে)

দুটো ভালো পথ, দুটোতেই প্রথমে account খুলতে হবে (Mark-এর সিদ্ধান্তে):

1. **Cloudflare R2 + Cloudflare CDN:** R2 bucket-এ পর্ব (.m3u8 + .ts বা
   .mp4) তুলুন, bucket-এ custom domain/public access যুক্ত করুন, সেই
   ঠিকানা Render Environment-এ `VIDEO_CDN_BASE` বসান। R2-তে egress
   (download) ফি নেই; storage ফ্রি সীমা পেরোলে টাকা লাগে।
2. **BunnyCDN (Bunny Stream/Storage):** pull zone বানিয়ে ফাইল তুলুন,
   `VIDEO_CDN_BASE=https://<zone>.b-cdn.net` বসান। Token Authentication
   চালু করলে pull-zone-এর token key `VIDEO_CDN_SIGNING_KEY`-তে বসান —
   VIP link স্বাক্ষরিত হবে। HLS segment-এর জন্য directory token চালু
   রাখুন। Bunny ব্যবহার অনুযায়ী টাকা নেয় (সস্তা, কিন্তু ফ্রি নয়)।

### যা এখনো টাকা/domain ছাড়া হবে না (সৎ তালিকা)

- **বড়/সবসময়-জাগা server:** Render free ঘুমিয়ে পড়ে (প্রথম খুলতে
  দেরি)। Paid plan-এ ঘুম বন্ধ + বেশি শক্তি — টাকা লাগবে।
- **নিজের domain** (premkotha.com): কেনা বাকি, Mark পরে কিনবেন বলেছেন।
- **CDN account ও ভিডিও storage:** উপরের R2/Bunny account + সীমা
  পেরোলে খরচ। কোড তৈরি, শুধু account/key বসানো বাকি।
- **আসল ড্রামা পর্ব:** আলাদা chat-এ তৈরি হচ্ছে; এলে admin দিয়ে URL
  বসালেই চলবে।

## v8 — আসল short-drama app look / Visual redesign

- Near-black content-first design: feed-এ minimal overlay (circle ছাড়া rail
  icon), glassy badge/chip, poster-এর নিচে শুধু title (duplicate নেই),
  ranked poster-এ gold-outline নম্বর, banner-এ play বোতাম।
- Discover/rewards/VIP/profile/sheet/player/splash/bottom tabs — সব পর্দায়
  ছোট, premium typography ও spacing; VIP gold card, continue-watching
  progress bar। Feature/logic অপরিবর্তিত।
- Service worker v8 (`premkotha-v8`)।

## v7 — পুরো ওয়েবসাইট audit + update / Full audit update

- সব পর্দা (splash, home feed, discover/search, series sheet, player, unlock,
  rewards/check-in/coin/VIP/payment, profile/login/register/Google, admin,
  privacy, SEO series page, install banner) ফোনের 360/390/430px মাপে যাচাই।
- Following খালি থাকলে সঠিক empty state; feed-এ শুধু চলমান slide-এর video লোড হয়।
- Player: video error + retry, seek slider + সময়, শব্দ on/off, ভুল auto-next বন্ধ।
- Payment: মোবাইল নম্বর/TrxID যাচাই, VIP বেছে নিলে payment অংশে নিয়ে যায়,
  যে মাধ্যমে নম্বর বসানো আছে সেটাই আগে বেছে থাকে।
- Check-in বাংলাদেশের তারিখে; বিজ্ঞাপন-coin দিনে সর্বোচ্চ ১০ বার।
- Google login-এ state যাচাই + verified email; admin password production-এ
  শুধু ADMIN_PASSWORD env থেকে (কোনো default নেই)।
- ভাষা পছন্দ মনে থাকে; load ব্যর্থ হলে retry বোতাম; sheet-এ বন্ধ বোতাম;
  বড় tap target ও keyboard focus দেখা যায়।
- Service worker v8 (`premkotha-v8`) — layout বদলালে VERSION ও SW_VERSION
  একসঙ্গে বাড়াতে হবে।


v12: no text overlay inside video area (For You + Player); icon options only, tap toggles icons.
v13: Watch Now pill restored bottom-left in For You; no title/description text over video, icon rail right, tap toggles all options. Version/SW 13.0.0 / premkotha-v13.
v14: normal real-app density — smaller logo/wordmark/top bar, small sub-tab chips, tighter poster grid/titles, small bottom-tab icons/labels, small rail icons and Watch Now; reference arrangement kept (splash black logo center, Discover logo left + search/bell/coin right, Popular/Top Rank/New sub-tabs, banner dots, Popular Shows 3-col grid, 5 bottom tabs, For You icons right + Watch Now, tap-toggle, no text in video except Watch Now). Version/SW 14.0.0 / premkotha-v14.

v15: For You feed snap settle — each slide exactly feed height, mandatory snap-stop, no overscroll bounce, scroll-end correction to exact slide. Version/SW 15.0.0 / premkotha-v15.

v16: Content Language options like real drama apps — All, English, Bangla, Hindi, Chinese, Korean, Tamil, Telugu, Urdu (English labels, default All, remembered on the device). Discover, For You, Search and My Shows Recommended follow the pick; a language with no dramas yet shows an honest "No … dramas yet" state with a Show All Languages button. Profile has a checkmark language list; admin series language dropdown has all options for tagging future content. Version/SW 16.0.0 / premkotha-v16.

## v52 Backblaze B2 storage (2027-01-02)
Episodes/posters live in private B2 bucket `premkotha-media`
(endpoint s3.us-east-005.backblazeb2.com); stored values are
`b2:premkotha/dramaN/epNNN.mp4` keys, viewers get SigV4 presigned
GET URLs (6h). Render env required: `B2_KEY_ID`,
`B2_APPLICATION_KEY`. Optional: `B2_BUCKET`, `B2_ENDPOINT`,
`B2_REGION`, `B2_SIGNED_TTL`. Admin Upload Video presigns PUTs
via `POST /api/admin/upload-presign` (admin password auth).

## v53 cleanup (2027-01-02)
Temporary one-time migration upload endpoint removed after the
970-file B2 upload was verified. Version/SW 53.0.0 / premkotha-v53.

## v54 media proxy cache (2027-01-02)
B2 free Class B cap (2,500 downloads/day) was exceeded, so viewers
now get same-site signed `/api/media/<key>?exp=&sig=` URLs (HMAC with
`B2_APPLICATION_KEY`, 6h expiry, no new env). The server fetches each
file from B2 once, caches it in `/tmp/premkotha-cache` (~1.5GB cap,
oldest-first eviction) and serves Range/seek from cache. Locked
episode URLs still withheld. Version/SW 54.0.0 / premkotha-v54.

## v55 ImageKit free delivery (2027-01-02)
Posters and free episodes (first 5 per series) are served from
ImageKit's public CDN `https://ik.imagekit.io/soooc9gvb/<b2-key>?v=55`
(external origin = the same B2 bucket), so the most-watched files
skip the B2 Class B cap and the Render proxy. Locked episode URLs
are still withheld; coin/VIP-unlocked episodes keep the v54 signed
media-proxy URL. Version/SW 55.0.0 / premkotha-v55.
