import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Logo } from "@/components/shared/logo";
import { GalleryVisuals } from "@/components/site/gallery-visuals";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { buildGalleryMetadata, buildGalleryStructuredData } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  return buildGalleryMetadata(locale);
}

export default async function GalleryPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();

  const homeLabel = locale === "ar" ? "العودة إلى الرئيسية" : "Back to home";
  const structuredData = buildGalleryStructuredData(locale);

  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border/70 bg-background">
        <div className="shell flex min-h-16 items-center justify-between gap-4 py-3">
          <a
            href={`/${locale}`}
            aria-label={homeLabel}
            className="rounded-md focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Logo tone="dark" size="sm" />
          </a>
          <a
            href={`/${locale}`}
            className="rounded-full border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            {homeLabel}
          </a>
        </div>
      </header>
      <main id="main-content">
        <GalleryVisuals locale={locale} />
      </main>
      <footer className="shell border-t border-border py-6 text-sm text-muted-foreground">
        <a href={`/${locale}`} className="underline-offset-4 hover:underline">
          {homeLabel}
        </a>
      </footer>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
    </div>
  );
}
