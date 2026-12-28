"use client";

import * as React from "react";
import Image from "next/image";
import { ArrowLeft, Globe, ShieldCheck, Sprout, TrendingDown } from "lucide-react";
import { useI18n, type Lang } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Brand point icons, in the same order as auth.brand.points. */
const BRAND_POINT_ICONS = [TrendingDown, ShieldCheck, Sprout];

/** Small ghost language switcher — current language shown as EN / العربية. */
function LanguageMenu() {
  const { lang, setLang, t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-9 gap-1.5 px-2.5 text-sm font-medium"
          aria-label={t("auth.language.label")}
        >
          <Globe className="size-4 text-muted-foreground" aria-hidden="true" />
          {lang === "en" ? t("auth.language.shortEn") : t("auth.language.shortAr")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        <DropdownMenuRadioGroup
          value={lang}
          onValueChange={(value) => setLang(value as Lang)}
        >
          <DropdownMenuRadioItem value="en">{t("auth.language.en")}</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="ar">{t("auth.language.ar")}</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Shared auth layout — full-screen split with the forest brand panel
 * (hidden below lg) and a centered form column.
 */
export function AuthShell({
  children,
  showBack = false,
}: {
  children: React.ReactNode;
  showBack?: boolean;
}) {
  const { t } = useI18n();
  const brandLines = t("auth.brand.title").split("\n");

  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[1fr_1.1fr]">
      {/* Brand panel */}
      <aside className="relative hidden flex-col overflow-hidden bg-forest-950 lg:flex">
        <div className="px-10 pt-10 xl:px-14">
          <Logo tone="light" />
        </div>
        <div className="flex flex-1 flex-col justify-center px-10 py-10 xl:px-14">
          <h1 className="display text-4xl font-semibold leading-tight text-[#f9f5ec] xl:text-5xl">
            {brandLines.map((line, i) => (
              <span key={i} className="block">
                {line}
              </span>
            ))}
          </h1>
          <p className="mt-4 text-[#f9f5ec]/70">{t("auth.brand.subtitle")}</p>
          <ul className="mt-10 divide-y divide-[#f9f5ec]/15 border-y border-[#f9f5ec]/15">
            {BRAND_POINT_ICONS.map((Icon, i) => (
              <li key={i} className="flex items-center gap-4 py-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f9f5ec]/12 text-[#aeedd2]">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="flex flex-col">
                  <span className="font-medium text-[#f9f5ec]">
                    {t(`auth.brand.points.${i}.title`)}
                  </span>
                  <span className="text-sm text-[#f9f5ec]/60">
                    {t(`auth.brand.points.${i}.desc`)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="relative h-56 w-full shrink-0">
          <Image
            src="/nile-scene.png"
            alt=""
            fill
            sizes="44vw"
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-forest-950 to-transparent"
          />
        </div>
      </aside>

      {/* Form panel */}
      <div className="flex min-h-svh flex-col bg-background lg:min-h-0">
        <div className="flex items-center justify-between gap-4 px-5 pt-5 sm:px-8">
          {showBack ? (
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              aria-label={t("common.backToLogin")}
            >
              <ArrowLeft className="size-4 rtl-flip" aria-hidden="true" />
              {t("common.backToLogin")}
            </button>
          ) : (
            <span aria-hidden="true" />
          )}
          <LanguageMenu />
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10">
          <div className="mx-auto w-full max-w-md">{children}</div>
        </div>
      </div>
    </div>
  );
}
