import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth/crypto";
import { sessionCookieOptions } from "@/lib/auth/session-cookie";

export async function POST() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  return Response.json({ ok: true });
}
