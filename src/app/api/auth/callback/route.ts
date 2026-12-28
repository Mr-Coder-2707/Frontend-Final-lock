import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { setSessionCookie } from "@/lib/auth/session-cookie";
import { signPasswordRecoveryGrant } from "@/lib/auth/password-recovery";
import { localizedPath, isSupportedLocale, type SupportedLocale } from "@/lib/i18n/locales";
import { processAuthCallback, type CallbackFlow } from "@/lib/server/auth-callback";
import { createSupabaseAuthClient, createSupabasePkceAuthClient } from "@/lib/server/supabase-auth";
import { createSupabasePkceStorage, SUPABASE_PKCE_COOKIE } from "@/lib/server/supabase-pkce-storage";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { resolveAuthSiteOrigin } from "@/lib/auth/site-origin";
import { getAuthModeStatus } from "@/lib/auth/mode";

function redirectFor(origin: string, locale: SupportedLocale, outcome: string, flow: CallbackFlow = "signup") {
  const route = flow === "recovery" ? "/reset-password" : "/login";
  const url = new URL(localizedPath(locale, route), origin);
  url.searchParams.set("auth", outcome);
  const response = NextResponse.redirect(url, 303);
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function GET(request: Request) {
  const authMode = getAuthModeStatus();
  if (!authMode.mode) return Response.json({ error: authMode.error }, { status: 503 });
  if (authMode.mode === "local") return Response.json({ error: "AUTH_CALLBACK_UNAVAILABLE_IN_LOCAL_MODE" }, { status: 404 });
  const url = new URL(request.url);
  const locale = isSupportedLocale(url.searchParams.get("locale"))
    ? url.searchParams.get("locale") as SupportedLocale
    : "en";
  const flowValue = url.searchParams.get("flow");
  const flow: CallbackFlow = flowValue === "recovery" ? "recovery" : "signup";
  const tokenHash = url.searchParams.get("token_hash") ?? undefined;
  const code = url.searchParams.get("code") ?? undefined;
  let origin: string;
  try {
    origin = resolveAuthSiteOrigin(process.env.NEXT_PUBLIC_SITE_URL, process.env.NODE_ENV);
  } catch {
    return Response.json({ error: "AUTH_NOT_CONFIGURED" }, { status: 503 });
  }
  if (url.origin !== origin || (flowValue !== "signup" && flowValue !== "recovery")) {
    return redirectFor(origin, locale, "invalid", flow);
  }

  const proof = tokenHash ?? code ?? "missing";
  const proofHash = createHash("sha256").update(proof).digest("hex");
  try {
    if (!(await consumeRateLimit(`auth-callback:${proofHash}`, { limit: 3, windowMs: 15 * 60_000 }))) {
      return redirectFor(origin, locale, "invalid", flow);
    }
  } catch {
    return redirectFor(origin, locale, "unavailable", flow);
  }

  const cookieStore = await cookies();
  const storage = createSupabasePkceStorage(cookieStore);
  try {
    const result = await processAuthCallback(
      { flow, locale, tokenHash, code },
      {
        verifyTokenHash: async (hash, type) => {
          const { data, error } = await createSupabaseAuthClient().auth.verifyOtp({ token_hash: hash, type });
          return { user: data.user, error };
        },
        exchangeCode: async (authCode) => {
          const { data, error } = await createSupabasePkceAuthClient(storage).auth.exchangeCodeForSession(authCode);
          return { user: data.user, error };
        },
        findProfile: async (authUserId) => db.user.findUnique({
          where: { authUserId },
          select: { id: true, companyId: true, role: true, status: true },
        }),
        activateCompanyAdmin: async (profile) => {
          await db.user.updateMany({ where: { id: profile.id, role: "COMPANY_ADMIN", status: "PENDING" }, data: { status: "ACTIVE" } });
          return db.user.findUnique({
            where: { id: profile.id },
            select: { id: true, companyId: true, role: true, status: true },
          });
        },
        setSession: (profile) => setSessionCookie(profile),
        setRecoveryGrant: async (authUserId) => {
          cookieStore.set("carbona_password_recovery", signPasswordRecoveryGrant(authUserId), {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: 10 * 60,
          });
        },
      },
    );
    cookieStore.delete(SUPABASE_PKCE_COOKIE);
    return redirectFor(origin, locale, result.outcome, flow);
  } catch {
    cookieStore.delete(SUPABASE_PKCE_COOKIE);
    return redirectFor(origin, locale, "unavailable", flow);
  }
}
