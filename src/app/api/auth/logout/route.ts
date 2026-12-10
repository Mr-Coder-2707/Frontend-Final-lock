import { SESSION_COOKIE } from "@/lib/auth/crypto";

export async function POST() {
  const store = await (await import("next/headers")).cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return Response.json({ ok: true });
}
