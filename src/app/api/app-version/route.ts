import { NextResponse } from "next/server";
import { readDb } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Latest Android app version, for the in-app update notice. */
export async function GET() {
  const db = await readDb();
  const s = db.settings;
  return NextResponse.json({
    versionCode: Number(process.env.APP_VERSION_CODE) || s.appVersionCode || 7,
    versionName: process.env.APP_VERSION_NAME || s.appVersionName || "7.0",
    downloadUrl: process.env.APP_DOWNLOAD_URL || s.appDownloadUrl || "",
  });
}
