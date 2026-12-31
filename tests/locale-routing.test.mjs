import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_SITE_URL = "https://carbona.example";
delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
delete process.env.VERCEL_URL;

const {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  extractLocaleFromPathname,
  getLocaleDirection,
  isKnownUnprefixedRoute,
  isSupportedLocale,
  localizedPath,
  stripLocalePrefix,
} = await import("../src/lib/i18n/locales.ts");

const {
  buildLandingMetadata,
  buildLandingStructuredData,
  buildSubpageMetadata,
} = await import("../src/lib/seo.ts");

test("locale definitions match original CARBONA supported locales", () => {
  assert.deepEqual(SUPPORTED_LOCALES, ["en", "ar"]);
  assert.equal(DEFAULT_LOCALE, "en");
  assert.equal(isSupportedLocale("en"), true);
  assert.equal(isSupportedLocale("ar"), true);
  assert.equal(isSupportedLocale("fr"), false);
  assert.equal(isSupportedLocale(undefined), false);
});

test("locale direction maps Arabic to RTL and English to LTR", () => {
  assert.equal(getLocaleDirection("ar"), "rtl");
  assert.equal(getLocaleDirection("en"), "ltr");
});

test("locale path helpers preserve, strip, and switch locale prefixes cleanly", () => {
  assert.equal(localizedPath("en", "/"), "/en");
  assert.equal(localizedPath("ar", "/"), "/ar");
  assert.equal(localizedPath("ar", "/login"), "/ar/login");
  assert.equal(localizedPath("ar", "/en/dashboard"), "/ar/dashboard");
  assert.equal(stripLocalePrefix("/en"), "/");
  assert.equal(stripLocalePrefix("/ar/"), "/");
  assert.equal(stripLocalePrefix("/ar/records"), "/records");
  assert.equal(extractLocaleFromPathname("/ar/settings"), "ar");
  assert.equal(extractLocaleFromPathname("/fr/settings"), null);
  assert.equal(isKnownUnprefixedRoute("/login"), true);
  assert.equal(isKnownUnprefixedRoute("/dashboard"), true);
  assert.equal(isKnownUnprefixedRoute("/fr"), false);
});

test("landing metadata provides locale-specific titles, canonicals, OG locales, and reciprocal hreflang", () => {
  const enMeta = buildLandingMetadata("en");
  const arMeta = buildLandingMetadata("ar");

  assert.equal(enMeta.title, "Carbon Footprint Management for Egyptian Industry | CARBONA");
  assert.equal(arMeta.title, "كربونة CARBONA | منصة إدارة البصمة الكربونية للصناعة المصرية");
  assert.match(arMeta.description ?? "", /كربونة \(CARBONA\)/);
  assert.match(arMeta.openGraph?.images?.[0]?.alt ?? "", /كربونة \(CARBONA\)/);

  assert.equal(enMeta.alternates?.canonical, "https://carbona.example/en");
  assert.equal(arMeta.alternates?.canonical, "https://carbona.example/ar");

  const expectedLangs = {
    en: "https://carbona.example/en",
    ar: "https://carbona.example/ar",
    "x-default": "https://carbona.example/en",
  };
  assert.deepEqual(enMeta.alternates?.languages, expectedLangs);
  assert.deepEqual(arMeta.alternates?.languages, expectedLangs);

  assert.equal(enMeta.openGraph?.locale, "en_US");
  assert.equal(arMeta.openGraph?.locale, "ar_EG");
});

test("localized structured data consistently identifies CARBONA and its Arabic brand name", () => {
  for (const locale of ["en", "ar"]) {
    const graph = buildLandingStructuredData(locale)["@graph"];
    const organization = graph.find((item) => item["@type"] === "Organization");
    const website = graph.find((item) => item["@type"] === "WebSite");

    assert.equal(organization?.name, "CARBONA");
    assert.equal(organization?.alternateName, "كربونة");
    assert.match(organization?.description ?? "", /CARBONA \(كربونة\)/);
    assert.equal(website?.name, "CARBONA");
    assert.equal(website?.alternateName, "كربونة");
  }
});

test("private and auth subpages are marked noindex without duplicate landing canonicals", () => {
  const loginAr = buildSubpageMetadata("ar", "/login");
  assert.equal(loginAr.title, "تسجيل الدخول | كربونة");
  assert.deepEqual(loginAr.robots, {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  });
  assert.equal(loginAr.alternates, undefined);

  const pricingEn = buildSubpageMetadata("en", "/pricing");
  assert.equal(pricingEn.title, "Plans and pricing | CARBONA");
  assert.deepEqual(pricingEn.robots, {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  });
  assert.equal(pricingEn.alternates?.canonical, "https://carbona.example/en/pricing");
});
