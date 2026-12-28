import type { SupportedLocale } from "../i18n/locales.ts";

const LOCAL_ORIGIN = "http://localhost:3000";
const PRODUCTION_ORIGIN = "https://carbona.me";

export function resolveAuthSiteOrigin(
  configured: string | undefined,
  nodeEnv: string | undefined,
): string {
  const expected = nodeEnv === "production" ? PRODUCTION_ORIGIN : LOCAL_ORIGIN;
  if (!configured?.trim()) return expected;

  let parsed: URL;
  try {
    parsed = new URL(configured.trim());
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL must be a valid CARBONA origin.");
  }
  if (parsed.origin !== expected || parsed.pathname !== "/" || parsed.search || parsed.hash) {
    throw new Error("NEXT_PUBLIC_SITE_URL does not match this runtime's allowed CARBONA origin.");
  }
  return expected;
}

export function getAuthCallbackUrl(
  locale: SupportedLocale,
  flow: "signup" | "recovery",
  configured = process.env.NEXT_PUBLIC_SITE_URL,
  nodeEnv = process.env.NODE_ENV,
): string {
  const url = new URL("/api/auth/callback", resolveAuthSiteOrigin(configured, nodeEnv));
  url.searchParams.set("locale", locale);
  url.searchParams.set("flow", flow);
  return url.toString();
}

