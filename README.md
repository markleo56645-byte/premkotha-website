# PremKotha (প্রেমকথা) — Website v1

বাংলা ও হিন্দি ছোট ড্রামার ওয়েবসাইট। Byte Dynamics-এর তৈরি।
Bengali + Hindi short-drama website by Byte Dynamics. Built the way real
drama websites are built, in PremKotha's own original design.

## কী দিয়ে তৈরি / Tech stack

- **সামনে / Front end:** Next.js (React) + TypeScript — হোম feed, swipe, প্লেয়ার
- **পেছনে / Server:** Node.js (Next.js API routes) — login/coin/VIP হিসাব, unlock যাচাই server-এই হয়
- **তথ্য / Database:** v1-এ JSON store (`data/db.json`, নিজে থেকে seed হয়); production-এ PostgreSQL — schema তৈরি আছে `db/schema.sql`-এ, `DATABASE_URL` বসালেই যুক্ত করা যাবে
- **ভিডিও / Video:** HLS-ready player (hls.js) + MP4 fallback। ভিডিও ফাইল আলাদা storage/CDN-এ থাকবে, database-এ শুধু URL
- **Admin panel:** `/admin` — সিরিজ/পর্ব যোগ, ফ্রি পর্ব, publish/unpublish, bKash/Nagad payment অনুমোদন
- পরে Android অ্যাপ (Kotlin native + ExoPlayer) একই API ব্যবহার করবে, তাই account/coin/VIP দুটোতেই এক থাকবে

## পর্দাগুলো / Screens

Splash → হোম feed (Following | For You, ডান icon সারি, swipe) → খুঁজুন/Discover
(search, বাংলা|हिन्दी, VIP banner, chips, আজকের জনপ্রিয়, নতুন এসেছে) →
সিরিজ sheet (পর্ব range, FREE/lock/coin grid) → প্লেয়ার (বাংলা+হিন্দি subtitle,
পর্বসমূহ, progress, আগের/পরের পর্ব) → পুরস্কার (check-in, বিজ্ঞাপনে coin,
coin প্যাক, VIP, bKash/Nagad) → প্রোফাইল (অতিথি, coin, VIP, যেখানে থেমেছিলেন,
আমার তালিকা, ভাষা)। কম্পিউটারে মাঝখানে ফোনের মাপের পর্দা, পাশে পরিচিতি।
সিরিজের Google-খোঁজা পাতা: `/series/<id>`।

নিয়ম: প্রথম ৫ পর্ব ফ্রি, পরে বিজ্ঞাপন দেখে / coin দিয়ে / VIP নিয়ে খুলতে হয়।
তালাবদ্ধ পর্বের ভিডিও URL server থেকে পাঠানোই হয় না — unlock হলেই আসে।

## নিজের কম্পিউটারে চালানো / Run locally

```bash
npm install
npm run dev        # http://localhost:3000
# অথবা production build:
npm run build && npm run start
```

Admin panel: http://localhost:3000/admin
Local test password: `premkotha-admin` (env `ADMIN_PASSWORD` দিয়ে বদলানো যায় —
**public করার আগে অবশ্যই বদলাতে হবে**).

## GitHub-এ তোলা / Upload to GitHub

1. GitHub-এ নতুন repository বানান, নাম দিন `premkotha-website` (Public বা Private — নিজের পছন্দ)।
2. এই folder-এর সব ফাইল repository-তে upload করুন
   (`node_modules`, `.next`, `data/db.json` বাদ — `.gitignore`-এ দেওয়া আছে)।
   Zip ফাইল থেকে বের করে GitHub-এর "uploading an existing file" দিয়েও তোলা যায়,
   অথবা কম্পিউটারে git থাকলে:
   ```bash
   git init && git add . && git commit -m "PremKotha website v1"
   git branch -M main
   git remote add origin https://github.com/<your-username>/premkotha-website.git
   git push -u origin main
   ```

## Render-এ deploy / Deploy on Render

