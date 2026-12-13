export const SITE_URL = "https://www.carbona.me";

export function absoluteSiteUrl(path: string): string | null {
  return SITE_URL ? new URL(path, SITE_URL).toString() : null;
}
