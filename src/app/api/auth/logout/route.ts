import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/lib/auth/crypto";
import { sessionCookieOptions } from "@/lib/auth/session-cookie";
import { isSameOriginMutation } from "@/lib/auth/csrf";
import { getAuthModeStatus } from "@/lib/auth/mode";
import { revokeLocalSessionCookie } from "@/lib/auth/session-cookie";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  if (authMode.mode === "local") {
    await revokeLocalSessionCookie();
    const store = await cookies();
    store.delete("carbona_password_recovery");
    return Response.json({ ok: true });
  }
  const store = await cookies();
  store.set(SESSION_COOKIE, "", sessionCookieOptions(0));
  store.delete("carbona_password_recovery");
  return Response.json({ ok: true });
}
