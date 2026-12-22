import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TeamPage } from "@/components/site/team-page";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { teamMetadata, teamStructuredData } from "@/lib/team-seo";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return isSupportedLocale(locale) ? teamMetadata(locale) : {};
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  return <>
    <TeamPage locale={locale} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{
      __html: JSON.stringify(teamStructuredData(locale)).replace(/</g, "\\u003c"),
    }} />
  </>;
}
