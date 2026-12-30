import { NextResponse } from "next/server";
import { checkAdminPassword } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Admin password check (timing-safe). Password from ADMIN_PASSWORD env;
 *  local-dev default only outside production. */
export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!checkAdminPassword(String(password ?? ""))) {
    return NextResponse.json({ error: "wrong password" }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
