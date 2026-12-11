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
export const OG_IMAGE_PATH = "/earth-hero.png";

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
    title: "إدارة البصمة الكربونية للصناعة المصرية | كربونة",
    description:
      "تساعد كربونة الشركات الصناعية المصرية على حساب بصمتها الكربونية وفهمها وخفضها من خلال رؤى مدعومة بالذكاء الاصطناعي.",
    ogLocale: "ar_EG",
    ogLocaleAlternate: "en_US",
    ogAlt: "منصة كربونة لإدارة البصمة الكربونية",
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
  const socialImage = absoluteSiteUrl(OG_IMAGE_PATH);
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
      ...(socialImage ? { images: [{ url: socialImage, alt: seo.ogAlt }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      ...(socialImage ? { images: [socialImage] } : {}),
    },
  };
}

export function buildSubpageMetadata(locale: SupportedLocale, slugPath: string): Metadata {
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
        ...(rootUrl ? { "@id": `${rootUrl}/#organization` } : {}),
        name: SITE_NAME,
        email: "Carbona.info@gmail.com",
        ...(rootUrl ? { url: rootUrl } : {}),
        ...(logoUrl ? { logo: logoUrl } : {}),
      },
      {
        "@type": "WebSite",
        ...(rootUrl ? { "@id": `${rootUrl}/#website` } : {}),
        name: SITE_NAME,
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

export function getSitemapAlternates() {
  const siteUrl = SITE_URL;
  if (!siteUrl) return undefined;
  const languages = Object.fromEntries(
    SUPPORTED_LOCALES.map((locale) => [locale, new URL(localizedPath(locale, "/"), siteUrl).toString()]),
  ) as Record<string, string>;
  languages["x-default"] = new URL(localizedPath(DEFAULT_LOCALE, "/"), siteUrl).toString();
  return { languages };
}
