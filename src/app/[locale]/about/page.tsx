import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AboutPage } from "@/components/site/about-page";
import { aboutMetadata, aboutStructuredData } from "@/lib/about-seo";
import { isSupportedLocale } from "@/lib/i18n/locales";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isSupportedLocale(locale) ? aboutMetadata(locale) : {};
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  return <>
    <AboutPage locale={locale} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify(aboutStructuredData(locale)).replace(/</g, "\\u003c"),
    }} />
  </>;
}
