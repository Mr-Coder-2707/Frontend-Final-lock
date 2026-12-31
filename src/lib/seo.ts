import { organizationSocialUrls } from "./social-profiles.ts";
import type { Metadata } from "next";
import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  localizedPath,
  stripLocalePrefix,
  type SupportedLocale,
} from "./i18n/locales.ts";
import { absoluteSiteUrl, SITE_URL } from "./site.ts";

export const SITE_NAME = "CARBONA";
export const SOCIAL_IMAGE_SIZE = { width: 1200, height: 630 } as const;

const SOCIAL_IMAGES = {
  home: {
    en: "/images/social/carbona-home-en.jpg",
    ar: "/images/social/carbona-home-ar.jpg",
  },
  gallery: {
    en: "/images/social/carbona-gallery-en.jpg",
    ar: "/images/social/carbona-gallery-ar.jpg",
  },
  pricing: {
    en: "/images/social/carbona-pricing-en.jpg",
    ar: "/images/social/carbona-pricing-ar.jpg",
  },
} satisfies Record<string, Record<SupportedLocale, string>>;

const GALLERY_IMAGES = [
  {
    path: "/images/brand/carbona-about-sustainability.webp",
    name: "CARBONA sustainability brand artwork",
    nameAr: "عمل فني تعريفي بهوية كربونة والاستدامة",
    caption: "Promotional artwork introducing CARBONA and its sustainability focus.",
    captionAr: "رسم ترويجي تعريفي بكربونة وتركيزها على الاستدامة.",
    description: "Generated promotional illustration of CARBONA branding beside a green globe.",
    descriptionAr: "رسم ترويجي مولّد لهوية كربونة بجوار كرة أرضية خضراء.",
    width: 1152,
    height: 864,
  },
  {
    path: "/images/sustainability/carbona-carbon-footprint.webp",
    name: "CARBONA carbon footprint concept artwork",
    nameAr: "عمل فني توضيحي عن البصمة الكربونية من كربونة",
    caption: "Illustration of measuring, understanding and reducing a carbon footprint.",
    captionAr: "رسم توضيحي لقياس البصمة الكربونية وفهمها وخفضها.",
    description: "Generated promotional illustration about carbon footprint measurement and reduction.",
    descriptionAr: "رسم ترويجي مولّد عن قياس البصمة الكربونية وخفضها.",
    width: 1152,
    height: 864,
  },
  {
    path: "/images/platform/carbona-ai-sustainability.webp",
    name: "CARBONA AI sustainability promotional artwork",
    nameAr: "عمل فني ترويجي من كربونة عن الذكاء الاصطناعي والاستدامة",
    caption: "AI and analytics promotional concept with an illustrative dashboard.",
    captionAr: "تصور ترويجي للذكاء الاصطناعي والتحليلات مع لوحة معلومات توضيحية.",
    description: "Generated promotional concept showing AI imagery and an illustrative sustainability dashboard.",
    descriptionAr: "تصور ترويجي مولّد يعرض صورة للذكاء الاصطناعي ولوحة معلومات توضيحية للاستدامة.",
    width: 1152,
    height: 864,
  },
  {
    path: "/images/industry/carbona-industrial-sustainability.webp",
    name: "CARBONA industrial sustainability promotional artwork",
    nameAr: "عمل فني ترويجي من كربونة عن الاستدامة الصناعية",
    caption: "Promotional illustration of industrial sustainability and emissions reduction.",
    captionAr: "رسم ترويجي توضيحي للاستدامة الصناعية وخفض الانبعاثات.",
    description: "Generated promotional illustration of an industrial facility in a green landscape.",
    descriptionAr: "رسم ترويجي مولّد لمنشأة صناعية وسط مناظر خضراء.",
    width: 1152,
    height: 864,
  },
  {
    path: "/images/platform/carbona-platform-overview-artwork.webp",
    name: "CARBONA platform overview promotional artwork",
    nameAr: "تصميم ترويجي تعريفي بمنصة كربونة",
    caption: "Promotional platform artwork. Its depicted dashboard is illustrative, not a verified live screenshot.",
    captionAr: "تصميم ترويجي للمنصة. لوحة المعلومات المرسومة توضيحية وليست لقطة شاشة مؤكدة من المنصة الحالية.",
    description: "Generated CARBONA platform promotional artwork; the depicted dashboard is illustrative.",
    descriptionAr: "عمل فني ترويجي مولّد لمنصة كربونة، ولوحة المعلومات المرسومة توضيحية.",
    width: 1024,
    height: 1024,
  },
];

