"use client";

import Image from "next/image";
import { useState } from "react";
import { Leaf } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { Logo } from "@/components/shared/logo";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { MonthlyRecord, ReportContent, ReportType } from "@/lib/api/types";

/**
 * Report preview helpers shared by the Reports page:
 * - buildLocalContent: computes a ReportContent from raw monthly records
 *   (mirrors the server-side calculation, used for the instant preview)
 * - ReportPreviewArticle: the printable <article class="print-report">.
 */

// ---------------------------------------------------------------------------
// Local preview builder
// ---------------------------------------------------------------------------

export type LocalReportConfig = {
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  scopes: number[];
  includeCharts: boolean;
  includeRecommendations: boolean;
  includeInsights: boolean;
};

export function buildLocalContent(
  records: MonthlyRecord[],
  config: LocalReportConfig,
  labelFor: (month: string) => string,
): ReportContent {
  const rows = records
    .filter((r) => r.month >= config.periodStart && r.month <= config.periodEnd)
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((r) => ({
      ...r,
      fuel: config.scopes.includes(1) ? r.fuel : 0,
      process: config.scopes.includes(1) ? r.process : 0,
      electricity: config.scopes.includes(2) ? r.electricity : 0,
      transport: config.scopes.includes(3) ? r.transport : 0,
      rawMaterials: config.scopes.includes(3) ? r.rawMaterials : 0,
      waste: config.scopes.includes(3) ? r.waste : 0,
    }));

  const sum = (sel: (r: MonthlyRecord) => number) => rows.reduce((a, r) => a + sel(r), 0);
  const totalCo2 = Math.round(sum((r) => r.fuel + r.process + r.electricity + r.transport + r.rawMaterials + r.waste));
  const scope1 = Math.round(sum((r) => r.fuel + r.process));
  const scope2 = Math.round(sum((r) => r.electricity));
  const scope3 = Math.round(sum((r) => r.transport + r.rawMaterials + r.waste));
  const energy = Math.round(sum((r) => r.energy));
  const output = Math.round(sum((r) => r.output));

  return {
    kpis: {
      totalCo2,
      scope1,
      scope2,
      scope3,
      energy,
      output,
      intensity: output > 0 ? Math.round((totalCo2 / output) * 100) / 100 : 0,
    },
    monthly: rows.map((r) => ({
      label: labelFor(r.month),
      scope1: Math.round(r.fuel + r.process),
      scope2: Math.round(r.electricity),
      scope3: Math.round(r.transport + r.rawMaterials + r.waste),
    })),
    includeCharts: config.includeCharts,
    includeRecommendations: config.includeRecommendations,
    includeInsights: config.includeInsights,
  };
}

/** Shape rendered by the preview article (generated report or local preview). */
export type PreviewReport = {
  id?: string;
  title: string;
  type: ReportType;
  periodStart: string;
  periodEnd: string;
  scopes: string;
  createdAt: string;
  content: ReportContent;
};

// ---------------------------------------------------------------------------
// Recommendation thumbnail (missing images fall back to a leaf badge)
// ---------------------------------------------------------------------------

