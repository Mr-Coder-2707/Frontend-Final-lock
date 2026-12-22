import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/shared/logo";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { SITE_URL } from "@/lib/site";
import { teamContent } from "@/lib/team-content";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  return {
    title: teamContent[locale].about,
    description: teamContent[locale].intro,
    alternates: {
      canonical: new URL(`/${locale}/about`, SITE_URL).toString(),
      languages: {
        en: new URL("/en/about", SITE_URL).toString(),
        ar: new URL("/ar/about", SITE_URL).toString(),
      },
    },
  };
}

export default async function AboutPage({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const c = teamContent[locale];
  return <div className="min-h-svh bg-cream text-forest-900">
    <header className="border-b border-border"><nav className="shell flex items-center justify-between py-4" aria-label={locale === "ar" ? "التنقل الرئيسي" : "Main navigation"}>
      <a href={`/${locale}`} aria-label={c.home}><Logo size="sm" /></a>
      <a className="underline underline-offset-4" href={`/${locale}/team`}>{c.team}</a>
    </nav></header>
    <main className="shell max-w-3xl py-16 sm:py-24">
      <h1 className="text-4xl font-semibold sm:text-6xl">{c.about}</h1>
      <p className="mt-6 text-lg leading-relaxed">{c.intro}</p>
      <h2 className="mt-10 text-2xl font-semibold">{c.mission}</h2>
      <p className="mt-3 leading-relaxed">{c.missionText}</p>
      <a className="mt-8 inline-block rounded-full bg-forest-900 px-6 py-3 text-cream" href={`/${locale}/team`}>{c.team}</a>
    </main>
  </div>;
}