export const LOCALE_SEO: Record<
  SupportedLocale,
  {
    title: string;
    description: string;
    ogLocale: string;
    ogLocaleAlternate: string;
    ogAlt: string;
  }
> = {
  en: {
    title: "Carbon Footprint Management for Egyptian Industry | CARBONA",
    description:
      "Calculate, analyze, and reduce your carbon footprint with AI-powered insights, built for Egyptian businesses and a more sustainable future.",
    ogLocale: "en_US",
    ogLocaleAlternate: "ar_EG",
    ogAlt: "CARBONA carbon footprint management platform",
  },
  ar: {
    title: "كربونة CARBONA | منصة إدارة البصمة الكربونية للصناعة المصرية",
    description:
      "كربونة (CARBONA) منصة تكنولوجيا مناخية مصرية تساعد الشركات الصناعية على حساب البصمة الكربونية وتحليل الانبعاثات وإعداد تقارير الاستدامة.",
    ogLocale: "ar_EG",
    ogLocaleAlternate: "en_US",
    ogAlt: "منصة كربونة (CARBONA) لإدارة البصمة الكربونية",
  },
};

export const PRIVATE_ROUTE_TITLES: Record<SupportedLocale, Record<string, string>> = {
  en: {
    "/pricing": "Plans and pricing",
    "/login": "Sign in",
    "/register/type": "Create an account",
    "/register/company": "Company registration",
    "/register/employee": "Employee registration",
    "/forgot-password": "Password recovery",
    "/dashboard": "Dashboard",
    "/admin/employees": "Employee administration",
    "/records": "Emissions records",
    "/production": "Production",
    "/reports": "Reports",
    "/ai-assistant": "AI assistant",
    "/settings": "Settings",
    "/subscription": "Subscription",
  },
  ar: {
    "/pricing": "الخطط والأسعار",
    "/login": "تسجيل الدخول",
    "/register/type": "إنشاء حساب",
    "/register/company": "تسجيل شركة",
    "/register/employee": "تسجيل موظف",
    "/forgot-password": "استعادة كلمة المرور",
    "/dashboard": "لوحة التحكم",
    "/admin/employees": "إدارة الموظفين",
    "/records": "سجلات الانبعاثات",
    "/production": "الإنتاج",
    "/reports": "التقارير",
    "/ai-assistant": "المساعد الذكي",
    "/settings": "الإعدادات",
    "/subscription": "الاشتراك",
  },
};

export function getRouteTitle(locale: SupportedLocale, route: string): string {
  const cleanRoute = stripLocalePrefix(route);
  if (cleanRoute === "/" || cleanRoute === "") {
    return LOCALE_SEO[locale].title;
  }
  if (cleanRoute.startsWith("/checkout/")) {
    return locale === "ar" ? "الدفع غير متاح | كربونة" : "Checkout unavailable | CARBONA";
  }
  const brand = locale === "ar" ? "كربونة" : "CARBONA";
  const pageTitle = PRIVATE_ROUTE_TITLES[locale][cleanRoute];
  if (pageTitle) return `${pageTitle} | ${brand}`;
  return locale === "ar" ? `الصفحة غير موجودة | ${brand}` : `Page not found | ${brand}`;
}

export function isPublicIndexableRoute(route: string): boolean {
  const cleanRoute = stripLocalePrefix(route);
  return cleanRoute === "/" || cleanRoute === "" || cleanRoute === "/pricing";
}

