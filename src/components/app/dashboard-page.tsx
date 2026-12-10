"use client";

import * as React from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Factory,
  Info,
  Sparkles,
  TrendingDown,
  Zap,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useToast } from "@/hooks/use-toast";
import { analyticsApi, type DashboardPeriod } from "@/lib/api/analytics";
import type { Insight } from "@/lib/api/types";
import { useSession } from "@/store/session";
import { carbonaApi } from "@/lib/api/carbona";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  IconCircle,
  KpiCard,
  StatusBadge,
} from "@/components/shared/primitives";
import { PageHeader } from "@/components/shared/page-header";

// ---------------------------------------------------------------------------

const PERIOD_OPTIONS: { value: DashboardPeriod; labelKey: string }[] = [
  { value: "all", labelKey: "dashboard.ranges.all" },
  { value: "y2025", labelKey: "dashboard.ranges.y2025" },
  { value: "y2024", labelKey: "dashboard.ranges.y2024" },
  { value: "last6", labelKey: "dashboard.ranges.last6" },
  { value: "last3", labelKey: "dashboard.ranges.last3" },
];

/** Donut/legend colors assigned to sources by size rank (sorted desc by value). */
const SOURCE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-5)",
  "var(--chart-4)",
  "var(--border)",
];

const TREND_LEGEND = [
  { key: "s1", color: "var(--chart-1)" },
  { key: "s2", color: "var(--chart-3)" },
  { key: "s3", color: "var(--chart-5)" },
] as const;

const ENERGY_LEGEND = [
  { key: "electricity", color: "var(--chart-2)" },
  { key: "thermal", color: "var(--chart-3)" },
] as const;

const INSIGHT_ICONS: Record<
  Insight["kind"],
  { icon: LucideIcon; tone: "sage" | "gold" | "red" | "blue" }
> = {
  info: { icon: Info, tone: "blue" },
  success: { icon: CheckCircle2, tone: "sage" },
  warning: { icon: AlertTriangle, tone: "gold" },
};

const EFFORT_KEYS: Record<string, string> = {
  high: "dashboard.recommendations.effortHigh",
  medium: "dashboard.recommendations.effortMedium",
  low: "dashboard.recommendations.effortLow",
};

const TOOLTIP_STYLE: React.CSSProperties = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  fontSize: 12,
  color: "var(--popover-foreground)",
};

const TOOLTIP_CURSOR = { fill: "color-mix(in srgb, var(--foreground) 6%, transparent)" };

/** Number formatter for chart tooltips (accepts recharts' loose value type). */
function asNumber(value: unknown): number {
  return typeof value === "number" ? value : Number(value) || 0;
}

// ------------------------------------------------------------- local pieces

function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "min-w-0 overflow-hidden rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(22,36,27,0.05)]",
        className,
      )}
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </header>
      {children}
    </section>
  );
}

/** Recommendation thumbnail — falls back gracefully if the asset is missing. */
function RecImage({ src, alt }: { src: string; alt: string }) {
  const FALLBACK = "/thumb-kiln.png";
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const current = failedSrc === src ? FALLBACK : src;

  if (!current || (failedSrc === src && src === FALLBACK)) {
    return <div className="h-14 w-16 shrink-0 rounded-lg border border-border bg-accent" />;
  }

  return (
    <Image
      src={current}
      alt={alt}
      width={64}
      height={56}
      className="h-14 w-16 shrink-0 rounded-lg border border-border object-cover"
      onError={() => setFailedSrc(src)}
    />
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="border-b border-border bg-background/95">
        <div className="flex items-center justify-between px-4 py-6 lg:px-8">
          <div className="space-y-2">
            <Skeleton className="h-8 w-56" />
            <Skeleton className="h-4 w-80" />
          </div>
          <Skeleton className="hidden h-9 w-52 sm:block" />
        </div>
      </div>
      <div className="flex flex-col gap-4 px-4 py-6 lg:gap-6 lg:px-8">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[118px] rounded-xl" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
          <Skeleton className="h-[420px] rounded-xl lg:col-span-2" />
          <Skeleton className="h-[420px] rounded-xl" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <Skeleton className="h-[340px] rounded-xl" />
          <Skeleton className="h-[340px] rounded-xl" />
        </div>
        <div className="grid gap-4 lg:grid-cols-3 lg:gap-6">
          <Skeleton className="h-[280px] rounded-xl lg:col-span-2" />
          <Skeleton className="h-[280px] rounded-xl" />
        </div>
      </div>
    </div>
  );
}

