import type { Metadata } from "next";
import type { SupportedLocale } from "./i18n/locales";
import { SITE_URL } from "./site.ts";
import { profileCopy, profileName, profileSlug, teamProfiles, type TeamProfile } from "./team-profiles.ts";

// Use the existing canonical site configuration for all public profile URLs.
const origin = new URL(SITE_URL);
origin.protocol = "https:";
export const profileSiteOrigin = origin.origin;
export const PROFILE_IMAGE_VERSION = "1";

export function profileUrl(locale: SupportedLocale, profile: TeamProfile) {
  return new URL(`/${locale}/team/${encodeURIComponent(profileSlug(profile))}`, profileSiteOrigin).toString();
}

export function profileImageUrl(locale: SupportedLocale, profile: TeamProfile) {
  return `${profileUrl(locale, profile)}/opengraph-image?v=${PROFILE_IMAGE_VERSION}`;
}

export function profilePresentation(locale: SupportedLocale, profile: TeamProfile) {
  const index = teamProfiles.findIndex((item) => item.id === profile.id);
  const name = profileName(profile, index, locale);
  const role = profile.role?.[locale];
  const biography = profile.biography?.[locale];
  const title = `${name} | ${locale === "ar" ? "كربونة" : "CARBONA"}`;
  const fallback = locale === "ar"
    ? `ملف ${name} في فريق كربونة. ستُضاف التفاصيل بعد التحقق منها.`
    : `${name} on the CARBONA team. Verified profile details will be added when available.`;
  const description = biography || (role
    ? locale === "ar" ? `${name}، ${role} في كربونة.` : `${name}, ${role} at CARBONA.`
    : fallback);
  return { index, name, role, biography, title, description, imageAlt: `${title} — CARBONA` };
}

export function profileMetadata(locale: SupportedLocale, profile: TeamProfile): Metadata {
  const { title, description, imageAlt } = profilePresentation(locale, profile);
  const url = profileUrl(locale, profile);
  const image = profileImageUrl(locale, profile);
  return {
    title, description,
    alternates: {
      canonical: url,
      languages: { en: profileUrl("en", profile), ar: profileUrl("ar", profile), "x-default": profileUrl("en", profile) },
    },
    robots: { index: true, follow: true },
    openGraph: {
      type: "profile", title, description, url, siteName: "CARBONA",
      locale: locale === "ar" ? "ar_EG" : "en_US",
      alternateLocale: [locale === "ar" ? "en_US" : "ar_EG"],
      images: [{ url: image, secureUrl: image, type: "image/png", width: 1200, height: 630, alt: imageAlt }],
    },
    twitter: { card: "summary_large_image", title, description, images: [{ url: image, alt: imageAlt }] },
  };
}

export function profileStructuredData(locale: SupportedLocale, profile: TeamProfile) {
  const { name, role, biography, description } = profilePresentation(locale, profile);
  const url = profileUrl(locale, profile);
  const organizationId = `${profileSiteOrigin}/#organization`;
  const personId = `${url}#person`;
  const verified = Boolean(profile.verified && profile.name);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": verified ? "ProfilePage" : "WebPage", "@id": `${url}#webpage`, url,
        name, description, inLanguage: locale,
        isPartOf: { "@id": new URL(`/${locale}/team`, profileSiteOrigin).toString() },
        ...(verified ? { mainEntity: { "@id": personId } } : { about: { "@id": organizationId } }),
      },
      {
        "@type": "Organization", "@id": organizationId, name: "CARBONA", alternateName: "كربونة",
        url: profileSiteOrigin,
      },
      ...(verified ? [{
        "@type": "Person", "@id": personId, name,
        ...(role ? { jobTitle: role } : {}),
        ...(biography ? { description: biography } : {}),
        worksFor: { "@id": organizationId },
        ...(profile.photo ? { image: new URL(profile.photo.src, profileSiteOrigin).toString() } : {}),
        ...((profile.github || profile.linkedin) ? { sameAs: [profile.github, profile.linkedin].filter(Boolean) } : {}),
      }] : []),
    ],
  };
}