function RecThumb({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !src) {
    return (
      <span
        className="flex h-10 w-12 shrink-0 items-center justify-center rounded-md bg-accent text-forest-700 dark:text-emerald-300"
        aria-hidden="true"
      >
        <Leaf className="size-4" />
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      width={96}
      height={80}
      onError={() => setFailed(true)}
      className="h-10 w-12 shrink-0 rounded-md object-cover"
    />
  );
}

// ---------------------------------------------------------------------------
// Printable report article
// ---------------------------------------------------------------------------

const KIND_DOT: Record<string, string> = {
  success: "bg-forest-600 dark:bg-emerald-400",
  warning: "bg-gold",
  info: "bg-muted-foreground/50",
};

export function ReportPreviewArticle({
  report,
  companyName,
  location,
  className,
}: {
  report: PreviewReport;
  companyName: string;
  location: string;
  className?: string;
}) {
  const { t, formatNumber, formatDate, formatPeriod } = useI18n();
  const { content } = report;
  const k = content.kpis;
  const scopeList = report.scopes
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const isEnergy = report.type === "energy";

  const sections: { on: boolean; label: string }[] = [
    { on: content.includeCharts, label: t("reports.preview.sectionCharts") },
    { on: content.includeRecommendations, label: t("reports.preview.sectionRecommendations") },
    { on: content.includeInsights, label: t("reports.preview.sectionInsights") },
  ];
  const hasSections = sections.some((s) => s.on);

  return (
    <article className={cn("print-report rounded-xl border bg-card p-6 text-foreground sm:p-8", className)}>
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Logo size="sm" />
        <p className="text-xs text-muted-foreground">
          {t("reports.preview.generated", { date: formatDate(report.createdAt) })}
        </p>
      </div>

      <h2 className="display mt-6 text-2xl font-semibold tracking-tight">{report.title}</h2>
      <p className="mt-1 font-medium">{companyName}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t("reports.preview.reportingPeriod", {
          period: formatPeriod(report.periodStart, report.periodEnd),
          months: content.monthly.length,
          location,
          scopes: scopeList.join(", "),
        })}
      </p>

      {hasSections && (
        <p className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {t("reports.preview.sectionsNote")}
          {sections
            .filter((s) => s.on)
            .map((s) => (
              <span
                key={s.label}
                className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-forest-700 dark:text-emerald-300"
              >
                {s.label}
              </span>
            ))}
        </p>
      )}

      {/* Headline stat */}
      <div className="mt-6 border-t border-border pt-6">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          {t("reports.preview.totalEmissions")}
        </p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="display text-3xl font-semibold tracking-tight">{formatNumber(k.totalCo2)}</span>
          <span className="text-sm font-medium text-muted-foreground">{t("common.units.tco2e")}</span>
        </p>
      </div>

      {/* Trio — scope breakdown, or energy / production / intensity */}
      <div className="mt-4 grid grid-cols-3 gap-4 rounded-lg border border-border p-4">
        {(isEnergy
          ? [
              { label: t("reports.preview.energyTotal"), value: k.energy, unit: t("common.units.mwh") },
              { label: t("reports.preview.productionTotal"), value: k.output, unit: t("common.units.tonnes") },
              { label: t("reports.preview.intensity"), value: k.intensity, unit: "tCO₂e/t" },
            ]
          : [
              { label: t("common.scopes.1"), value: k.scope1, unit: t("common.units.tco2e") },
              { label: t("common.scopes.2"), value: k.scope2, unit: t("common.units.tco2e") },
              { label: t("common.scopes.3"), value: k.scope3, unit: t("common.units.tco2e") },
            ]
        ).map((cell) => (
          <div key={cell.label} className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
              {cell.label}
            </p>
            <p className="mt-1 flex flex-wrap items-baseline gap-1">
              <span className="display text-xl font-semibold tracking-tight">{formatNumber(cell.value)}</span>
              <span className="text-[11px] text-muted-foreground">{cell.unit}</span>
            </p>
          </div>
        ))}
      </div>

      {/* Methodology */}
      <div className="mt-4 rounded-lg bg-muted/50 p-4">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          {t("reports.preview.methodology")}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{t("reports.preview.methodologyText")}</p>
      </div>

      {/* Charts */}
      {content.includeCharts && content.monthly.length > 0 && (
        <div className="mt-6">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            {t("reports.preview.chartsTitle")}
          </p>
          <div className="mt-3 h-40 text-muted-foreground">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={content.monthly} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  interval="preserveStartEnd"
                  minTickGap={16}
                />
                <YAxis hide />
                <Bar dataKey="scope1" stackId="scopes" fill="var(--chart-1)" radius={[0, 0, 0, 0]} />
                <Bar dataKey="scope2" stackId="scopes" fill="var(--chart-3)" />
                <Bar dataKey="scope3" stackId="scopes" fill="var(--chart-5)" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Recommendations */}
      {content.includeRecommendations && content.recommendations && content.recommendations.length > 0 && (
        <div className="mt-6">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            {t("reports.preview.recommendationsTitle")}
          </p>
          <ul className="mt-3 space-y-3">
            {content.recommendations.map((rec) => (
              <li key={rec.titleKey} className="flex items-start gap-3">
                <RecThumb src={rec.image} />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t(rec.titleKey)}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t(rec.textKey)}</p>
                  <p className="mt-1 text-xs font-medium text-forest-700 dark:text-emerald-300">
                    {t("dashboard.recommendations.savings", { v: formatNumber(rec.savingsPerYear) })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Insights */}
      {content.includeInsights && content.insights && content.insights.length > 0 && (
        <div className="mt-6">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            {t("reports.preview.insightsTitle")}
          </p>
          <ul className="mt-3 space-y-2.5">
            {content.insights.map((ins) => {
              const params: Record<string, string | number> = { ...ins.params };
              if (typeof params.dir === "string") {
                params.dir = t(`dashboard.insights.dir${params.dir === "down" ? "Down" : "Up"}`);
              }
              return (
                <li key={ins.titleKey + ins.textKey} className="flex items-start gap-2.5">
                  <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KIND_DOT[ins.kind] ?? KIND_DOT.info)} aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{t(ins.titleKey, ins.params)}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t(ins.textKey, params)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </article>
  );
}
