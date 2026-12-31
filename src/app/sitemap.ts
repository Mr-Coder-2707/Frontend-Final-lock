import type { MetadataRoute } from "next";
import { articles } from "../lib/public-editorial.ts";
import { SITE_URL } from "../lib/site.ts";
import { getGalleryImagePaths } from "../lib/seo.ts";
import { teamProfiles } from "../lib/team-profiles.ts";
import { profileImageUrl, profileUrl } from "../lib/team-profile-seo.ts";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!SITE_URL) return [];
  const siteUrl = SITE_URL;

  const enUrl = new URL("/en", siteUrl).toString();
  const arUrl = new URL("/ar", siteUrl).toString();
  const enGalleryUrl = new URL("/en/gallery", siteUrl).toString();
  const arGalleryUrl = new URL("/ar/gallery", siteUrl).toString();
  const languages = {
    en: enUrl,
    ar: arUrl,
    "x-default": enUrl,
  };
  const galleryLanguages = {
    en: enGalleryUrl,
    ar: arGalleryUrl,
    "x-default": enGalleryUrl,
  };
  const images = getGalleryImagePaths().map((path) => new URL(path, siteUrl).toString());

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
    {
      url: enGalleryUrl,
      priority: 0.6,
      images,
      alternates: { languages: galleryLanguages },
    },
    {
      url: arGalleryUrl,
      priority: 0.6,
      images,
      alternates: { languages: galleryLanguages },
    },
    ...["team", "about", "community", "news", ...articles.map(a => "news/" + a.slug)].flatMap((path) => {
      const en = new URL(`/en/${path}`, siteUrl).toString();
      const ar = new URL(`/ar/${path}`, siteUrl).toString();
      const alternates = { languages: { en, ar, "x-default": en } };
      return [{ url: en, priority: 0.7, alternates }, { url: ar, priority: 0.7, alternates }];
    }),
    ...teamProfiles.filter((profile) => profile.name && profile.role).flatMap((profile) => {
      const en = profileUrl("en", profile);
      const ar = profileUrl("ar", profile);
      const alternates = { languages: { en, ar, "x-default": en } };
      return (["en", "ar"] as const).map((locale) => ({
        url: profileUrl(locale, profile),
        images: [profileImageUrl(locale, profile)],
        priority: 0.6,
        alternates,
      }));
    }),
  ];
}
