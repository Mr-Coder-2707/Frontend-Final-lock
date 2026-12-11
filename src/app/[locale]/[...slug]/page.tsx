import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AppRoot } from "@/components/app-root";
import {
  isKnownUnprefixedRoute,
  isSupportedLocale,
  localizedPath,
} from "@/lib/i18n/locales";
import { buildSubpageMetadata } from "@/lib/seo";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string[] }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) return {};
  const subPath = `/${slug.join("/")}`;
  if (!isKnownUnprefixedRoute(subPath)) return {};
  return buildSubpageMetadata(locale, subPath);
}

export default async function LocaleSubPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string[] }>;
}) {
  const { locale, slug } = await params;
  if (!isSupportedLocale(locale)) {
    notFound();
  }

  const subPath = `/${slug.join("/")}`;
  if (subPath === "/register") {
    redirect(localizedPath(locale, "/register/type"));
  }

  if (!isKnownUnprefixedRoute(subPath)) {
    notFound();
  }

  return <AppRoot />;
}
