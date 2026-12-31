import { organizationSocialUrls } from "./social-profiles.ts";
import type { Metadata } from "next";
import { aboutContent } from "./about-content.ts";
import type { SupportedLocale } from "./i18n/locales.ts";
import { SITE_URL } from "./site.ts";

const aboutUrl = (locale: SupportedLocale) => new URL("/" + locale + "/about", SITE_URL).toString();

export function aboutMetadata(locale: SupportedLocale): Metadata {
  const c = aboutContent[locale];
  const url = aboutUrl(locale);
  const image = new URL("/images/social/carbona-about.jpg", SITE_URL).toString();
  const alt = locale === "ar" ? "كربونة CARBONA لإدارة البصمة الكربونية" : "CARBONA carbon footprint management brand artwork";
  return {
    title: c.title, description: c.description,
    alternates: { canonical: url, languages: { en: aboutUrl("en"), ar: aboutUrl("ar"), "x-default": aboutUrl("en") } },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    openGraph: {
      title: c.title, description: c.description, url, siteName: "CARBONA", type: "website",
      locale: locale === "ar" ? "ar_EG" : "en_US",
      alternateLocale: [locale === "ar" ? "en_US" : "ar_EG"],
      images: [{ url: image, width: 1200, height: 630, alt, type: "image/jpeg" }],
    },
    twitter: { card: "summary_large_image", title: c.title, description: c.description, images: [{ url: image, alt }] },
  };
}

export function aboutStructuredData(locale: SupportedLocale) {
  const c = aboutContent[locale];
  const url = aboutUrl(locale);
  const organization = SITE_URL + "/#organization";
  const website = SITE_URL + "/#website";
  const breadcrumb = url + "#breadcrumb";
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization", "@id": organization, name: "CARBONA", alternateName: "كربونة",
        sameAs: organizationSocialUrls, url: SITE_URL, logo: new URL("/mascot.png", SITE_URL).toString(),
        email: "Carbona.info@gmail.com", telephone: "+20-11-5532-8297",
        description: aboutContent.en.definition,
        areaServed: { "@type": "Country", name: "Egypt" },
      },
      { "@type": "WebSite", "@id": website, name: "CARBONA", alternateName: "كربونة", url: SITE_URL, publisher: { "@id": organization } },
      {
        "@type": "AboutPage", "@id": url + "#webpage", url, name: c.title, description: c.description,
        inLanguage: locale, about: { "@id": organization }, isPartOf: { "@id": website }, breadcrumb: { "@id": breadcrumb },
      },
      {
        "@type": "BreadcrumbList", "@id": breadcrumb,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: c.home, item: new URL("/" + locale, SITE_URL).toString() },
          { "@type": "ListItem", position: 2, name: c.about, item: url },
        ],
      },
    ],
  };
}
