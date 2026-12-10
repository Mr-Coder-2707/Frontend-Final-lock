"use client";

import dynamic from "next/dynamic";
import {
  ArrowRight,
  Calculator,
  FileText,
  Landmark,
  Leaf,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useSession } from "@/store/session";
import { Reveal } from "./reveal";
import { HeroBackdrop } from "./hero-backdrop";

const CAPABILITY_ICONS = [Calculator, Sparkles, Landmark, FileText] as const;

// WebGL globe lives in its own client chunk (three.js is heavy).
const EarthGlobe = dynamic(() => import("./earth-globe"), { ssr: false });

export function LandingHero() {
  const { t } = useI18n();
  const enterPreview = useSession((state) => state.enterPreview);

  return (
    <section id="top" className="relative overflow-hidden">
      {/* Organic cream washes — the brand wave motif */}
      <HeroBackdrop />

      <div className="relative flex min-h-[92svh] flex-col">
        <div className="shell flex flex-1 flex-col">
          <div className="grid flex-1 items-center gap-10 pb-12 pt-28 sm:pb-16 lg:grid-cols-2 lg:gap-8">
            {/* Copy */}
            <div className="max-w-2xl">
              <Reveal>
                <span className="inline-flex items-center gap-2.5 rounded-full border border-border/80 bg-card py-1.5 pe-4 ps-1.5 text-sm font-medium shadow-sm">
                  <span className="grid size-7 place-items-center rounded-full bg-accent text-forest-700">
                    <Leaf className="size-4" aria-hidden="true" />
                  </span>
                  {t("landing.hero.badge")}
                </span>
              </Reveal>
              <Reveal delay={70}>
                <h1 className="display mt-6 text-4xl font-semibold leading-[1.06] tracking-tight sm:text-5xl lg:text-[56px]">
                  {t("landing.hero.titleA")}{" "}
                  <span className="text-forest-700">{t("landing.hero.titleB")}</span>
                </h1>
              </Reveal>
              <Reveal delay={140}>
                <p className="mt-5 max-w-xl text-base text-foreground/75 sm:text-lg">
                  {t("landing.hero.subtitle")}
                </p>
              </Reveal>
              <Reveal delay={200}>
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => navigate("/register/type")}
                    className="h-12 rounded-full px-6"
                  >
                    {t("landing.hero.getStarted")}
                    <ArrowRight className="rtl-flip" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      enterPreview();
                      navigate("/dashboard");
                    }}
                    className="h-12 rounded-full bg-card px-6"
                  >
                    {t("landing.hero.watchDemo")}
                  </Button>
                </div>
              </Reveal>
            </div>

            {/* Earth — 3D globe with Egypt highlighted, floating above a soft shadow */}
            <Reveal delay={150} className="relative mx-auto w-full max-w-[260px] sm:max-w-[350px] lg:max-w-[420px]">
              <div
                role="region"
                aria-label={`${t("landing.hero.earthAlt")}. ${t("landing.hero.earthHint")}`}
                className="relative aspect-square animate-[globe-idle_7s_ease-in-out_infinite]"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-x-[14%] bottom-[1%] h-[7%] rounded-[50%] bg-forest-950/15 blur-lg"
                />
                <EarthGlobe className="absolute inset-0" />
              </div>
            </Reveal>
          </div>

          {/* Key capabilities */}
          <div className="relative z-10 pb-10 sm:pb-14">
            <div role="region" aria-label={t("landing.capabilities.title")}>
              <h2 className="sr-only">{t("landing.capabilities.title")}</h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {CAPABILITY_ICONS.map((Icon, index) => (
                  <Reveal key={index} delay={index * 60} className="h-full">
                    <div className="flex h-full items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-forest-700">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">
                          {t(`landing.capabilities.items.${index}.title`)}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t(`landing.capabilities.items.${index}.desc`)}
                        </p>
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

    </section>
  );
}
