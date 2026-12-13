import type { MetadataRoute } from "next";
import { SITE_URL } from "../lib/site.ts";
import { getGalleryImagePaths } from "../lib/seo.ts";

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
  ];
}
