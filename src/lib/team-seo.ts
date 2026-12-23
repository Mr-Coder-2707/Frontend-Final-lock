import type { Metadata } from "next";
import { localizedPath, type SupportedLocale } from "./i18n/locales.ts";
import { SITE_URL } from "./site.ts";
import { teamContent } from "./team-content.ts";
import { teamProfiles, profileSlug } from "./team-profiles.ts";

function pageUrl(locale: SupportedLocale, path: string) {
  return new URL(localizedPath(locale, path), SITE_URL).toString();
}

export function teamMetadata(locale: SupportedLocale): Metadata {
  const copy = teamContent[locale];
  const title = `${copy.title} | ${locale === "ar" ? "كربونة" : "CARBONA"}`;
  const url = pageUrl(locale, "/team");
  const image = new URL("/images/team/carbona-team-og.webp", SITE_URL).toString();
  const socialTitle = title;
  const socialDescription = copy.description;
  const imageAlt = locale === "ar" ? "صورة جماعية لفريق تطوير كربونة." : "CARBONA development team group photograph.";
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
  // The published team page identifies this member and role.
  const member = teamProfiles.find((profile) => profile.slug === "mahmoud-sabry-elkhwass");
  const memberUrl = member ? pageUrl(locale, `/team/${encodeURIComponent(profileSlug(member))}`) : null;
  const personId = memberUrl ? `${memberUrl}#person` : null;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["WebPage", "AboutPage"], "@id": `${url}#webpage`, url,
        name: copy.title, description: copy.description, inLanguage: locale,
        about: { "@id": organizationId },
        breadcrumb: { "@id": `${url}#breadcrumb` },
        ...(personId ? { mentions: { "@id": personId } } : {}),
      },
      {
        "@type": "Organization", "@id": organizationId, name: "CARBONA", alternateName: "كربونة",
        url: SITE_URL, logo: new URL("/mascot.png", SITE_URL).toString(),
        ...(personId ? { employee: { "@id": personId } } : {}),
      },
      {
        "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: copy.home, item: pageUrl(locale, "/") },
          { "@type": "ListItem", position: 2, name: copy.team, item: url },
        ],
      },
      ...(member && memberUrl && personId && member.name ? [{
        "@type": "Person", "@id": personId, url: memberUrl, name: member.name,
        ...(member.role?.[locale] ? { jobTitle: member.role[locale] } : {}),
        worksFor: { "@id": organizationId },
        ...(member.photo ? { image: new URL(member.photo.src, SITE_URL).toString() } : {}),
      }] : []),
    ],
  };
}
