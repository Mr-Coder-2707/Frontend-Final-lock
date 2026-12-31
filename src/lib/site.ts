function normalizeSiteUrl(value: string | undefined): string | null {
  if (!value?.trim()) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;

    // CARBONA's canonical production origin is the apex domain.
    if (url.hostname.toLowerCase() === "www.carbona.me") {
      url.hostname = "carbona.me";
    }

    return url.origin;
  } catch {
    return null;
  }
}

const configuredSiteUrl = normalizeSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
const productionVercelUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? normalizeSiteUrl(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)
  : null;
const isOfficialProductionUrl =
  productionVercelUrl !== null &&
  new URL(productionVercelUrl).hostname.toLowerCase() === "carbona.me";

export const SITE_URL =
  configuredSiteUrl ??
  (isOfficialProductionUrl ? productionVercelUrl : null) ??
  "https://carbona.me";

export function absoluteSiteUrl(path: string): string | null {
  return SITE_URL ? new URL(path, SITE_URL).toString() : null;
}
