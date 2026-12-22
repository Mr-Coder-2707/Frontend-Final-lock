import type { Metadata } from "next";
import { localizedPath, type SupportedLocale } from "./i18n/locales";
import { SITE_URL } from "./site";
import { teamContent } from "./team-content";

function pageUrl(locale: SupportedLocale, path: string) {
  return new URL(localizedPath(locale, path), "https://carbona.me").toString();
}

export function teamMetadata(locale: SupportedLocale): Metadata {
  const copy = teamContent[locale];
  const title = `${copy.title} | ${locale === "ar" ? "كربونة" : "CARBONA"}`;
  const url = pageUrl(locale, "/team");
  const image = "https://carbona.me/images/team/carbona-team-og.webp";
  const socialTitle = "Meet the CARBONA Team";
  const socialDescription = "Meet the people behind CARBONA, an Egyptian ClimateTech platform combining software engineering, AI and environmental intelligence.";
  const imageAlt = "CARBONA development team group photograph.";
  return {
    title,
    description: copy.description,
    alternates: {
      canonical: url,
      languages: { en: pageUrl("en", "/team"), ar: pageUrl("ar", "/team"), "x-default": pageUrl("en", "/team") },
    },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    openGraph: {
      title: socialTitle, description: socialDescription, url, siteName: "CARBONA", type: "website",
      locale: locale === "ar" ? "ar_EG" : "en_US",
      alternateLocale: [locale === "ar" ? "en_US" : "ar_EG"],
      images: [{ url: image, secureUrl: image, type: "image/webp", alt: imageAlt, width: 1200, height: 630 }],
    },
    twitter: { card: "summary_large_image", title: socialTitle, description: socialDescription, images: [{ url: image, alt: imageAlt }] },
  };
}

export function teamStructuredData(locale: SupportedLocale) {
  const copy = teamContent[locale];
  const url = pageUrl(locale, "/team");
  const organizationId = `${SITE_URL}/#organization`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "AboutPage", "@id": `${url}#webpage`, url,
        name: copy.title, description: copy.description, inLanguage: locale,
        about: { "@id": organizationId },
      },
      {
        "@type": "Organization", "@id": organizationId, name: "CARBONA", alternateName: "كربونة",
        url: SITE_URL, logo: new URL("/mascot.png", SITE_URL).toString(),
      },
    ],
  };
}
