"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { recordsApi } from "@/lib/api/records";
import { useI18n } from "@/lib/i18n";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { UploadTab } from "./records-upload";
import { carbonaApi } from "@/lib/api/carbona";
import { Input } from "@/components/ui/input";
import { useSession } from "@/store/session";

const CARD =
  "rounded-xl border border-border bg-card shadow-[0_1px_2px_rgba(22,36,27,0.05)]";
/** Numeric columns of the monthly records table, in display order. */
const RECORD_COLUMNS = [
  "fuel",
  "process",
  "electricity",
  "transport",
  "rawMaterials",
  "waste",
  "total",
  "energy",
  "output",
] as const;

/** Split "Jan 2025" / "يناير 2025" into month name + muted year. */
function splitMonthYear(label: string): { name: string; year: string } {
  const idx = label.lastIndexOf(" ");
  if (idx <= 0) return { name: label, year: "" };
  return { name: label.slice(0, idx), year: label.slice(idx + 1) };
}

function downloadSampleTemplate() {
  const blob = new Blob([recordsApi.templateContent()], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "carbona-sample-template.csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function RecordsPage() {
  const { t } = useI18n();

  return (
    <main className="px-4 py-6 lg:px-0">
      <PageHeader
        title={t("records.title")}
        description={t("app.pageDescriptions.records")}
        actions={
          <Button variant="outline" onClick={downloadSampleTemplate}>
            <Download className="size-4" />
            {t("records.sampleTemplate")}
          </Button>
        }
      />
      <div className="lg:px-8">
        <Tabs defaultValue="upload" className="mt-6 gap-6">
          <TabsList className="w-full justify-start overflow-x-auto scroll-slim sm:w-fit">
            <TabsTrigger value="upload">{t("records.tabs.upload")}</TabsTrigger>
            <TabsTrigger value="all">{t("records.tabs.all")}</TabsTrigger>
            <TabsTrigger value="validation">{t("records.tabs.validation")}</TabsTrigger>
            <TabsTrigger value="factors">{t("records.tabs.factors")}</TabsTrigger>
            <TabsTrigger value="assessments">Assessments</TabsTrigger>
          </TabsList>
          <TabsContent value="upload">
            <UploadTab />
          </TabsContent>
          <TabsContent value="all">
            <AllRecordsTab />
          </TabsContent>
          <TabsContent value="validation">
            <ValidationTab />
          </TabsContent>
          <TabsContent value="factors">
            <FactorsTab />
          </TabsContent>
          <TabsContent value="assessments">
            <AssessmentsTab />
          </TabsContent>
        </Tabs>
      </div>
    </main>
  );
}

function AllRecordsTab() {
  const { t, formatNumber, formatMonth } = useI18n();
  const recordsQuery = useQuery({ queryKey: ["records"], queryFn: () => recordsApi.list() });
  const records = recordsQuery.data ?? [];

  return (
    <section className={cn(CARD, "p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold">{t("records.all.title")}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("records.all.subtitle")}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          {recordsApi.exportUrl() ? (
            <a href={recordsApi.exportUrl() ?? undefined} download>
              <Download className="size-4" />
              {t("records.all.export")}
            </a>
          ) : (
            <button type="button" disabled title={t("common.serviceUnavailable")}>
              <Download className="size-4" />
              {t("records.all.export")}
            </button>
          )}
        </Button>
      </div>

      <div className="mt-4">
        {recordsQuery.isPending ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : recordsQuery.isError ? (
          <QueryErrorBox message={t("common.error")} onRetry={() => void recordsQuery.refetch()} />
        ) : records.length === 0 ? (
          <EmptyState title={t("records.all.empty")} />
        ) : (
          <div className="max-h-[480px] overflow-y-auto overscroll-contain scroll-slim rounded-lg border border-border">
            <table className="w-full text-sm">
              <TableHeader className="sticky top-0 z-10 bg-card shadow-[0_1px_0_0_var(--border)]">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="text-start">{t("records.all.month")}</TableHead>
                  {RECORD_COLUMNS.map((col) => (
                    <TableHead key={col} className="text-end">
                      {t(`records.all.${col}`)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((record) => {
                  const { name, year } = splitMonthYear(formatMonth(record.month, false));
                  return (
                    <TableRow key={record.month}>
                      <TableCell className="font-medium">
                        {name}
                        {year && <span className="text-xs font-normal text-muted-foreground"> {year}</span>}
                      </TableCell>
                      {RECORD_COLUMNS.map((col) => (
                        <TableCell
                          key={col}
                          className={cn(
                            "text-end tabular-nums",
                            col === "total" && "font-semibold",
                          )}
                        >
                          {formatNumber(record[col], { maximumFractionDigits: 1 })}
                        </TableCell>
                      ))}
                    </TableRow>
                  );
                })}
              </TableBody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

function ValidationTab() {
  const { t } = useI18n();
  const validationQuery = useQuery({ queryKey: ["validation"], queryFn: () => recordsApi.validation() });
  const checks = validationQuery.data?.checks ?? [];
  const findingGroups = (validationQuery.data?.findings ?? []).filter((group) => group.items.length > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className={cn(CARD, "p-5")}>
        <h3 className="text-[15px] font-semibold">{t("records.validation.title")}</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{t("records.validation.subtitle")}</p>
        <div className="mt-4">
          {validationQuery.isPending ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : validationQuery.isError ? (
            <QueryErrorBox message={t("common.error")} onRetry={() => void validationQuery.refetch()} />
          ) : (
            <ul className="divide-y divide-border">
              {checks.map((check) => (
                <li key={check.labelKey} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  {check.ok ? (
                    <CheckCircle2
                      className="mt-0.5 size-4 shrink-0 text-forest-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{t(check.labelKey)}</p>
                    <p className={cn("text-sm", check.ok ? "text-muted-foreground" : "text-destructive/90")}>
                      {t(check.detailKey, check.params)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section className={cn(CARD, "p-5")}>
        <h3 className="text-[15px] font-semibold">{t("records.validation.findingsTitle")}</h3>
        <div className="mt-4">
          {findingGroups.length === 0 ? (
            <EmptyState
              className="border-0 bg-transparent"
              title={t("records.validation.noFindings")}
              description={t("records.validation.noFindingsDesc")}
            />
          ) : (
            <div className="max-h-[360px] divide-y divide-border overflow-y-auto overscroll-contain scroll-slim">
              {findingGroups.map((group) => (
                <div key={group.upload} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium" title={group.upload}>
                      {group.upload}
                    </p>
                    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {t("records.validation.findings", { n: group.items.length })}
                    </span>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {group.items.map((item, i) => (
                      <li key={`${item.row}-${item.field}-${i}`} className="text-xs text-muted-foreground">
                        {t("records.upload.findingRow", {
                          row: item.row,
                          field: item.field,
                          message: item.message,
                        })}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function AssessmentsTab() {
  const { t } = useI18n();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const assessmentsQuery = useQuery({
    queryKey: ["assessments"],
    queryFn: carbonaApi.assessments.list,
  });
  const recordsQuery = useQuery({
    queryKey: ["assessment-records", selectedId],
    queryFn: () => carbonaApi.assessments.records(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const createMutation = useMutation({
    mutationFn: () => carbonaApi.assessments.create(periodStart, periodEnd),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["assessments"] }),
  });

  const resultMutation = useMutation({
    mutationFn: (id: string) => carbonaApi.assessments.results(id),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => carbonaApi.assessments.approveResults(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["assessments"] }),
  });

  const canApprove = user?.role === "COMPANY_ADMIN";
  const selected = (assessmentsQuery.data ?? []).find((assessment) => assessment.id === selectedId);

  return (
    <section className={cn(CARD, "p-5")}>
      <h3 className="text-[15px] font-semibold">Assessments</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Input type="date" value={periodStart} onChange={(event) => setPeriodStart(event.target.value)} aria-label="Period start" />
        <Input type="date" value={periodEnd} onChange={(event) => setPeriodEnd(event.target.value)} aria-label="Period end" />
        <Button disabled={!periodStart || !periodEnd || createMutation.isPending} onClick={() => createMutation.mutate()}>
          {createMutation.isPending ? "Creating…" : "Create assessment"}
        </Button>
      </div>

      {assessmentsQuery.isPending ? (
        <div className="mt-4 space-y-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
      ) : assessmentsQuery.isError ? (
        <div className="mt-4"><QueryErrorBox message={t("common.error")} onRetry={() => void assessmentsQuery.refetch()} /></div>
      ) : (assessmentsQuery.data ?? []).length === 0 ? (
        <div className="mt-4"><EmptyState title="No assessments" /></div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="divide-y divide-border rounded-lg border border-border">
            {(assessmentsQuery.data ?? []).map((assessment) => (
              <button
                key={assessment.id}
                type="button"
                onClick={() => setSelectedId(assessment.id)}
                className={cn("flex w-full items-center justify-between px-3 py-3 text-start text-sm", selectedId === assessment.id ? "bg-accent" : "hover:bg-muted")}
              >
                <span>{assessment.period_start} – {assessment.period_end}</span>
                <span className="text-xs text-muted-foreground">{assessment.status}</span>
              </button>
            ))}
          </div>
          <div className="rounded-lg border border-border p-4">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium">{selected.status}</p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" disabled={resultMutation.isPending} onClick={() => resultMutation.mutate(selected.id)}>
                      Calculate
                    </Button>
                    {canApprove && (
                      <Button size="sm" disabled={approveMutation.isPending} onClick={() => approveMutation.mutate(selected.id)}>
                        Approve results
                      </Button>
                    )}
                  </div>
                </div>
                {resultMutation.data && (
                  <p className="mt-3 text-sm">Total: <strong>{resultMutation.data.total_kgco2e} kgCO2e</strong></p>
                )}
                <div className="mt-3">
                  {recordsQuery.isPending ? (
                    <Skeleton className="h-24 w-full" />
                  ) : recordsQuery.isError ? (
                    <QueryErrorBox message={t("common.error")} onRetry={() => void recordsQuery.refetch()} />
                  ) : (recordsQuery.data ?? []).length === 0 ? (
                    <EmptyState title="No activity records" />
                  ) : (
                    <ul className="space-y-2">
                      {(recordsQuery.data ?? []).map((record) => (
                        <li key={record.id} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2 text-xs">
                          <span>{record.activity_type} · {record.quantity} {record.unit}</span>
                          <span>{record.status}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            ) : (
              <EmptyState title="Select an assessment" />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function FactorsTab() {
  const { t } = useI18n();
  const factorsQuery = useQuery({
    queryKey: ["carbona-factors"],
    queryFn: () => carbonaApi.factors.list({ limit: 100, offset: 0 }),
  });
  const factors = factorsQuery.data ?? [];

  return (
    <section className={cn(CARD, "p-5")}>
      <h3 className="text-[15px] font-semibold">{t("records.factors.title")}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{t("records.factors.subtitle")}</p>
      <div className="mt-4 overflow-x-auto scroll-slim rounded-lg border border-border">
        {factorsQuery.isPending ? (
          <div className="space-y-2 p-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>
        ) : factorsQuery.isError ? (
          <QueryErrorBox message={t("common.error")} onRetry={() => void factorsQuery.refetch()} />
        ) : factors.length === 0 ? (
          <EmptyState title={t("records.all.empty")} />
        ) : (
          <table className="w-full text-sm">
            <TableHeader className="bg-card">
              <TableRow className="hover:bg-transparent">
                <TableHead className="text-start">{t("records.factors.activity")}</TableHead>
                <TableHead className="text-start">{t("records.factors.unit")}</TableHead>
                <TableHead className="text-start">{t("records.factors.factor")}</TableHead>
                <TableHead className="text-end">{t("records.factors.scope")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {factors.map((factor) => (
                <TableRow key={factor.id}>
                  <TableCell className="font-medium">{factor.activity_type} · {factor.fuel}</TableCell>
                  <TableCell className="text-muted-foreground">{factor.unit}</TableCell>
                  <TableCell className="tabular-nums">{factor.kgco2e_per_unit}</TableCell>
                  <TableCell className="text-end">
                    <span className="inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-forest-700 dark:text-emerald-300">
                      {String(factor.applicable_scope ?? "—")}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </table>
        )}
      </div>
    </section>
  );
}

function QueryErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3">
      <p className="flex items-center gap-2 text-sm font-medium text-destructive">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        {message}
      </p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </div>
  );
}
