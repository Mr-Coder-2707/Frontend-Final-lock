import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppRoot } from "@/components/app-root";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { buildLandingMetadata, buildLandingStructuredData } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  return buildLandingMetadata(locale);
}

export default async function LocaleHomePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const structuredData = buildLandingStructuredData(locale);

  return (
    <>
      <AppRoot />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
    </>
  );
}
