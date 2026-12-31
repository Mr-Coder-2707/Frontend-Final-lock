import { notFound } from "next/navigation";
import { EditorialShell } from "@/components/site/editorial-shell";
import { articles, editorialMetadata } from "@/lib/public-editorial";
import { isSupportedLocale } from "@/lib/i18n/locales";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  return editorialMetadata(locale, "news", locale === "ar" ? "غرفة أخبار كربونة" : "CARBONA Newsroom", locale === "ar" ? "مقالات كربونة عن الاستدامة وإدارة الانبعاثات." : "CARBONA articles on industrial sustainability and emissions management.");
}
export default async function News({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const ar = locale === "ar";
  return <EditorialShell locale={locale} path="news">
    <p className="text-sm font-semibold">CARBONA</p>
    <h1 className="mt-4 text-4xl font-semibold md:text-6xl">{ar ? "غرفة أخبار كربونة" : "CARBONA Newsroom"}</h1>
    <p className="mt-5 max-w-2xl text-lg">{ar ? "مقالات عن كربونة وبيانات الكربون والاستدامة الصناعية." : "Explore articles about CARBONA, carbon data and industrial sustainability."}</p>
    <div className="mt-12 grid gap-5 md:grid-cols-3">
      {articles.map((article, i) => <article key={article.slug} className="rounded-2xl border border-[#173b29]/20 p-6">
        <p className="text-sm">{ar ? "مقال" : "Article"} {i + 1}</p>
        <h2 className="mt-4 text-xl font-semibold"><a className="underline underline-offset-4" href={`/${locale}/news/${article.slug}`}>{article.title[locale]}</a></h2>
        <p className="mt-3">{article.summary[locale]}</p>
      </article>)}
    </div>
  </EditorialShell>;
}
