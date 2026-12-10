"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { FileText, Loader2, MoreHorizontal, Printer, Search, Eye, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/primitives";
import { ReportPreviewArticle, buildLocalContent, type PreviewReport } from "@/components/app/report-preview";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { recordsApi } from "@/lib/api/records";
import { reportsApi } from "@/lib/api/reports";
import { useSession } from "@/store/session";
import { useI18n } from "@/lib/i18n";
import { addMonthsStr } from "@/lib/emissions";
import type { ReportType } from "@/lib/api/types";

const REPORT_TYPES: ReportType[] = ["footprint", "energy", "sustainability", "compliance"];
const SCOPE_COLORS: Record<number, string> = {
  1: "var(--chart-1)",
  2: "var(--chart-3)",
  3: "var(--chart-5)",
};

export function ReportsPage() {
  const { t, formatNumber, formatDate, formatMonth, formatPeriod } = useI18n();
  const { user } = useSession();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState("create");
  const [type, setType] = useState<ReportType>("footprint");
  const [scopeSel, setScopeSel] = useState<Record<1 | 2 | 3, boolean>>({ 1: true, 2: true, 3: true });
  const [flags, setFlags] = useState({ charts: true, recommendations: true, insights: true });
  const [periodKey, setPeriodKey] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewReport | null>(null);

  const recordsQ = useQuery({ queryKey: ["records"], queryFn: recordsApi.list });
  const reportsQ = useQuery({ queryKey: ["reports"], queryFn: reportsApi.list });

  const records = useMemo(() => recordsQ.data ?? [], [recordsQ.data]);
  const months = useMemo(() => [...new Set(records.map((r) => r.month))].sort(), [records]);

  // Period options derived from the available dataset
  const periodOptions = useMemo(() => {
    if (!months.length) return [] as { key: string; start: string; end: string }[];
    const first = months[0];
    const last = months[months.length - 1];
    const opts = [{ key: "full", start: first, end: last }];
    for (const y of [...new Set(months.map((m) => m.slice(0, 4)))]) {
      opts.push({ key: y, start: `${y}-01`, end: `${y}-12` });
    }
    if (months.length >= 6) opts.push({ key: "last6", start: addMonthsStr(last, -5), end: last });
    if (months.length >= 3) opts.push({ key: "last3", start: addMonthsStr(last, -2), end: last });
    return opts;
  }, [months]);

  // Default period: last full calendar year when available, otherwise the full range.
  // Derived (not stored) so the select shows a sensible value as soon as data loads.
  const defaultPeriodKey = useMemo(() => {
    if (!months.length) return null;
    const first = months[0];
    const last = months[months.length - 1];
    const fullYears = [...new Set(months.map((m) => m.slice(0, 4)))].filter(
      (y) => `${y}-01` >= first && `${y}-12` <= last,
    );
    const y = fullYears[fullYears.length - 1];
    return y ? `${y}-01|${y}-12` : `${first}|${last}`;
  }, [months]);

  const effectivePeriodKey = periodKey ?? defaultPeriodKey;
  const selPeriod = periodOptions.find((o) => `${o.start}|${o.end}` === effectivePeriodKey) ?? null;
  const scopeCount = Number(scopeSel[1]) + Number(scopeSel[2]) + Number(scopeSel[3]);
  const scopeNums = ([1, 2, 3] as const).filter((s) => scopeSel[s]);
  const scopeStr = scopeNums.join(",");
  const canBuild = Boolean(selPeriod) && scopeCount > 0 && records.length > 0;

  // ---------------- emissions breakdown (client-side, mirrors the report engine)
  const periodRecords = useMemo(
    () =>
      selPeriod
        ? records.filter((r) => r.month >= selPeriod.start && r.month <= selPeriod.end)
        : [],
    [records, selPeriod],
  );
  const scopeTotals = useMemo(() => {
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    for (const r of periodRecords) {
      s1 += r.fuel + r.process;
      s2 += r.electricity;
      s3 += r.transport + r.rawMaterials + r.waste;
    }
    return { 1: Math.round(s1), 2: Math.round(s2), 3: Math.round(s3) } as Record<number, number>;
  }, [periodRecords]);
  const visibleScopes = scopeNums.map((s) => ({ scope: s, value: scopeTotals[s] }));
  const visibleTotal = visibleScopes.reduce((a, v) => a + v.value, 0);

  // ---------------- mutations
  const generateMut = useMutation({
    mutationFn: reportsApi.create,
    onSuccess: (report) => {
      setPreview({
        id: report.id,
        title: report.title,
        type: report.type,
        periodStart: report.periodStart,
        periodEnd: report.periodEnd,
        scopes: report.scopes,
        createdAt: report.createdAt,
        content: report.content,
      });
      toast({ title: t("settings.preferences.notifReport") });
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => reportsApi.remove(id),
    onSuccess: () => {
      toast({ title: t("reports.previous.deleted") });
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["reports"] });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  function handleLocalPreview() {
    if (!selPeriod) return;
    const content = buildLocalContent(
      records,
      {
        type,
        periodStart: selPeriod.start,
        periodEnd: selPeriod.end,
        scopes: scopeNums,
        includeCharts: flags.charts,
        includeRecommendations: flags.recommendations,
        includeInsights: flags.insights,
      },
      (m) => formatMonth(m, true),
    );
    setPreview({
      title: `${t(`reports.create.types.${type}`)} – ${formatPeriod(selPeriod.start, selPeriod.end)}`,
      type,
      periodStart: selPeriod.start,
      periodEnd: selPeriod.end,
      scopes: scopeStr,
      createdAt: new Date().toISOString(),
      content,
    });
  }

  async function downloadPdf(id: string) {
    try {
      const blob = await reportsApi.download(id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `carbona-report-${id}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast({ title: t("common.error"), variant: "destructive" });
    }
  }

  async function openReport(id: string, thenPrint = false) {
    try {
      const report = await reportsApi.get(id);
      setPreview({
        id: report.id,
        title: report.title,
        type: report.type,
        periodStart: report.periodStart,
        periodEnd: report.periodEnd,
        scopes: report.scopes,
        createdAt: report.createdAt,
        content: report.content,
      });
      setTab("create");
      if (thenPrint) setTimeout(() => window.print(), 100);
    } catch {
      toast({ title: t("common.error"), variant: "destructive" });
    }
  }

  // ---------------- previous tab filtering
  const [prevSearch, setPrevSearch] = useState("");
  const [prevType, setPrevType] = useState("all");
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const filteredReports = useMemo(() => {
    const q = prevSearch.trim().toLowerCase();
    return (reportsQ.data ?? []).filter(
      (r) =>
        (prevType === "all" || r.type === prevType) &&
        (q === "" || r.title.toLowerCase().includes(q) || r.createdByName.toLowerCase().includes(q)),
    );
  }, [reportsQ.data, prevSearch, prevType]);

  return (
    <main className="px-4 lg:px-8 py-6">
      <PageHeader title={t("reports.title")} description={t("app.pageDescriptions.reports")} />

      <Tabs value={tab} onValueChange={setTab} className="mt-6">
        <TabsList>
          <TabsTrigger value="create">{t("reports.tabs.create")}</TabsTrigger>
          <TabsTrigger value="previous">{t("reports.tabs.previous", { n: reportsQ.data?.length ?? 0 })}</TabsTrigger>
        </TabsList>

        {/* ------------------------------------------------ Create tab */}
        <TabsContent value="create" className="mt-6">
          <div className="grid items-start gap-6 lg:grid-cols-[340px_1fr]">
            {/* Configuration */}
            <section className="rounded-xl border bg-card p-5">
              <h2 className="display text-lg font-semibold tracking-tight">{t("reports.create.configTitle")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("reports.create.configSubtitle")}</p>

              <div className="mt-5 space-y-5">
                <div className="space-y-2">
                  <Label htmlFor="report-type">{t("reports.create.type")}</Label>
                  <Select value={type} onValueChange={(v) => setType(v as ReportType)}>
                    <SelectTrigger id="report-type" className="w-full" aria-label={t("reports.create.type")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REPORT_TYPES.map((tp) => (
                        <SelectItem key={tp} value={tp}>
                          {t(`reports.create.types.${tp}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="report-period">{t("reports.create.period")}</Label>
                  <Select value={effectivePeriodKey ?? ""} onValueChange={setPeriodKey} disabled={!periodOptions.length}>
                    <SelectTrigger id="report-period" className="w-full" aria-label={t("reports.create.period")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {periodOptions.map((o) => (
                        <SelectItem key={`${o.start}|${o.end}`} value={`${o.start}|${o.end}`}>
                          {formatPeriod(o.start, o.end)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <p className="text-sm font-medium">{t("reports.create.scopes")}</p>
                  <div className="mt-2 space-y-2">
                    {([1, 2, 3] as const).map((s) => (
                      <label
                        key={s}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-border p-3 transition-colors hover:bg-accent/40"
                      >
                        <Checkbox
                          checked={scopeSel[s]}
                          disabled={scopeSel[s] && scopeCount === 1}
                          onCheckedChange={(v) => {
                            if (v !== true && scopeCount === 1) return;
                            setScopeSel((prev) => ({ ...prev, [s]: v === true }));
                          }}
                          aria-label={t(`reports.create.scope${s}`)}
                          className="mt-0.5"
                        />
                        <span>
                          <span className="block text-sm font-medium">{t(`reports.create.scope${s}`)}</span>
                          <span className="block text-xs text-muted-foreground">{t(`reports.create.scope${s}desc`)}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium">{t("reports.create.content")}</p>
                  <div className="mt-2 space-y-2.5">
                    {(
                      [
                        { key: "charts" as const, label: t("reports.create.charts") },
                        { key: "recommendations" as const, label: t("reports.create.recommendations") },
                        { key: "insights" as const, label: t("reports.create.insights") },
                      ]
                    ).map((f) => (
                      <label key={f.key} className="flex cursor-pointer items-center gap-2.5">
                        <Checkbox
                          checked={flags[f.key]}
                          onCheckedChange={(v) => setFlags((prev) => ({ ...prev, [f.key]: v === true }))}
                          aria-label={f.label}
                        />
                        <span className="text-sm">{f.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 border-t border-border pt-4">
                  <Button
                    className="w-full"
                    onClick={() =>
                      selPeriod &&
                      generateMut.mutate({
                        type,
                        periodStart: selPeriod.start,
                        periodEnd: selPeriod.end,
                        scopes: scopeStr,
                        includeCharts: flags.charts,
                        includeRecommendations: flags.recommendations,
                        includeInsights: flags.insights,
                      })
                    }
                    disabled={!canBuild || generateMut.isPending}
                  >
                    {generateMut.isPending ? (
                      <>
                        <Loader2 className="animate-spin" aria-hidden="true" />
                        {t("reports.create.generating")}
                      </>
                    ) : (
                      t("reports.create.generate")
                    )}
                  </Button>
                  <Button variant="outline" className="w-full" onClick={handleLocalPreview} disabled={!canBuild}>
                    {t("reports.create.previewBtn")}
                  </Button>
                </div>
              </div>
            </section>

            {/* Right column */}
            <div className="min-w-0 space-y-6">
              {/* Breakdown */}
              <section className="rounded-xl border bg-card p-5">
                <h2 className="display text-lg font-semibold tracking-tight">{t("reports.breakdown.title")}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t("reports.breakdown.subtitle")}</p>

                <div className="mt-5">
                  {recordsQ.isLoading ? (
                    <div className="flex flex-col items-center gap-5 sm:flex-row">
                      <Skeleton className="size-[180px] rounded-full" />
                      <div className="w-full space-y-3">
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    </div>
                  ) : periodRecords.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                      {t("dashboard.empty")}
                    </p>
                  ) : (
                    <div className="flex flex-col items-center gap-6 sm:flex-row">
                      <div className="relative size-[180px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={visibleScopes.map((v) => ({
                                name: t(`reports.breakdown.scope${v.scope}`),
                                value: v.value,
                              }))}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={55}
                              outerRadius={78}
                              strokeWidth={0}
                            >
                              {visibleScopes.map((v) => (
                                <Cell key={v.scope} fill={SCOPE_COLORS[v.scope]} stroke="var(--card)" strokeWidth={2} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="display text-xl font-semibold tracking-tight">
                            {formatNumber(visibleTotal)}
                          </span>
                          <span className="text-[11px] text-muted-foreground">{t("common.units.tco2e")}</span>
                        </div>
                      </div>
                      <ul className="w-full min-w-0 space-y-2.5">
                        {visibleScopes.map((v) => (
                          <li key={v.scope} className="flex items-center gap-2 text-sm">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{ background: SCOPE_COLORS[v.scope] }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 flex-1 truncate">{t(`reports.breakdown.scope${v.scope}`)}</span>
                            <span className="font-medium tabular-nums">{formatNumber(v.value)}</span>
                            <span className="text-xs text-muted-foreground">{t("common.units.tco2e")}</span>
                            <span className="w-12 text-end text-xs tabular-nums text-muted-foreground">
                              {visibleTotal > 0 ? Math.round((v.value / visibleTotal) * 100) : 0}%
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>

              {/* Preview */}
              <section className="rounded-xl border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="display text-lg font-semibold tracking-tight">{t("reports.preview.title")}</h2>
                  {preview && (
                    <div className="flex items-center gap-3">
                      <span className="hidden text-xs text-muted-foreground md:block">
                        {t("reports.preview.printHint")}
                      </span>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => preview.id ? void downloadPdf(preview.id) : window.print()}
                      >
                        <Printer aria-hidden="true" />
                        {t("reports.preview.download")}
                      </Button>
                    </div>
                  )}
                </div>
                <div className="mt-4">
                  {preview && user ? (
                    <ReportPreviewArticle report={preview} companyName={user.company.name} location={user.company.location} />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background/60 px-6 py-10 text-center">
                      <span className="mb-1 inline-flex size-11 items-center justify-center rounded-full bg-accent text-forest-700 dark:text-emerald-300">
                        <FileText className="size-5" aria-hidden="true" />
                      </span>
                      <p className="font-medium">{t("reports.create.configSubtitle")}</p>
                      <p className="max-w-sm text-sm text-muted-foreground">{t("reports.create.generateHint")}</p>
                    </div>
                  )}
                </div>
              </section>
            </div>
          </div>
        </TabsContent>

        {/* ------------------------------------------------ Previous tab */}
        <TabsContent value="previous" className="mt-6">
          <section className="overflow-hidden rounded-xl border bg-card">
            <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  value={prevSearch}
                  onChange={(e) => setPrevSearch(e.target.value)}
                  placeholder={t("reports.previous.search")}
                  aria-label={t("reports.previous.search")}
                  className="ps-9"
                />
              </div>
              <Select value={prevType} onValueChange={setPrevType}>
                <SelectTrigger className="w-full sm:w-56" aria-label={t("reports.previous.allTypes")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("reports.previous.allTypes")}</SelectItem>
                  {REPORT_TYPES.map((tp) => (
                    <SelectItem key={tp} value={tp}>
                      {t(`reports.create.types.${tp}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="overflow-x-auto">
              {reportsQ.isLoading ? (
                <div className="space-y-3 p-4">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-11 w-full" />
                  ))}
                </div>
              ) : filteredReports.length === 0 ? (
                <div className="p-6">
                  <EmptyState icon={<FileText className="size-5" aria-hidden="true" />} title={t("reports.previous.empty")} />
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>{t("reports.previous.colReport")}</TableHead>
                      <TableHead>{t("reports.previous.colType")}</TableHead>
                      <TableHead>{t("reports.previous.colScopes")}</TableHead>
                      <TableHead>{t("reports.previous.colGenerated")}</TableHead>
                      <TableHead>{t("reports.previous.colBy")}</TableHead>
                      <TableHead className="text-end">{t("reports.previous.colActions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredReports.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="max-w-[280px]">
                          <p className="truncate font-medium">{r.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {t("reports.previous.periodLabel", {
                              start: formatMonth(r.periodStart, true),
                              end: formatMonth(r.periodEnd, true),
                            })}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm">{t(`reports.create.types.${r.type}`)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {r.scopes
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((s) => (
                                <span
                                  key={s}
                                  className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-forest-700 dark:text-emerald-300"
                                >
                                  {t(`common.scopes.${s}`)}
                                </span>
                              ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{formatDate(r.createdAt)}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{r.createdByName}</TableCell>
                        <TableCell className="text-end">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={r.title}>
                                <MoreHorizontal aria-hidden="true" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => void openReport(r.id)}>
                                <Eye aria-hidden="true" />
                                {t("reports.previous.view")}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => void openReport(r.id, true)}>
                                <Printer aria-hidden="true" />
                                {t("reports.previous.download")}
                              </DropdownMenuItem>
                              <DropdownMenuItem variant="destructive" onClick={() => setDeleteTarget(r)}>
                                <Trash2 aria-hidden="true" />
                                {t("reports.previous.delete")}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
          </section>
        </TabsContent>
      </Tabs>

      {/* Delete confirmation */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("common.delete")}</AlertDialogTitle>
            <AlertDialogDescription>{deleteTarget?.title}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deleteTarget) deleteMut.mutate(deleteTarget.id);
              }}
            >
              {deleteMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
