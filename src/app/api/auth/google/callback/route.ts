import { NextResponse } from "next/server";
import crypto from "crypto";
import { readDb, writeDb, resolveActor, startSession, googleEnabled, parseCookies } from "@/lib/store";
import { newUserState, grantWelcomeCoins } from "@/lib/seed";

export const dynamic = "force-dynamic";

/** Google OAuth callback: exchange code, fetch profile, create/link account. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = process.env.APP_URL || process.env.SITE_URL || url.origin;
  const code = url.searchParams.get("code");
  const stateOk = !!url.searchParams.get("state") &&
    url.searchParams.get("state") === parseCookies(req)["pk_oauth_state"];
  if (!googleEnabled() || !code || !stateOk) {
    return NextResponse.redirect(`${origin}/?tab=profile&auth=google-failed`);
  }
  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    const token = await tokenRes.json();
    if (!token.access_token) throw new Error("no access token");
    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    const profile = await profileRes.json();
    const email = String(profile.email ?? "").toLowerCase();
    const sub = String(profile.sub ?? "");
    if (!email || !sub || profile.email_verified === false) throw new Error("no profile");

    const db = await readDb();
    const actor = resolveActor(db, req);
    let account =
      db.accounts.find((a) => a.googleSub === sub) ??
      db.accounts.find((a) => a.email === email);
    if (!account) {
      const name = String(profile.name ?? email.split("@")[0]).slice(0, 60);
      const state = actor.kind === "guest" ? actor.state : newUserState(name);
      state.name = name;
      grantWelcomeCoins(state); // v46: +100 once, new account only
      account = {
        id: `acc-${crypto.randomUUID()}`,
        email, name, googleSub: sub,
        createdAt: new Date().toISOString(), state,
      };
      db.accounts.push(account);
      if (actor.kind === "guest") delete db.guests[actor.id];
      for (const p of db.payments) if (p.ownerId === actor.ownerId) p.ownerId = account.id;
    } else if (!account.googleSub) {
      account.googleSub = sub;
    }
    const cookie = startSession(db, account.id);
    await writeDb(db);
    const res = NextResponse.redirect(`${origin}/?tab=profile&auth=ok`);
    res.headers.append("Set-Cookie", cookie);
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/?tab=profile&auth=google-failed`);
  }
}
