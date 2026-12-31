import { Logo } from "@/components/shared/logo";
import { SocialLinks } from "./social-links";
import type { SupportedLocale } from "@/lib/i18n/locales";

export function EditorialShell({ locale, path, children }: { locale: SupportedLocale; path: string; children: React.ReactNode }) {
  const ar = locale === "ar";
  return <div className="min-h-screen bg-[#f8f6ef] text-[#173b29]" lang={locale} dir={ar ? "rtl" : "ltr"}>
    <header className="border-b border-[#173b29]/15">
      <nav className="shell flex flex-wrap items-center justify-between gap-5 py-5" aria-label={ar ? "التنقل الرئيسي" : "Main navigation"}>
        <a href={`/${locale}`}><Logo size="sm" /></a>
        <div className="flex flex-wrap gap-5 text-sm">
          <a href={`/${locale}/about`}>{ar ? "عن كربونة" : "About"}</a>
          <a href={`/${locale}/community`}>{ar ? "المجتمع" : "Community"}</a>
          <a href={`/${locale}/news`}>{ar ? "الأخبار" : "Newsroom"}</a>
          <a href={`/${ar ? "en" : "ar"}/${path}`} hrefLang={ar ? "en" : "ar"}>{ar ? "English" : "العربية"}</a>
        </div>
      </nav>
    </header>
    <main className="shell py-12 md:py-20">{children}</main>
    <footer className="bg-[#173b29] text-[#f8f6ef]">
      <div className="shell flex flex-wrap items-center justify-between gap-6 py-8">
        <a href={`/${locale}/about`}>{ar ? "عن كربونة" : "About CARBONA"}</a>
        <SocialLinks locale={locale} />
        <a href="mailto:Carbona.info@gmail.com">Carbona.info@gmail.com</a>
      </div>
    </footer>
  </div>;
}
