import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_SITE_URL = "https://carbona.example";
delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
delete process.env.VERCEL_URL;

const sitemap = (await import("../src/app/sitemap.ts")).default;
const robots = (await import("../src/app/robots.ts")).default;

test("sitemap contains localized /en and /ar landing routes with hreflang alternates", () => {
  const expectedLanguages = {
    en: "https://carbona.example/en",
    ar: "https://carbona.example/ar",
    "x-default": "https://carbona.example/en",
  };
  const galleryLanguages = {
    en: "https://carbona.example/en/gallery",
    ar: "https://carbona.example/ar/gallery",
    "x-default": "https://carbona.example/en/gallery",
  };

  const entries = sitemap();
  assert.deepEqual(entries.slice(0, 2), [
    {
      url: "https://carbona.example/en",
      priority: 1,
      alternates: { languages: expectedLanguages },
    },
    {
      url: "https://carbona.example/ar",
      priority: 1,
      alternates: { languages: expectedLanguages },
    },
  ]);
  assert.deepEqual(entries.slice(2).map(({ url, priority, images, alternates }) => ({
    url,
    priority,
    images,
    alternates,
  })), [
    {
      url: "https://carbona.example/en/gallery",
      priority: 0.6,
      images: [
        "https://carbona.example/images/brand/carbona-about-sustainability.webp",
        "https://carbona.example/images/sustainability/carbona-carbon-footprint.webp",
        "https://carbona.example/images/platform/carbona-ai-sustainability.webp",
        "https://carbona.example/images/industry/carbona-industrial-sustainability.webp",
        "https://carbona.example/images/platform/carbona-platform-overview-artwork.webp",
      ],
      alternates: { languages: galleryLanguages },
    },
    {
      url: "https://carbona.example/ar/gallery",
      priority: 0.6,
      images: [
        "https://carbona.example/images/brand/carbona-about-sustainability.webp",
        "https://carbona.example/images/sustainability/carbona-carbon-footprint.webp",
        "https://carbona.example/images/platform/carbona-ai-sustainability.webp",
        "https://carbona.example/images/industry/carbona-industrial-sustainability.webp",
        "https://carbona.example/images/platform/carbona-platform-overview-artwork.webp",
      ],
      alternates: { languages: galleryLanguages },
    },
  ]);
});

test("robots retains public crawl access and points to the generated sitemap", () => {
  assert.deepEqual(robots(), {
    rules: {
      userAgent: ["Googlebot", "Bingbot", "Twitterbot", "facebookexternalhit", "*"],
      allow: "/",
    },
    sitemap: "https://carbona.example/sitemap.xml",
  });
});
