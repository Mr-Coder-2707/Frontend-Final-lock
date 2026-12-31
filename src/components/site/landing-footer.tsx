"use client";

import { Mail, Phone } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { useI18n } from "@/lib/i18n";
import { Link, SectionLink } from "@/lib/router";
import { Reveal } from "./reveal";
import { SocialLinks } from "./social-links";

const FOOTER_SECTIONS = [
  { id: "product", key: "landing.footer.nav.product" },
  { id: "solutions", key: "landing.footer.nav.solutions" },
  { id: "resources", key: "landing.footer.nav.resources" },
  { id: "pricing", key: "landing.footer.nav.pricing" },
  { id: "contact", key: "landing.footer.nav.contact" },
] as const;

export function LandingFooter() {
  const { t, lang } = useI18n();

  return (
    <footer className="bg-forest-950 text-[#f9f5ec]">
      <div className="shell pb-6 pt-12">
        <Reveal>
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <Logo tone="light" />
              <p className="mt-4 max-w-xs text-sm text-[#f9f5ec]/70">{t("landing.footer.tagline")}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <Link
                href="/login"
                className="text-sm text-[#f9f5ec]/80 transition-colors hover:text-[#f9f5ec]"
              >
                {t("landing.footer.login")}
              </Link>
              <Link
                href="/register/type"
                className="text-sm text-[#f9f5ec]/80 transition-colors hover:text-[#f9f5ec]"
              >
                {t("landing.footer.createAccount")}
              </Link>
            </div>
          </div>
        </Reveal>

        <div className="mt-10 grid grid-cols-2 gap-x-6 gap-y-3 sm:flex sm:flex-wrap sm:justify-start sm:gap-y-2 lg:justify-end">
          <a href={`/${lang}/about`} className="text-sm text-[#f9f5ec]/75 transition-colors hover:text-[#f9f5ec]">
            {lang === "ar" ? "عن كربونة" : "About CARBONA"}
          </a>
          <a href={`/${lang}/team`} className="text-sm text-[#f9f5ec]/75 transition-colors hover:text-[#f9f5ec]">
            {lang === "ar" ? "تعرّف على الفريق" : "Meet the Team"}
          </a>
          <Link
            href={`/${lang}/gallery`}
            className="text-sm text-[#f9f5ec]/75 transition-colors hover:text-[#f9f5ec]"
          >
            {lang === "ar" ? "معرض الصور" : "Gallery"}
          </Link>
          <a href={`/${lang}/community`}>{lang === "ar" ? "المجتمع" : "Community"}</a>
          <a href={`/${lang}/news`}>{lang === "ar" ? "غرفة الأخبار" : "Newsroom"}</a>
          {FOOTER_SECTIONS.map((section) => (
            <SectionLink
              key={section.id}
              id={section.id}
              className="text-sm text-[#f9f5ec]/75 transition-colors hover:text-[#f9f5ec]"
            >
              {t(section.key)}
            </SectionLink>
          ))}
        </div>

        <div className="mt-6 border-t border-cream/15 pt-6">
          <ul className="grid gap-y-3 text-sm text-[#f9f5ec]/70 sm:grid-cols-2 sm:gap-x-6">
            <li className="flex min-w-0 items-center gap-2">
              <Mail className="size-4 shrink-0" aria-hidden="true" />
              <a
                href="mailto:Carbona.info@gmail.com"
                className="break-all transition-colors hover:text-[#f9f5ec] sm:break-normal"
              >
                Carbona.info@gmail.com
              </a>
            </li>
            <li className="flex items-center gap-2">
              <Phone className="size-4 shrink-0" aria-hidden="true" />
              <a href="tel:+201155328297" className="transition-colors hover:text-[#f9f5ec]" dir="ltr">
                +20 11 55328297
              </a>
            </li>
          </ul>
        </div>

        <div className="mt-6 text-sm"><SocialLinks locale={lang} /></div>
        <p className="mt-6 border-t border-[#f9f5ec]/15 pt-5 text-xs text-[#f9f5ec]/60">
          {t("landing.footer.copyright")}
        </p>
      </div>
    </footer>
  );
}
