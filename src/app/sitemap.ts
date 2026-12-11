import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site.ts";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];

  const enUrl = new URL("/en", SITE_URL).toString();
  const arUrl = new URL("/ar", SITE_URL).toString();
  const languages = {
    en: enUrl,
    ar: arUrl,
    "x-default": enUrl,
  };

  return [
    {
      url: enUrl,
      priority: 1,
      alternates: { languages },
    },
    {
      url: arUrl,
      priority: 1,
      alternates: { languages },
    },
  ];
}
