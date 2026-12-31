import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { EditorialShell } from "@/components/site/editorial-shell";
import { socialProfiles } from "@/lib/social-profiles";
import { editorialMetadata } from "@/lib/public-editorial";
import { isSupportedLocale } from "@/lib/i18n/locales";

type Props = { params: Promise<{ locale: string }> };
export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return {};
  return editorialMetadata(locale, "community", locale === "ar" ? "مجتمع كربونة — حساباتنا وأحدث أخبارنا" : "CARBONA Community — Official Social Media & Updates", locale === "ar" ? "تابع حسابات كربونة الرسمية وتعرّف على آخر أخبار المنصة." : "Find CARBONA's official social profiles and updates.");
}
export default async function Community({ params }: Props) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) notFound();
  const ar = locale === "ar";
  return <EditorialShell locale={locale} path="community">
    <p className="text-sm font-semibold tracking-wide text-[#59735e]">CARBONA / {ar ? "المجتمع" : "Community"}</p>
    <h1 className="mt-4 max-w-4xl text-4xl font-semibold tracking-tight md:text-6xl">{ar ? "مجتمع كربونة — حساباتنا وأحدث أخبارنا" : "CARBONA Community — Official Social Media & Updates"}</h1>
    <p className="mt-6 max-w-2xl text-lg leading-relaxed">{ar ? "تابع كربونة، منصة التكنولوجيا المناخية المصرية لإدارة البصمة الكربونية للصناعة، عبر حساباتها الرسمية." : "Follow CARBONA, the Egyptian ClimateTech platform for industrial carbon footprint management, through its official channels."}</p>
    <section className="mt-14">
      <h2 className="text-2xl font-semibold">{ar ? "الحسابات الرسمية" : "Official profiles"}</h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {socialProfiles.map(p => <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" aria-label={p.label[locale]} className="flex items-center justify-between rounded-2xl border border-[#173b29]/20 bg-white/60 p-6 transition-colors hover:bg-white">
          <span><strong className="block text-xl">{p.name}</strong><span className="mt-1 block text-sm">{p.username}</span></span>
          <ArrowUpRight aria-hidden="true" size={20} />
        </a>)}
      </div>
    </section>
    <section className="mt-14 border-t border-[#173b29]/20 pt-8">
      <h2 className="text-2xl font-semibold">{ar ? "المنشورات والفيديوهات" : "Posts and videos"}</h2>
      <p className="mt-3 max-w-2xl leading-relaxed">{ar ? "يمكنك مشاهدة المنشورات والفيديوهات المتاحة على الحسابات الرسمية أعلاه." : "Visit the official profiles above to view available posts and videos."}</p>
      <a className="mt-5 inline-block underline underline-offset-4" href={`/${locale}/gallery`}>{ar ? "معرض كربونة" : "Explore the gallery"}</a>
    </section>
  </EditorialShell>;
}
