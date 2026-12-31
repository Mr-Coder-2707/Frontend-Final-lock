import { notFound } from "next/navigation";
import { EditorialShell } from "@/components/site/editorial-shell";
import { articles, editorialMetadata } from "@/lib/public-editorial";
import { isSupportedLocale } from "@/lib/i18n/locales";
import { SITE_URL } from "@/lib/site";

type Props = { params: Promise<{ locale: string; slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { locale, slug } = await params;
  const article = articles.find(a => a.slug === slug);
  if (!isSupportedLocale(locale) || !article) return {};
  return editorialMetadata(locale, `news/${slug}`, article.title[locale], article.summary[locale]);
}
export default async function Article({ params }: Props) {
  const { locale, slug } = await params;
  const article = articles.find(a => a.slug === slug);
  if (!isSupportedLocale(locale) || !article) notFound();
  const url = new URL(`/${locale}/news/${slug}`, SITE_URL).toString();
  const data = {
    "@context": "https://schema.org", "@graph": [
      { "@type": "Article", headline: article.title[locale], description: article.summary[locale], inLanguage: locale, mainEntityOfPage: url, author: { "@id": SITE_URL + "/#organization" } },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: locale === "ar" ? "الأخبار" : "Newsroom", item: new URL(`/${locale}/news`, SITE_URL).toString() },
        { "@type": "ListItem", position: 2, name: article.title[locale], item: url },
      ] },
    ],
  };
  return <EditorialShell locale={locale} path={`news/${slug}`}>
    <article className="mx-auto max-w-3xl">
      <nav aria-label={locale === "ar" ? "مسار التنقل" : "Breadcrumb"}><a className="underline" href={`/${locale}/news`}>{locale === "ar" ? "غرفة الأخبار" : "Newsroom"}</a></nav>
      <h1 className="mt-8 text-4xl font-semibold md:text-6xl">{article.title[locale]}</h1>
      <p className="mt-4 text-sm">CARBONA</p>
      {article.body[locale].map(p => <p key={p} className="mt-6 text-lg leading-relaxed">{p}</p>)}
      <a className="mt-8 inline-block underline" href={`/${locale}/about`}>{locale === "ar" ? "عن كربونة" : "About CARBONA"}</a>
    </article>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
  </EditorialShell>;
}
