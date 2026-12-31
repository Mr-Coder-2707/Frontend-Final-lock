import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_SITE_URL = "https://carbona.example";
delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
delete process.env.VERCEL_URL;

const sitemap = (await import("../src/app/sitemap.ts")).default;
const robots = (await import("../src/app/robots.ts")).default;
const { buildGalleryMetadata, buildLandingMetadata, buildSubpageMetadata } = await import("../src/lib/seo.ts");
const { buildLandingStructuredData } = await import("../src/lib/seo.ts");
const { ar } = await import("../src/lib/i18n/ar.ts");

test("Arabic homepage connects the brand to industrial carbon management", () => {
  const metadata = buildLandingMetadata("ar");
  const graph = buildLandingStructuredData("ar")["@graph"];
  const organization = graph.find((item) => item["@type"] === "Organization");
  const website = graph.find((item) => item["@type"] === "WebSite");
  assert.match(`${ar.landing.hero.titleA} ${ar.landing.hero.titleB}`, /كربونة CARBONA.*البصمة الكربونية/);
  assert.match(ar.landing.hero.subtitle, /الشركات الصناعية/);
  assert.match(metadata.title, /كربونة CARBONA/);
  assert.match(metadata.description, /كربونة \(CARBONA\)/);
  assert.equal(metadata.alternates.canonical, "https://carbona.example/ar");
  assert.equal(metadata.robots.index, true);
  assert.equal(metadata.openGraph.url, metadata.alternates.canonical);
  for (const entity of [organization, website]) {
    assert.equal(entity.name, "CARBONA");
    assert.equal(entity.alternateName, "كربونة");
    assert.equal(entity.url, "https://carbona.example");
  }
  assert.equal(buildLandingMetadata("en").alternates.canonical, "https://carbona.example/en");
});

test("public localized routes emit page-specific social metadata", () => {
  const routes = [
    ["en", "/", buildLandingMetadata("en"), "/images/social/carbona-home-en.jpg", "en_US"],
    ["ar", "/", buildLandingMetadata("ar"), "/images/social/carbona-home-ar.jpg", "ar_EG"],
    ["en", "/gallery", buildGalleryMetadata("en"), "/images/social/carbona-gallery-en.jpg", "en_US"],
    ["ar", "/gallery", buildGalleryMetadata("ar"), "/images/social/carbona-gallery-ar.jpg", "ar_EG"],
    ["en", "/pricing", buildSubpageMetadata("en", "/pricing"), "/images/social/carbona-pricing-en.jpg", "en_US"],
    ["ar", "/pricing", buildSubpageMetadata("ar", "/pricing"), "/images/social/carbona-pricing-ar.jpg", "ar_EG"],
  ];

  for (const [locale, path, metadata, imagePath, ogLocale] of routes) {
    const expectedUrl = `https://carbona.example${imagePath}`;
    const image = metadata.openGraph?.images?.[0];
    assert.equal(metadata.openGraph?.type, "website");
    assert.equal(metadata.openGraph?.siteName, "CARBONA");
    assert.equal(metadata.openGraph?.locale, ogLocale);
    assert.equal(metadata.openGraph?.url, `https://carbona.example/${locale}${path === "/" ? "" : path}`);
    assert.equal(image?.url, expectedUrl);
    assert.equal(image?.secureUrl, expectedUrl);
    assert.equal(image?.type, "image/jpeg");
    assert.equal(image?.width, 1200);
    assert.equal(image?.height, 630);
    assert.ok(image?.alt);
    assert.equal(metadata.twitter?.card, "summary_large_image");
    assert.equal(metadata.twitter?.images?.[0]?.url, expectedUrl);
    assert.ok(metadata.twitter?.images?.[0]?.alt);
  }
});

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
  assert.deepEqual(entries.slice(2, 4).map(({ url, priority, images, alternates }) => ({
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

test("sitemap includes localized team, about and member routes", async () => {
  const { teamProfiles, profileSlug } = await import("../src/lib/team-profiles.ts");
  const entries = sitemap();
  for (const locale of ["en", "ar"]) {
    for (const path of ["team", "about", ...teamProfiles.filter((profile) => profile.name && profile.role).map((profile) => `team/${profileSlug(profile)}`)]) {
      const entry = entries.find(({ url }) => url === `https://carbona.example/${locale}/${path}`);
      assert.ok(entry, `Missing ${locale}/${path}`);
      assert.equal(entry.alternates.languages[locale], entry.url);
    }
  }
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
