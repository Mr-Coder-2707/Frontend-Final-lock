"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useSession } from "@/store/session";
import { cn } from "@/lib/utils";
import { subscriptionsApi } from "@/lib/api/subscriptions";
import { SUBSCRIPTION_PLANS, getSubscriptionPlan } from "@/lib/subscriptions/plans";
import type { BillingInterval, SubscriptionPlanId } from "@/lib/subscriptions/plans";
import type { SubscriptionSnapshot } from "@/lib/subscriptions/types";

function formatPrice(planId: SubscriptionPlanId, interval: BillingInterval, lang: "en" | "ar") {
  const plan = getSubscriptionPlan(planId);
  if (plan.id === "enterprise") return lang === "ar" ? "مخصص" : "Custom";
  const price = interval === "yearly" ? plan.yearlyPriceEgp : plan.monthlyPriceEgp;
  if (!price) return lang === "ar" ? "مجاني" : "Free";
  return lang === "ar"
    ? `${new Intl.NumberFormat("ar-EG").format(price)} ج.م`
    : `${new Intl.NumberFormat("en-EG").format(price)} EGP`;
}

export function PricingPage() {
  const { lang, t } = useI18n();
  const status = useSession((s) => s.status);
  const [interval, setInterval] = React.useState<BillingInterval>("monthly");
  const [snapshot, setSnapshot] = React.useState<SubscriptionSnapshot | null>(null);
  const [lookupFailed, setLookupFailed] = React.useState(false);

  React.useEffect(() => {
    if (status === "authenticated") {
      void subscriptionsApi.get().then(setSnapshot).catch(() => {
        setSnapshot(null);
        setLookupFailed(true);
      });
    }
  }, [status]);

  const currentPlan = snapshot?.subscription.planId;

  const choosePlan = (planId: SubscriptionPlanId) => {
    if (planId === "enterprise") {
      window.location.assign("mailto:Carbona.info@gmail.com?subject=CARBONA%20Enterprise%20Subscription");
      return;
    }
    if (planId === "free") {
      navigate(status === "authenticated" ? "/dashboard" : "/register/type");
      return;
    }
    navigate(`/checkout/${planId}/${interval}`);
  };

  return (
    <main className="min-h-svh bg-[radial-gradient(circle_at_top,_rgba(120,169,138,.16),_transparent_32rem)]">
      <header className="border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="shell flex h-16 items-center justify-between">
          <Button variant="ghost" onClick={() => navigate("/")}>
            <ArrowLeft className="rtl-flip" />
            {t("subscription.backToCarbona")}
          </Button>
          {status === "authenticated" ? (
            <Button variant="outline" onClick={() => navigate("/subscription")}>
              {t("subscription.manage")}
            </Button>
          ) : null}
        </div>
      </header>

      <div className="shell py-12 sm:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-forest-700/20 bg-forest-700/8 px-3 py-1 text-xs font-semibold text-forest-800 dark:border-emerald-700/40 dark:bg-emerald-950/50 dark:text-emerald-300">
            <Sparkles className="size-3.5" />
            {t("subscription.eyebrow")}
          </span>
          <h1 className="mt-5 text-balance text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("subscription.title")}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            {t("subscription.subtitle")}
          </p>
          {lookupFailed ? (
            <p role="status" className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground">
              {t("subscription.serviceUnavailable")}
            </p>
          ) : null}

          <div className="mx-auto mt-7 flex w-fit rounded-full border border-border bg-card p-1" role="group">
            {(["monthly", "yearly"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={interval === value}
                onClick={() => setInterval(value)}
                className={cn(
                  "rounded-full px-4 py-2 text-sm font-semibold transition",
                  interval === value
                    ? "bg-forest-800 text-[#f9f5ec] shadow-sm dark:bg-primary dark:text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {value === "monthly" ? t("subscription.monthly") : t("subscription.yearly")}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-4">
          {SUBSCRIPTION_PLANS.map((plan) => {
            const featured = plan.recommended;
            const isCurrent = currentPlan === plan.id;
            return (
              <motion.article
                key={plan.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "relative flex min-h-[420px] flex-col rounded-2xl bg-card p-6",
                  featured ? "border-2 border-forest-700 shadow-[0_20px_50px_-24px_rgba(15,61,46,.35)]" : "border border-border",
                )}
              >
                {featured ? (
                  <span className="absolute -top-3 start-6 rounded-full bg-forest-800 px-3 py-1 text-xs font-semibold text-[#f9f5ec] dark:bg-primary dark:text-primary-foreground">
                    {t("subscription.recommended")}
                  </span>
                ) : null}
                <p className="text-lg font-semibold">{plan.name[lang]}</p>
                <p className="mt-1 min-h-12 text-sm text-muted-foreground">{plan.description[lang]}</p>
                <div className="mt-5 min-h-12">
                  {plan.enterprise ? (
                    <span className="display text-3xl font-semibold">{plan.name[lang] === "Enterprise" ? "Custom" : "مخصص"}</span>
                  ) : (
                    <>
                      <span className="display text-3xl font-semibold">{formatPrice(plan.id, interval, lang)}</span>
                      {plan.monthlyPriceEgp !== 0 ? (
                        <span className="ms-1 text-sm text-muted-foreground">
                          {interval === "yearly" ? t("subscription.perYear") : t("subscription.perMonth")}
                        </span>
                      ) : null}
                    </>
                  )}
                </div>
                <ul className="mt-5 space-y-2.5">
                  {plan.features[lang].map((feature) => (
                    <li key={feature} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 size-4 shrink-0 text-forest-700 dark:text-emerald-400" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                {plan.plannedFeatures[lang].length ? (
                  <p className="mt-4 rounded-lg bg-amber-500/8 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    {t("subscription.plannedNotice")}
                  </p>
                ) : null}
                <div className="mt-auto pt-6">
                  <Button
                    variant={featured ? "default" : "outline"}
                    className="w-full"
                    onClick={() => choosePlan(plan.id)}
                    disabled={isCurrent && plan.id !== "free"}
                  >
                    {isCurrent
                      ? t("subscription.currentPlan")
                      : plan.enterprise
                        ? t("subscription.contactSales")
                        : plan.id === "free"
                          ? t("subscription.startFree")
                          : t("subscription.choosePlan")}
                    {!plan.enterprise ? <ArrowRight className="rtl-flip" /> : null}
                  </Button>
                </div>
              </motion.article>
            );
          })}
        </div>

        <div className="mt-12 overflow-hidden rounded-2xl border border-border bg-card">
          <div className="grid grid-cols-2 border-b border-border px-5 py-4 text-sm font-semibold sm:grid-cols-5">
            <span>{t("subscription.feature")}</span>
            {SUBSCRIPTION_PLANS.map((plan) => (
              <span key={plan.id} className={cn("text-start sm:text-center", plan.id === "enterprise" ? "hidden sm:block" : "")}>
                {plan.name[lang]}
              </span>
            ))}
          </div>
          {["Dashboard", "Emissions records", "Production monitoring", "Reports", "AI assistant"].map((feature, index) => (
            <div key={feature} className="grid grid-cols-2 border-b border-border/70 px-5 py-3 text-sm last:border-b-0 sm:grid-cols-5">
              <span className="text-muted-foreground">{index === 0 ? t("subscription.compareDashboard") : index === 1 ? t("subscription.compareRecords") : index === 2 ? t("subscription.compareProduction") : index === 3 ? t("subscription.compareReports") : t("subscription.compareAi")}</span>
              {SUBSCRIPTION_PLANS.map((plan) => (
                <span key={plan.id} className={cn("sm:text-center", plan.id === "enterprise" ? "hidden sm:block" : "")}>
                  <Check className="mx-auto size-4 text-forest-700 dark:text-emerald-400" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

export function CheckoutPage({ route }: { route: string }) {
  const { lang, t } = useI18n();
  const sessionStatus = useSession((s) => s.status);
  const [, , planSegment, intervalSegment] = route.split("/");
  const planId: SubscriptionPlanId =
    planSegment === "pro" || planSegment === "business" ? planSegment : "pro";
  const interval: BillingInterval = intervalSegment === "yearly" ? "yearly" : "monthly";
  const plan = getSubscriptionPlan(planId);

  React.useEffect(() => {
    if (sessionStatus === "unauthenticated") navigate("/login", true);
  }, [sessionStatus]);

  return (
    <main className="min-h-svh bg-secondary/40 px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Button variant="ghost" onClick={() => navigate("/pricing")}>
          <ArrowLeft className="rtl-flip" />
          {t("subscription.backToPlans")}
        </Button>
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <h1 className="text-2xl font-semibold">{t("subscription.checkoutUnavailableTitle")}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
              {t("subscription.checkoutUnavailableDesc")}
            </p>
            <p className="mt-4 text-sm font-medium">{t("subscription.noRealCharge")}</p>
            <Button className="mt-6" variant="outline" onClick={() => navigate("/pricing")}>
              {t("subscription.backToPlans")}
            </Button>
          </section>
          <aside className="h-fit rounded-2xl border border-border bg-card p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("subscription.orderSummary")}</p>
            <div className="mt-4 border-b border-border pb-5">
              <p className="text-xl font-semibold">{plan.name[lang]}</p>
              <p className="mt-1 text-sm text-muted-foreground">{interval === "yearly" ? t("subscription.yearlyBilling") : t("subscription.monthlyBilling")}</p>
            </div>
            <div className="mt-5 flex items-end justify-between">
              <span className="text-sm text-muted-foreground">{t("subscription.total")}</span>
              <span className="display text-2xl font-semibold">{formatPrice(planId, interval, lang)}</span>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

export function SubscriptionManagementPage() {
  const { lang, t, formatDate } = useI18n();
  const [snapshot, setSnapshot] = React.useState<SubscriptionSnapshot | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let active = true;
    subscriptionsApi.get()
      .then((result) => {
        if (active) setSnapshot(result);
      })
      .catch(() => {
        if (active) setSnapshot(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const plan = snapshot ? getSubscriptionPlan(snapshot.subscription.planId) : null;
  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-forest-700 dark:text-emerald-400">{t("subscription.managementEyebrow")}</p>
          <h1 className="mt-1 text-3xl font-semibold">{t("subscription.managementTitle")}</h1>
        </div>
        <Button variant="outline" onClick={() => navigate("/pricing")}>{t("subscription.viewPlans")}</Button>
      </div>

      {loading ? (
        <p className="mt-7 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
          {t("common.loading")}
        </p>
      ) : snapshot && plan ? (
        <>
          <div className="mt-7 grid gap-4 lg:grid-cols-[1.4fr_.6fr]">
            <section className="rounded-2xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">{t("subscription.currentPlan")}</p>
                  <h2 className="mt-1 text-2xl font-semibold">{plan.name[lang]}</h2>
                </div>
                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {t("subscription.activeStatus")}
                </span>
              </div>
              <dl className="mt-6 grid gap-4 sm:grid-cols-3">
                <div>
                  <dt className="text-xs text-muted-foreground">{t("subscription.billingInterval")}</dt>
                  <dd className="mt-1 font-medium">{snapshot.subscription.interval === "yearly" ? t("subscription.yearly") : t("subscription.monthly")}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("subscription.startDate")}</dt>
                  <dd className="mt-1 font-medium">{formatDate(snapshot.subscription.startDate)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{t("subscription.renewalDate")}</dt>
                  <dd className="mt-1 font-medium">{snapshot.subscription.renewalDate ? formatDate(snapshot.subscription.renewalDate) : t("subscription.notApplicable")}</dd>
                </div>
              </dl>
            </section>

            <aside className="rounded-2xl border border-border bg-card p-6">
              <p className="text-sm font-medium">{t("subscription.planActions")}</p>
              <Button className="mt-4 w-full" onClick={() => navigate("/pricing")}>
                {t("subscription.upgradeOrDowngrade")}
              </Button>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">{t("subscription.billingUnavailableNote")}</p>
            </aside>
          </div>

          <section className="mt-4 overflow-hidden rounded-2xl border border-border bg-card">
            <div className="border-b border-border px-6 py-4">
              <h2 className="font-semibold">{t("subscription.history")}</h2>
            </div>
            {snapshot.history.length ? (
              snapshot.history.map((entry) => (
                <div key={entry.id} className="flex items-center justify-between border-b border-border/70 px-6 py-4 text-sm last:border-b-0">
                  <div>
                    <p className="font-medium">{getSubscriptionPlan(entry.planId).name[lang]}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{entry.action === "CANCELED" ? t("subscription.historyCanceled") : t("subscription.historyActivated")}</p>
                  </div>
                  <time className="text-xs text-muted-foreground" dateTime={entry.createdAt}>{formatDate(entry.createdAt)}</time>
                </div>
              ))
            ) : (
              <p className="px-6 py-8 text-sm text-muted-foreground">{t("subscription.noHistory")}</p>
            )}
          </section>
        </>
      ) : (
          <p role="status" className="rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
            {t("subscription.serviceUnavailable")}
          </p>
      )}
    </main>
  );
}