export function buildLandingMetadata(locale: SupportedLocale): Metadata {
  const seo = LOCALE_SEO[locale];
  const socialImage = absoluteSiteUrl(SOCIAL_IMAGES.home[locale]);
  const canonicalUrl = absoluteSiteUrl(localizedPath(locale, "/")) ?? localizedPath(locale, "/");
  const enUrl = absoluteSiteUrl(localizedPath("en", "/")) ?? localizedPath("en", "/");
  const arUrl = absoluteSiteUrl(localizedPath("ar", "/")) ?? localizedPath("ar", "/");

  return {
    title: seo.title,
    description: seo.description,
    alternates: {
      canonical: canonicalUrl,
      languages: {
        en: enUrl,
        ar: arUrl,
        "x-default": enUrl,
      },
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true },
    },
    openGraph: {
      title: seo.title,
      description: seo.description,
      siteName: SITE_NAME,
      type: "website",
      locale: seo.ogLocale,
      alternateLocale: [seo.ogLocaleAlternate],
      url: canonicalUrl,
      ...(socialImage
        ? {
            images: [{
              url: socialImage,
              secureUrl: socialImage,
              type: "image/jpeg",
              ...SOCIAL_IMAGE_SIZE,
              alt: seo.ogAlt,
            }],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      ...(socialImage ? { images: [{ url: socialImage, alt: seo.ogAlt }] } : {}),
    },
  };
}

export function buildGalleryMetadata(locale: SupportedLocale): Metadata {
  const isArabic = locale === "ar";
  const title = isArabic ? "معرض صور كربونة | كربونة" : "CARBONA Gallery | CARBONA";
  const description = isArabic
    ? "معرض مستقل لأعمال كربونة الترويجية ورسومات الاستدامة. لوحات المنصة الظاهرة رسومات توضيحية وليست لقطات شاشة مؤكدة."
    : "A separate gallery of CARBONA promotional and sustainability artwork. Depicted platform dashboards are illustrative, not verified screenshots.";
  const canonicalUrl = absoluteSiteUrl(localizedPath(locale, "/gallery")) ?? localizedPath(locale, "/gallery");
  const enUrl = absoluteSiteUrl(localizedPath("en", "/gallery")) ?? localizedPath("en", "/gallery");
  const arUrl = absoluteSiteUrl(localizedPath("ar", "/gallery")) ?? localizedPath("ar", "/gallery");
  const socialImage = absoluteSiteUrl(SOCIAL_IMAGES.gallery[locale]);

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: { en: enUrl, ar: arUrl, "x-default": enUrl },
    },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      type: "website",
      locale: LOCALE_SEO[locale].ogLocale,
      alternateLocale: [LOCALE_SEO[locale].ogLocaleAlternate],
      url: canonicalUrl,
      ...(socialImage
        ? {
            images: [{
              url: socialImage,
              secureUrl: socialImage,
              type: "image/jpeg",
              ...SOCIAL_IMAGE_SIZE,
              alt: isArabic
                ? "غلاف معرض كربونة: رسوم توضيحية للاستدامة الصناعية"
                : "CARBONA gallery cover with industrial sustainability artwork",
            }],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(socialImage
        ? {
            images: [
              {
                url: socialImage,
                alt: isArabic
                  ? "غلاف معرض كربونة: رسوم توضيحية للاستدامة الصناعية"
                  : "CARBONA gallery cover with industrial sustainability artwork",
              },
            ],
          }
        : {}),
    },
  };
}

export function buildSubpageMetadata(locale: SupportedLocale, slugPath: string): Metadata {
  if (stripLocalePrefix(slugPath) === "/pricing") {
    return buildPricingMetadata(locale);
  }

  const title = getRouteTitle(locale, slugPath);
  const seo = LOCALE_SEO[locale];
  const isPublic = isPublicIndexableRoute(slugPath);
  const canonicalUrl = isPublic
    ? (absoluteSiteUrl(localizedPath(locale, slugPath)) ?? localizedPath(locale, slugPath))
    : undefined;

  return {
    title,
    description: seo.description,
    ...(canonicalUrl ? { alternates: { canonical: canonicalUrl } } : {}),
    robots: isPublic
      ? { index: true, follow: true, googleBot: { index: true, follow: true } }
      : { index: false, follow: false, googleBot: { index: false, follow: false } },
  };
}

function buildPricingMetadata(locale: SupportedLocale): Metadata {
  const isArabic = locale === "ar";
  const title = isArabic ? "الأسعار والخطط | كربونة" : "Plans and pricing | CARBONA";
  const description = isArabic
    ? "تعرّف على خطط كربونة لإدارة البصمة الكربونية. الأسعار المعروضة توضيحية ضمن تجربة المنصة."
    : "Explore CARBONA plans for carbon footprint management. Pricing shown is illustrative as part of the platform showcase.";
  const canonicalUrl = absoluteSiteUrl(localizedPath(locale, "/pricing")) ?? localizedPath(locale, "/pricing");
  const enUrl = absoluteSiteUrl(localizedPath("en", "/pricing")) ?? localizedPath("en", "/pricing");
  const arUrl = absoluteSiteUrl(localizedPath("ar", "/pricing")) ?? localizedPath("ar", "/pricing");
  const socialImage = absoluteSiteUrl(SOCIAL_IMAGES.pricing[locale]);
  const imageAlt = isArabic
    ? "غلاف خطط كربونة برسوم عن الاستدامة وإدارة الانبعاثات"
    : "CARBONA promotional AI and sustainability artwork with an illustrative dashboard";

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
      languages: { en: enUrl, ar: arUrl, "x-default": enUrl },
    },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true } },
    openGraph: {
      title,
      description,
      siteName: SITE_NAME,
      type: "website",
      locale: LOCALE_SEO[locale].ogLocale,
      alternateLocale: [LOCALE_SEO[locale].ogLocaleAlternate],
      url: canonicalUrl,
      ...(socialImage
        ? {
            images: [{
              url: socialImage,
              secureUrl: socialImage,
              type: "image/jpeg",
              ...SOCIAL_IMAGE_SIZE,
              alt: imageAlt,
            }],
          }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(socialImage ? { images: [{ url: socialImage, alt: imageAlt }] } : {}),
    },
  };
}

