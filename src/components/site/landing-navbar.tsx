"use client";

import { useState } from "react";
import { ArrowRight, Check, Globe, Menu } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useI18n } from "@/lib/i18n";
import { Link, navigate, SectionLink } from "@/lib/router";
import { useSession } from "@/store/session";
import { cn } from "@/lib/utils";

const NAV_SECTIONS = [
  { id: "product", key: "landing.nav.product" },
  { id: "solutions", key: "landing.nav.solutions" },
  { id: "resources", key: "landing.nav.resources" },
  { id: "pricing", key: "landing.nav.pricing" },
  { id: "contact", key: "landing.nav.contact" },
] as const;

const LANGUAGES = [
  { code: "en" as const, label: "English" },
  { code: "ar" as const, label: "العربية" },
];

export function LandingNavbar() {
  const { t, lang, setLang, dir } = useI18n();
  const status = useSession((s) => s.status);
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur">
      <nav aria-label="Primary" className="shell flex h-16 items-center justify-between gap-4">
        <Link
          href="/"
          className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={t("common.appName")}
        >
          <Logo tone="dark" size="sm" />
        </Link>

        {/* Desktop section links */}
        <div className="hidden items-center gap-7 lg:flex">
          {NAV_SECTIONS.map((section) => (
            <SectionLink
              key={section.id}
              id={section.id}
              className="text-sm font-medium text-foreground/75 transition-colors hover:text-forest-700"
            >
              {t(section.key)}
            </SectionLink>
          ))}
        </div>

        {/* Language + auth cluster */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="hidden rounded-full lg:inline-flex"
                aria-label={t("landing.nav.language")}
              >
                <Globe className="size-4" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tabular-nums">
                  {lang === "ar" ? "AR" : "EN"}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              {LANGUAGES.map((language) => (
                <DropdownMenuItem
                  key={language.code}
                  lang={language.code}
                  dir={language.code === "ar" ? "rtl" : "ltr"}
                  onClick={() => setLang(language.code)}
                >
                  <span className="flex-1">{language.label}</span>
                  {lang === language.code ? (
                    <Check className="size-4 text-forest-700" aria-hidden="true" />
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {status === "authenticated" ? (
            /* Inline dashboard CTA lives on ≥sm screens only; below sm the
               hamburger sheet carries it (keeps the 320–599px header row
               from overflowing). */
            <Button
              onClick={() => navigate("/dashboard")}
              className="hidden rounded-full sm:inline-flex"
            >
              {t("landing.nav.dashboard")}
              <ArrowRight className="rtl-flip" aria-hidden="true" />
            </Button>
          ) : (
            <div className="hidden items-center gap-2 sm:flex sm:gap-3">
              <Link
                href="/login"
                className="rounded-md px-2 py-1 text-sm font-medium text-foreground/75 transition-colors hover:text-forest-700 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {t("landing.nav.login")}
              </Link>
              <Button onClick={() => navigate("/register/type")} className="rounded-full">
                {t("common.getStarted")}
              </Button>
            </div>
          )}

          {/* Mobile menu trigger */}
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                aria-label={t("landing.nav.menu")}
                className="rounded-lg bg-forest-900 p-2.5 text-[#f9f5ec] hover:bg-forest-800 lg:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side={dir === "rtl" ? "left" : "right"} className="w-80 gap-0 p-0">
              <SheetTitle className="sr-only">{t("common.appName")}</SheetTitle>
              <div className="flex items-center border-b border-border/70 p-5 pe-14">
                <Logo tone="dark" size="sm" />
              </div>
              <div className="flex flex-col gap-1 p-4">
                {NAV_SECTIONS.map((section) => (
                  <SectionLink
                    key={section.id}
                    id={section.id}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground/80 transition-colors hover:bg-accent hover:text-forest-700"
                  >
                    {t(section.key)}
                  </SectionLink>
                ))}
              </div>
              <div className="mt-auto flex flex-col gap-4 border-t border-border/70 p-5">
                <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("landing.nav.language")}>
                  {LANGUAGES.map((language) => (
                    <Button
                      key={language.code}
                      variant={lang === language.code ? "default" : "outline"}
                      aria-pressed={lang === language.code}
                      lang={language.code}
                      onClick={() => setLang(language.code)}
                      className={cn("rounded-full", lang !== language.code && "bg-card")}
                    >
                      {language.label}
                    </Button>
                  ))}
                </div>
                {status === "authenticated" ? (
                  <Button
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/dashboard");
                    }}
                    className="rounded-full"
                  >
                    {t("landing.nav.dashboard")}
                    <ArrowRight className="rtl-flip" aria-hidden="true" />
                  </Button>
                ) : (
                  <div className="flex flex-col gap-2">
                    <Button
                      variant="outline"
                      className="rounded-full bg-card"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate("/login");
                      }}
                    >
                      {t("landing.nav.login")}
                    </Button>
                    <Button
                      onClick={() => {
                        setMenuOpen(false);
                        navigate("/register/type");
                      }}
                    >
                      {t("common.getStarted")}
                    </Button>
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  );
}
