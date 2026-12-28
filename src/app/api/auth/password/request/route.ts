import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import { isSameOriginMutation } from "@/lib/auth/csrf";
import { getAuthCallbackUrl } from "@/lib/auth/site-origin";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { createSupabasePkceAuthClient } from "@/lib/server/supabase-auth";
import { createSupabasePkceStorage } from "@/lib/server/supabase-pkce-storage";
import { getAuthModeStatus } from "@/lib/auth/mode";

const schema = z.object({ email: z.string().trim().email().max(254), locale: z.string().optional() });

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  if (authMode.mode === "local") return Response.json({ error: "LOCAL_PASSWORD_RESET_UNAVAILABLE" }, { status: 400 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });

  const email = parsed.data.email.toLowerCase();
  const locale = isSupportedLocale(parsed.data.locale) ? parsed.data.locale : "en";
  const emailHash = createHash("sha256").update(email).digest("hex");
  try {
    const allowed = await consumeRateLimit(`auth-password-reset:${emailHash}`, { limit: 3, windowMs: 60 * 60_000 });
    if (allowed) {
      const storage = createSupabasePkceStorage(await cookies());
      const { error } = await createSupabasePkceAuthClient(storage).auth.resetPasswordForEmail(email, {
        redirectTo: getAuthCallbackUrl(locale, "recovery"),
      });
      if (error) console.warn("[auth/password-reset] Supabase request failed:", error.code ?? "unknown");
    }
  } catch (error) {
    console.error("[auth/password-reset] request unavailable:", error instanceof Error ? error.name : "unknown");
    return Response.json({ error: "AUTH_SERVICE_UNAVAILABLE" }, { status: 503 });
  }
  return Response.json({ ok: true });
}
