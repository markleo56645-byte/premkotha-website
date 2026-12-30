import { NextResponse } from "next/server";
import { googleEnabled } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Google sign-in start. Activates when GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET
 * are set (Mark creates them in Google Cloud Console — steps in README).
 * Redirect URI to register: <site>/api/auth/google/callback
 */
export async function GET(req: Request) {
  const origin = process.env.APP_URL || process.env.SITE_URL || new URL(req.url).origin;
  if (!googleEnabled()) {
    return NextResponse.redirect(`${origin}/?tab=profile&auth=google-not-configured`);
  }
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
  });
  return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}