// --------------------------------------------------------------- the page

export function DashboardPage() {
  const { t, formatNumber, formatCompact, formatDate } = useI18n();
  const { toast } = useToast();
  const previewMode = useSession((state) => state.previewMode);

  const [period, setPeriod] = React.useState<DashboardPeriod>("all");
  const [granularity, setGranularity] = React.useState<"monthly" | "quarterly">("monthly");
  const [showAllActivity, setShowAllActivity] = React.useState(false);

  const healthQuery = useQuery({
    queryKey: ["carbona-health"],
    queryFn: carbonaApi.health,
    staleTime: 15_000,
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["dashboard", period, granularity],
    queryFn: () => analyticsApi.dashboard(period, granularity),
  });

  // Surface failures once per error episode (avoid toast spam on refetches).
  const errorToasted = React.useRef(false);
  React.useEffect(() => {
    if (isError) {
      if (!errorToasted.current) {
        errorToasted.current = true;
        toast({ title: t("common.error"), variant: "destructive" });
      }
    } else {
      errorToasted.current = false;
    }
  }, [isError, toast, t]);

  if (isLoading) return <DashboardSkeleton />;

  if (isError || !data) {
    return (
      <div className="px-4 py-10 lg:px-8">
        <EmptyState
          icon={<AlertTriangle className="size-5" aria-hidden="true" />}
          title={t("common.error")}
          action={
            <Button variant="outline" onClick={() => void refetch()}>
              {t("common.retry")}
            </Button>
          }
        />
      </div>
    );
  }

  if (data.months.count === 0) {
    return (
      <>
        <PageHeader
          photoAccent
          title={t("dashboard.title")}
          description={t("app.pageDescriptions.dashboard")}
        />
        <div className="px-4 py-6 lg:px-8">
          <EmptyState
            icon={<Database className="size-5" aria-hidden="true" />}
            title={t("dashboard.empty")}
            action={<Button onClick={() => navigate("/records")}>{t("app.nav.records")}</Button>}
          />
        </div>
      </>
    );
  }

  const kpis = data.kpis;
  const sourceRows = data.sources.map((s, i) => ({
    ...s,
    name: t(`common.sources.${s.key}`),
    color: SOURCE_COLORS[i % SOURCE_COLORS.length],
  }));
  const visibleActivity = showAllActivity ? data.activity : data.activity.slice(0, 5);
  const canToggleActivity = data.activity.length > 5;

  return (
    <div className="flex min-w-0 flex-col">
      <PageHeader
        photoAccent
        title={t("dashboard.title")}
        description={t("app.pageDescriptions.dashboard")}
        actions={
          <Select value={period} onValueChange={(value) => setPeriod(value as DashboardPeriod)}>
            <SelectTrigger className="w-[220px]" aria-label={t("dashboard.dateRange")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {t(opt.labelKey)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 py-6 lg:gap-6 lg:px-8">
        {previewMode ? (
          <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground" role="note">
            {t("dashboard.previewBackend")}
          </div>
        ) : (
          <div className={cn(
            "flex items-center justify-between rounded-lg border px-4 py-3 text-sm",
            healthQuery.isError ? "border-destructive/40 bg-destructive/5 text-destructive" :
            healthQuery.data?.status === "degraded" ? "border-amber-500/40 bg-amber-500/5 text-amber-700" :
            "border-emerald-500/30 bg-emerald-500/5 text-emerald-700",
          )}>
            <span>
              {healthQuery.isPending ? "Checking Carbona backend…" :
                healthQuery.isError ? "Carbona backend unavailable" :
                healthQuery.data?.status === "degraded" ? "Carbona backend degraded" :
                "Carbona backend healthy"}
            </span>
            <Button variant="outline" size="sm" onClick={() => void healthQuery.refetch()}>
              {t("common.retry")}
            </Button>
          </div>
        )}
        {/* ------------------------------------------------ KPI cards */}
        <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            icon={<Cloud className="size-5" aria-hidden="true" />}
            label={t("dashboard.kpis.totalCo2")}
            value={formatNumber(kpis.totalCo2)}
            unit="tCO₂e"
            delta={null}
            sub={t("dashboard.kpis.scopeSplit", {
              s1: formatCompact(kpis.scope1),
              s2: formatCompact(kpis.scope2),
              s3: formatCompact(kpis.scope3),
            })}
          />
          <KpiCard
            icon={<TrendingDown className="size-5" aria-hidden="true" />}
            label={t("dashboard.kpis.reduction")}
            value={`${formatNumber(kpis.reductionPct)}%`}
            delta={null}
            sub={t("dashboard.kpis.reductionNote")}
          />
          <KpiCard
            icon={<Zap className="size-5" aria-hidden="true" />}
            label={t("dashboard.kpis.energy")}
            value={formatNumber(kpis.energy)}
            unit="MWh"
            delta={{ value: -kpis.energyDeltaPct }}
            deltaGoodWhenDown
          />
          <KpiCard
            icon={<Factory className="size-5" aria-hidden="true" />}
            label={t("dashboard.kpis.output")}
            value={formatNumber(kpis.output)}
            unit={t("dashboard.kpis.cementUnit")}
            delta={{ value: kpis.outputDeltaPct }}
            sub={t("dashboard.kpis.intensity", { v: formatNumber(kpis.intensity) })}
          />
        </div>

        {/* ------------------------------------------------- row 1 */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-3 lg:gap-6">
          <Panel
            className="lg:col-span-2"
            title={t("dashboard.trend.title")}
            subtitle={t("dashboard.trend.subtitle")}
            action={
              <div
                className="flex items-center rounded-lg border border-border bg-muted p-0.5"
                role="group"
                aria-label={t("dashboard.trend.title")}
              >
                {(["monthly", "quarterly"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGranularity(g)}
                    aria-pressed={granularity === g}
                    className={cn(
                      "rounded-md px-3 py-1 text-xs font-medium transition-colors",
                      granularity === g
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {t(g === "monthly" ? "dashboard.trend.monthly" : "dashboard.trend.quarterly")}
                  </button>
                ))}
              </div>
            }
          >
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.trend.points} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border)" }}
                    tickMargin={8}
                  />
                  <YAxis
                    tickFormatter={(value: number) => formatCompact(value)}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <Tooltip
                    cursor={TOOLTIP_CURSOR}
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value) => formatNumber(asNumber(value))}
                  />
                  <Bar
                    dataKey="scope1"
                    name={t("dashboard.trend.legend.s1")}
                    stackId="a"
                    fill="var(--chart-1)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    dataKey="scope2"
                    name={t("dashboard.trend.legend.s2")}
                    stackId="a"
                    fill="var(--chart-3)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                  <Bar
                    dataKey="scope3"
                    name={t("dashboard.trend.legend.s3")}
                    stackId="a"
                    fill="var(--chart-5)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5">
              {TREND_LEGEND.map((item) => (
                <span
                  key={item.key}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ background: item.color }}
                    aria-hidden="true"
                  />
                  {t(`dashboard.trend.legend.${item.key}`)}
                </span>
              ))}
            </div>
          </Panel>

          <Panel title={t("dashboard.sources.title")} subtitle={t("dashboard.sources.subtitle")}>
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
              <div className="relative h-[150px] w-[150px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sourceRows}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={50}
                      outerRadius={68}
                      paddingAngle={2}
                      strokeWidth={0}
                    >
                      {sourceRows.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(value) => formatNumber(asNumber(value))}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="display text-lg font-semibold leading-none text-foreground">
                    {formatNumber(kpis.totalCo2)}
                  </span>
                  <span className="mt-1 text-[10px] text-muted-foreground">tCO₂e</span>
                </div>
              </div>
              <ul className="w-full min-w-0 flex-1 divide-y divide-border/60">
                {sourceRows.map((s) => (
                  <li key={s.key} className="flex items-center gap-2 py-2">
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ background: s.color }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">{s.name}</span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-foreground">
                      {formatNumber(s.pct, { maximumFractionDigits: 1 })}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>

        {/* ------------------------------------------------- row 2 */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:gap-6">
          <Panel title={t("dashboard.energy.title")} subtitle={t("dashboard.energy.subtitle")}>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.energy} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={{ stroke: "var(--border)" }}
                    tickMargin={8}
                  />
                  <YAxis
                    tickFormatter={(value: number) => formatCompact(value)}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false}
                    axisLine={false}
                    width={44}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value) => formatNumber(asNumber(value))}
                  />
                  <Area
                    dataKey="electricity"
                    name={t("dashboard.energy.legend.electricity")}
                    type="monotone"
                    stroke="var(--chart-2)"
                    fill="var(--chart-5)"
                    fillOpacity={0.5}
                    strokeWidth={2}
                  />
                  <Area
                    dataKey="thermal"
                    name={t("dashboard.energy.legend.thermal")}
                    type="monotone"
                    stroke="var(--chart-3)"
                    fill="var(--chart-3)"
                    fillOpacity={0.35}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5">
              {ENERGY_LEGEND.map((item) => (
                <span
                  key={item.key}
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ background: item.color }}
                    aria-hidden="true"
                  />
                  {t(`dashboard.energy.legend.${item.key}`)}
                </span>
              ))}
            </div>
          </Panel>

          <Panel title={t("dashboard.insights.title")} subtitle={t("dashboard.insights.subtitle")}>
            <ul className="divide-y divide-border">
              {data.insights.map((insight, i) => {
                const { icon: Icon, tone } = INSIGHT_ICONS[insight.kind] ?? INSIGHT_ICONS.info;
                const dirValue =
                  insight.params.dir === "down"
                    ? t("dashboard.insights.dirDown")
                    : insight.params.dir === "up"
                      ? t("dashboard.insights.dirUp")
                      : undefined;
                const textParams = dirValue ? { ...insight.params, dir: dirValue } : insight.params;
                return (
                  <li
                    key={`${insight.titleKey}-${i}`}
                    className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <IconCircle tone={tone} className="size-9">
                      <Icon className="size-[18px]" aria-hidden="true" />
                    </IconCircle>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {t(insight.titleKey, insight.params)}
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                        {t(insight.textKey, textParams)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        {/* ------------------------------------------------- row 3 */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-3 lg:gap-6">
          <Panel
            className="lg:col-span-2"
            title={t("dashboard.activity.title")}
            action={
              canToggleActivity ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAllActivity((v) => !v)}
                >
                  {showAllActivity ? t("common.showLess") : t("common.viewAll")}
                </Button>
              ) : undefined
            }
          >
            <div className="max-h-72 overflow-auto scroll-slim">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-32">{t("dashboard.activity.date")}</TableHead>
                    <TableHead>{t("dashboard.activity.activity")}</TableHead>
                    <TableHead>{t("dashboard.activity.details")}</TableHead>
                    <TableHead>{t("dashboard.activity.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleActivity.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {formatDate(entry.createdAt)}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{entry.activity}</TableCell>
                      <TableCell className="text-muted-foreground">{entry.details}</TableCell>
                      <TableCell>
                        <StatusBadge
                          status={entry.status === "Alert" ? "Alert" : "Completed"}
                          label={t(`common.status.${entry.status}`)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Panel>

          <Panel
            title={t("dashboard.recommendations.title")}
            subtitle={t("dashboard.recommendations.subtitle")}
          >
            <div className="flex flex-col gap-3">
              {data.recommendations.map((rec) => (
                <article
                  key={rec.titleKey}
                  className="rounded-lg border border-border bg-background/60 p-3"
                >
                  <div className="flex gap-3">
                    <RecImage src={rec.image} alt={t(rec.titleKey)} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">{t(rec.titleKey)}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {t(rec.textKey)}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-forest-700 dark:text-emerald-400">
                          {t("dashboard.recommendations.savings", {
                            v: formatNumber(rec.savingsPerYear),
                          })}
                        </span>
                        <span className="rounded-full bg-gold/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          {t(EFFORT_KEYS[rec.effort] ?? EFFORT_KEYS.medium)}
                        </span>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => navigate("/ai-assistant")}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              {t("dashboard.recommendations.discuss")}
            </Button>
          </Panel>
        </div>

        <p className="pt-2 text-center text-xs text-muted-foreground">
          {t(previewMode ? "common.presentationDataNote" : "common.demoDataNote")}
        </p>
      </div>
    </div>
  );
}