export function buildLandingStructuredData(locale: SupportedLocale) {
  const seo = LOCALE_SEO[locale];
  const logoUrl = absoluteSiteUrl("/mascot.png");
  const pageUrl = absoluteSiteUrl(localizedPath(locale, "/"));
  const rootUrl = SITE_URL ?? undefined;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        sameAs: organizationSocialUrls,
        ...(rootUrl ? { "@id": `${rootUrl}/#organization` } : {}),
        name: SITE_NAME,
        alternateName: "كربونة",
        email: "Carbona.info@gmail.com",
        telephone: "+20-11-5532-8297",
        description:
          "CARBONA (كربونة) is an Egyptian ClimateTech software platform that helps industrial businesses measure, analyze, report, and reduce their carbon footprint.",
        disambiguatingDescription:
          "Egyptian ClimateTech software platform for industrial Scope 1, 2, and 3 carbon-footprint management — distinct from unrelated consumer products and businesses with similar names.",
        areaServed: { "@type": "Country", name: "Egypt" },
        ...(rootUrl ? { url: rootUrl } : {}),
        ...(logoUrl ? { logo: logoUrl } : {}),
      },
      {
        "@type": "SoftwareApplication",
        ...(rootUrl ? { "@id": `${rootUrl}/#software` } : {}),
        name: "CARBONA — Carbon Footprint AI",
        applicationCategory: "BusinessApplication",
        operatingSystem: "Web",
        ...(pageUrl ? { url: pageUrl } : {}),
        inLanguage: locale,
        description: seo.description,
        ...(rootUrl ? { provider: { "@id": `${rootUrl}/#organization` } } : {}),
      },
      {
        "@type": "WebSite",
        ...(rootUrl ? { "@id": `${rootUrl}/#website` } : {}),
        name: SITE_NAME,
        alternateName: "كربونة",
        description: seo.description,
        inLanguage: locale,
        ...(rootUrl ? { url: rootUrl } : {}),
      },
      {
        "@type": "WebPage",
        ...(pageUrl ? { "@id": `${pageUrl}#webpage`, url: pageUrl } : {}),
        name: seo.title,
        description: seo.description,
        inLanguage: locale,
      },
    ],
  };
}

export function buildGalleryStructuredData(locale: SupportedLocale) {
  const pageUrl = absoluteSiteUrl(localizedPath(locale, "/gallery"));

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        ...(pageUrl ? { "@id": `${pageUrl}#webpage`, url: pageUrl } : {}),
        name: locale === "ar" ? "معرض صور كربونة" : "CARBONA Gallery",
        description:
          locale === "ar"
            ? "معرض مستقل لأعمال كربونة الترويجية ورسومات الاستدامة."
            : "A separate gallery of CARBONA promotional and sustainability artwork.",
        inLanguage: locale,
      },
      ...GALLERY_IMAGES.flatMap((image) => {
        const contentUrl = absoluteSiteUrl(image.path);
        return contentUrl
          ? [{
              "@type": "ImageObject",
              contentUrl,
              name: locale === "ar" ? image.nameAr : image.name,
              caption: locale === "ar" ? image.captionAr : image.caption,
              description: locale === "ar" ? image.descriptionAr : image.description,
              encodingFormat: "image/webp",
              width: image.width,
              height: image.height,
              inLanguage: locale,
              ...(pageUrl ? { mainEntityOfPage: pageUrl } : {}),
            }]
          : [];
      }),
    ],
  };
}

export function getGalleryImagePaths() {
  return GALLERY_IMAGES.map(({ path }) => path);
}

export function getSitemapAlternates() {
  const siteUrl = SITE_URL;
  if (!siteUrl) return undefined;
  const languages = Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, new URL(localizedPath(locale, "/"), siteUrl).toString()]),
  ) as Record<string, string>;
  languages["x-default"] = new URL(localizedPath(DEFAULT_LOCALE, "/"), siteUrl).toString();
  return { languages };
}
