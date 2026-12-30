import { NextResponse } from "next/server";
import { checkAdmin } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Admin password check. Password comes from ADMIN_PASSWORD env var
 *  (local-test default documented in README — change before public launch). */
export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  const expected = process.env.ADMIN_PASSWORD || "premkotha-admin";
  if (password !== expected) {
    return NextResponse.json({ error: "wrong password" }, { status: 401 });
  }
  void checkAdmin;
  return NextResponse.json({ ok: true });
}
