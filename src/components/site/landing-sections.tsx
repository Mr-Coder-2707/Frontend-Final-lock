"use client";

import { useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Database,
  Factory,
  FileCheck2,
  FlaskConical,
  Gauge,
  Leaf,
  Lightbulb,
  Mail,
  Package,
  Phone,
  Scale,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { cn } from "@/lib/utils";
import { Reveal } from "./reveal";

const CONTACT_EMAIL = "Carbona.info@gmail.com";
const CONTACT_PHONE_DISPLAY = "+20 11 55328297";
const CONTACT_PHONE_TEL = "+201155328297";

function SectionHeader({
  eyebrow,
  title,
  lede,
}: {
  eyebrow: string;
  title: string;
  lede?: string;
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-forest-700">
        {eyebrow}
      </p>
      <h2 className="display mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      {lede ? <p className="mt-4 text-muted-foreground">{lede}</p> : null}
    </Reveal>
  );
}

/* ------------------------------------------------------------------ product */

const PRODUCT_ICONS = [Database, Gauge, Lightbulb, FileCheck2] as const;

export function ProductSection() {
  const { t } = useI18n();

  return (
    <section id="product" className="py-16 sm:py-20">
      <div className="shell">
        <SectionHeader
          eyebrow={t("landing.product.eyebrow")}
          title={t("landing.product.title")}
          lede={t("landing.product.subtitle")}
        />
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRODUCT_ICONS.map((Icon, index) => (
            <Reveal key={index} delay={index * 60} className="h-full">
              <div className="flex h-full flex-col rounded-xl border border-border bg-card p-5">
                <span className="grid size-10 place-items-center rounded-full bg-accent text-forest-700">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-4 font-semibold">
                  {t(`landing.product.steps.${index}.title`)}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {t(`landing.product.steps.${index}.desc`)}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- solutions */

const SOLUTION_ICONS = [Factory, Gauge, FlaskConical, Package] as const;

export function SolutionsSection() {
  const { t } = useI18n();

  return (
    <section id="solutions" className="bg-secondary/60 py-16 sm:py-20">
      <div className="shell">
        <SectionHeader
          eyebrow={t("landing.solutions.eyebrow")}
          title={t("landing.solutions.title")}
          lede={t("landing.solutions.subtitle")}
        />
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2">
          {SOLUTION_ICONS.map((Icon, index) => (
            <Reveal key={index} delay={index * 60} className="h-full">
              <div className="flex h-full items-start gap-4 rounded-xl border border-border bg-card p-5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-forest-800 text-[#f9f5ec]">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="font-semibold">{t(`landing.solutions.items.${index}.title`)}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t(`landing.solutions.items.${index}.desc`)}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- resources */

const RESOURCE_ICONS = [BookOpen, Scale, Leaf] as const;

export function ResourcesSection() {
  const { t } = useI18n();
  const [openSummary, setOpenSummary] = useState<number | null>(null);

  return (
    <section id="resources" className="py-16 sm:py-20">
      <div className="shell">
        <SectionHeader
          eyebrow={t("landing.resources.eyebrow")}
          title={t("landing.resources.title")}
        />
        <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {RESOURCE_ICONS.map((Icon, index) => (
            <Reveal key={index} delay={index * 60} className="h-full">
              <div className="flex h-full flex-col rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-forest-700">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                    {t(`landing.resources.items.${index}.tag`)}
                  </span>
                </div>
                <h3 className="display mt-4 text-xl font-semibold">
                  {t(`landing.resources.items.${index}.title`)}
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenSummary(index)}
                  className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-medium text-forest-700 transition-colors hover:text-forest-600"
                >
                  {t(`landing.resources.items.${index}.link`)}
                  <ArrowRight className="size-4 rtl-flip" aria-hidden="true" />
                </button>
              </div>
            </Reveal>
          ))}
        </div>
      </div>

      <Dialog
        open={openSummary !== null}
        onOpenChange={(open) => {
          if (!open) setOpenSummary(null);
        }}
      >
        {openSummary !== null ? (
          <DialogContent className="sm:max-w-lg">
            <DialogHeader className="sm:text-start">
              <span className="w-fit rounded-full bg-gold/15 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                {t(`landing.resources.items.${openSummary}.tag`)}
              </span>
              <DialogTitle className="display text-xl font-semibold leading-snug">
                {t(`landing.resources.items.${openSummary}.title`)}
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t(`landing.resources.summaries.${openSummary}`)}
            </p>
            <DialogFooter>
              <Button
                variant="outline"
                className="rounded-full bg-card"
                onClick={() => setOpenSummary(null)}
              >
                {t("common.close")}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </section>
  );
}

/* ----------------------------------------------------------------- pricing */

const FEATURE_COUNTS = [4, 5, 4] as const;

export function PricingSection() {
  const { t } = useI18n();

  const scrollToContact = () => {
    document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section id="pricing" className="bg-secondary/60 py-16 sm:py-20">
      <div className="shell">
        <SectionHeader
          eyebrow={t("landing.pricing.eyebrow")}
          title={t("landing.pricing.title")}
          lede={t("landing.pricing.subtitle")}
        />
        <div className="mt-12 grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
          {FEATURE_COUNTS.map((count, index) => {
            const featured = index === 1;
            const enterprise = index === 2;
            return (
              <Reveal key={index} delay={index * 60} className="h-full">
                <div
                  className={cn(
                    "relative flex h-full flex-col rounded-xl bg-card p-6",
                    featured ? "border-2 border-forest-700 shadow-md" : "border border-border",
                  )}
                >
                  {featured ? (
                    <span className="absolute -top-3 start-6 rounded-full bg-forest-800 px-3 py-1 text-xs font-semibold text-[#f9f5ec]">
                      {t("landing.pricing.mostPopular")}
                    </span>
                  ) : null}
                  <p className="text-lg font-semibold">{t(`landing.pricing.plans.${index}.name`)}</p>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="display text-3xl font-semibold">
                      {t(`landing.pricing.plans.${index}.price`)}
                    </span>
                    {!enterprise ? (
                      <span className="text-sm text-muted-foreground">
                        {t("landing.pricing.perMonth")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {t(`landing.pricing.plans.${index}.desc`)}
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {Array.from({ length: count }, (_, featureIndex) => (
                      <li
                        key={featureIndex}
                        className="flex items-start gap-2.5 text-sm text-foreground/85"
                      >
                        <Check
                          className="mt-0.5 size-4 shrink-0 text-forest-600"
                          aria-hidden="true"
                        />
                        <span>{t(`landing.pricing.plans.${index}.features.${featureIndex}`)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-6">
                    <Button
                      variant={featured ? "default" : "outline"}
                      className={cn("w-full rounded-full", !featured && "bg-card")}
                      onClick={enterprise ? scrollToContact : () => navigate("/pricing")}
                    >
                      {t(`landing.pricing.plans.${index}.cta`)}
                    </Button>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- contact */

export function ContactSection() {
  const { t } = useI18n();

  return (
    <section id="contact" className="py-16 sm:py-20">
      <div className="shell">
        <SectionHeader
          eyebrow={t("landing.contact.eyebrow")}
          title={t("landing.contact.title")}
          lede={t("landing.contact.subtitle")}
        />
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:max-w-2xl">
          <Reveal className="h-full">
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="flex h-full items-start gap-4 rounded-xl border border-border bg-card p-5 transition hover:border-forest-700/40"
            >
              <Mail className="mt-0.5 size-5 shrink-0 text-forest-700" aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold">{t("landing.contact.email")}</span>
                <span className="mt-1 truncate text-sm text-muted-foreground">
                  {CONTACT_EMAIL}
                </span>
              </span>
            </a>
          </Reveal>
          <Reveal delay={60} className="h-full">
            <a
              href={`tel:${CONTACT_PHONE_TEL}`}
              className="flex h-full items-start gap-4 rounded-xl border border-border bg-card p-5 transition hover:border-forest-700/40"
            >
              <Phone className="mt-0.5 size-5 shrink-0 text-forest-700" aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <span className="font-semibold">{t("landing.contact.phone")}</span>
                <span className="mt-1 text-sm text-muted-foreground" dir="ltr">
                  {CONTACT_PHONE_DISPLAY}
                </span>
              </span>
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
