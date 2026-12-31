export const SUPPORTED_LOCALES = ["en", "ar"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = "en";

export function isSupportedLocale(value: string | undefined | null): value is SupportedLocale {
  return value === "en" || value === "ar";
}

export function getLocaleDirection(locale: SupportedLocale): "ltr" | "rtl" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function localeTag(locale: SupportedLocale): "ar-EG" | "en-US" {
  return locale === "ar" ? "ar-EG" : "en-US";
}

export function extractLocaleFromPathname(pathname: string): SupportedLocale | null {
  const segment = pathname.split("/")[1];
  return isSupportedLocale(segment) ? segment : null;
}

export function stripLocalePrefix(pathname: string): string {
  const withoutLocale = pathname.replace(/^\/(en|ar)(?=\/|$)/, "");
  return withoutLocale === "" ? "/" : withoutLocale;
}

export function localizedPath(locale: SupportedLocale, path: string): string {
  const trimmed = path.trim();
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const stripped = stripLocalePrefix(normalized);
  return stripped === "/" ? `/${locale}` : `/${locale}${stripped}`;
}

export function resolveLocalizedHref(
  href: string,
  pathname: string | null | undefined,
  fallbackLocale: SupportedLocale,
): string {
  const locale = extractLocaleFromPathname(href)
    ?? extractLocaleFromPathname(pathname ?? "")
    ?? fallbackLocale;
  return localizedPath(locale, href);
}

const KNOWN_UNPREFIXED_EXACT = new Set([
  "/login",
  "/register",
  "/register/type",
  "/register/company",
  "/register/employee",
  "/forgot-password",
  "/reset-password",
  "/dashboard",
  "/admin/employees",
  "/records",
  "/production",
  "/reports",
  "/ai-assistant",
  "/settings",
  "/subscription",
  "/pricing",
]);

export function isKnownUnprefixedRoute(pathname: string): boolean {
  return KNOWN_UNPREFIXED_EXACT.has(pathname) || pathname.startsWith("/checkout/");
}