সবচেয়ে সহজ (Blueprint): Render dashboard → **New → Blueprint** →
GitHub repository বেছে নিন। `render.yaml` নিজে থেকে web service বানিয়ে দেবে
(free plan, `ADMIN_PASSWORD` নিজে থেকে তৈরি হবে — Render-এর Environment
পাতায় গিয়ে দেখে নিন, admin panel-এ ঢুকতে ওই password লাগবে)।

হাতে করে করলে: **New → Web Service** → repository বেছে নিন →
Build command: `npm install && npm run build` →
Start command: `npm run start` → Environment-এ `ADMIN_PASSWORD` যোগ করুন →
**Create Web Service**। কয়েক মিনিটে `https://premkotha-website.onrender.com`
ধরনের link পাবেন।

খেয়াল রাখুন: Render free plan-এ server ঘুমিয়ে পড়ে (প্রথমবার খুলতে
৩০–৬০ সেকেন্ড লাগতে পারে) আর ফাইল স্থায়ী নয় — admin-এ করা বদল
redeploy/restart-এ মুছে যেতে পারে। আসল দর্শক আসার আগে PostgreSQL
database যুক্ত করতে হবে (নিচে দেখুন)।

## Environment variables

| নাম | কাজ |
|---|---|
| `ADMIN_PASSWORD` | Admin panel-এর password (অবশ্যই বদলান) |
| `DATABASE_URL` | PostgreSQL connection string (production-এর জন্য, এখন খালি রাখা যায়) |
| `VIDEO_CDN_BASE` | ভিডিও storage/CDN-এর base URL (পরে) |
| `PORT` | Render নিজে দেয়; local-এ default 3000 |

## যা এখন নমুনা/placeholder (সত্যি কথা) / What is placeholder

- **সিরিজের নাম/হুক:** PremKotha-র জন্য লেখা নমুনা নাম (৪টা বাংলা + ৪টা হিন্দি)।
- **Poster:** রঙের gradient, আসল poster নয়।
- **ভিডিও:** player পরীক্ষার জন্য খোলা test/sample stream (Mux test HLS +
  Google sample MP4)। এগুলো PremKotha-র ড্রামা নয়। আসল পর্ব admin panel
  দিয়ে নিজের AI ড্রামা / license করা ড্রামার URL বসিয়ে যোগ করতে হবে।
  অন্য প্ল্যাটফর্মের ড্রামা download করে তোলা যাবে না।
- **দাম:** VIP ৳৯৯/মাস, coin প্যাক ৳৪৯/৳১৯৯/৳৩৯৯ — সব **নমুনা দাম**,
  Mark এখনো আসল দাম ঠিক করেননি।
- **Payment:** আসল gateway নেই। দর্শক bKash/Nagad-এ টাকা পাঠিয়ে
  নম্বর + TrxID জমা দেয়, Mark admin panel থেকে approve করলে coin/VIP চালু হয়।
- **বিজ্ঞাপন:** নমুনা (৫ সেকেন্ডের গণনা)। আসল বিজ্ঞাপনে AdMob যুক্ত হবে।
- **Login:** এখন অতিথি/sample user একজনই। আসল account (মোবাইল/Google) পরে।
- **Database:** JSON ফাইল; Render free-তে স্থায়ী নয়।

## পরের ধাপ / Next steps

1. GitHub-এ তুলে Render-এ deploy করে ফোনে পরীক্ষা (Mark-এর যাচাই)।
2. আসল ড্রামা: নিজের AI সিরিজের পর্ব video storage/CDN-এ (সবচেয়ে কম খরচেরটা
   আগে) তুলে admin panel দিয়ে যোগ করা; আসল poster বসানো।
3. PostgreSQL database যুক্ত করা (`db/schema.sql` তৈরি; `DATABASE_URL` বসিয়ে
   `src/lib/store.ts`-এর data layer বদলাতে হবে)।
4. আসল login (মোবাইল OTP/Google), আসল দাম, bKash/Nagad নম্বর বসানো।
5. নিজের domain কেনার আগে PremKotha নামের শেষ যাচাই (domain/trademark/Play Store)।
6. Android অ্যাপ: Kotlin native + Jetpack Compose + ExoPlayer, একই API/server।
