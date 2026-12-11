"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Check,
  Cloud,
  Database,
  Download,
  Eye,
  FileText,
  HardDrive,
  Loader2,
  Lock,
  Search,
  UploadCloud,
  X,
} from "lucide-react";
import { recordsApi } from "@/lib/api/records";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmptyState, IconCircle, StatusBadge } from "@/components/shared/primitives";
import { cn } from "@/lib/utils";
import { useSession } from "@/store/session";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPTED_EXTENSIONS = ["pdf", "doc", "docx", "csv", "json", "txt", "png", "jpg", "jpeg"] as const;
/** Canonical column names the import API expects (case-insensitive match). */
const COLUMN_ALIASES: Record<string, string> = {
  month: "month",
  fuel: "fuel",
  process: "process",
  electricity: "electricity",
  transport: "transport",
  rawmaterials: "rawMaterials",
  waste: "waste",
  energy: "energy",
  output: "output",
};
const STEP_COUNT = 5;

function normalizeHeader(header: string): string | null {
  const key = header.toLowerCase().replace(/[^a-z]/g, "");
  return COLUMN_ALIASES[key] ?? null;
}

/** Minimal CSV parser — handles quoted fields with escaped quotes and CRLF. */
function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else {
      field += c;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ""));
}

function parseCsv(text: string): Record<string, unknown>[] {
  const table = parseCsvRows(text);
  if (table.length === 0) return [];
  const headers = table[0].map((h) => normalizeHeader(h));
  return table.slice(1).map((cells) => {
    const out: Record<string, unknown> = {};
    headers.forEach((h, i) => {
      if (h) out[h] = cells[i]?.trim() ?? "";
    });
    return out;
  });
}

function normalizeJsonRow(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    const canonical = COLUMN_ALIASES[key.toLowerCase().replace(/[^a-z]/g, "")];
    out[canonical ?? key] = value;
  }
  return out;
}

type ImportPhase = "idle" | "running" | "done" | "error";
type ImportFinding = { row: number; field: string; message: string };

export function UploadTab() {
  const { t } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const previewMode = useSession((state) => state.previewMode);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<ImportPhase>("idle");
  const [activeStep, setActiveStep] = useState(0);
  const [lastFindings, setLastFindings] = useState<ImportFinding[] | null>(null);
  const [localFiles, setLocalFiles] = useState<File[]>([]);
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const importMutation = useMutation({
    mutationFn: async (payload: { filename: string; file: File }) => {
      const ext = payload.filename.split(".").pop()?.toLowerCase() ?? "";
      const text = await payload.file.text();
      let rows: Record<string, unknown>[] = [];
      if (ext === "csv") {
        rows = parseCsv(text);
      } else if (ext === "json") {
        const parsed = JSON.parse(text) as unknown;
        const list = Array.isArray(parsed)
          ? parsed
          : parsed && typeof parsed === "object" && Array.isArray((parsed as { rows?: unknown }).rows)
            ? (parsed as { rows: unknown[] }).rows
            : [];
        rows = list
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
          .map((item) => normalizeJsonRow(item));
      } else {
        throw new Error("INVALID_TYPE");
      }
      return recordsApi.import(payload.filename, rows);
    },
    onMutate: () => {
      setPhase("running");
      setActiveStep(1);
    },
    onSuccess: (result, vars) => {
      setPhase("done");
      setActiveStep(STEP_COUNT);
      if (result.findings.length > 0) {
        setLastFindings(result.findings);
      } else {
        setLastFindings(null);
      }
      toast({ title: t("records.upload.success", { rows: result.rowsAdded }), description: vars.filename });
      void queryClient.invalidateQueries({ queryKey: ["records"] });
      void queryClient.invalidateQueries({ queryKey: ["uploads"] });
      void queryClient.invalidateQueries({ queryKey: ["validation"] });
      void queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => {
      setPhase("error");
      const message = err instanceof Error && err.message === "INVALID_TYPE"
        ? t("records.upload.invalidType")
        : t("common.error");
      toast({ variant: "destructive", title: message });
    },
  });

  const handleFile = async (file: File) => {
    if (importMutation.isPending) return;
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ACCEPTED_EXTENSIONS.includes(ext as (typeof ACCEPTED_EXTENSIONS)[number])) {
      toast({ variant: "destructive", title: t("records.upload.invalidType") });
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast({ variant: "destructive", title: t("records.upload.tooLarge") });
      return;
    }

    if (previewMode) {
      setLocalFiles((files) => [file, ...files.filter((item) => item.name !== file.name)]);
      toast({
        title: t("records.upload.previewAdded"),
        description: t("records.upload.localPreviewNote"),
      });
      return;
    }

    setLastFindings(null);
    importMutation.mutate({ filename: file.name, file });
  };

  const openPicker = () => fileInputRef.current?.click();
  const openLocalPreview = (file: File) => {
    setPreviewFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setPreviewText(null);
    if (/\.(csv|json|txt)$/i.test(file.name)) {
      void file.text().then(setPreviewText);
    }
  };
  const closeLocalPreview = () => {
    setPreviewFile(null);
    setPreviewUrl(null);
    setPreviewText(null);
  };

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.csv,.json,.txt,.png,.jpg,.jpeg"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            e.target.value = "";
          }}
        />

        <div className="space-y-6">
          <UploadDropzoneCard
            phase={phase}
            activeStep={activeStep}
            findings={lastFindings}
            onDismissFindings={() => setLastFindings(null)}
            onFile={(file) => void handleFile(file)}
            onBrowse={openPicker}
          />
          <UploadFromCard onPick={openPicker} />
        </div>

        <div className="space-y-6">
          <RecentUploadsCard localFiles={localFiles} onPreview={openLocalPreview} />
          <ColumnsHintCard />
        </div>
      </div>

      <Dialog
        open={Boolean(previewFile)}
        onOpenChange={(open) => {
          if (!open) closeLocalPreview();
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="break-all">{previewFile?.name}</DialogTitle>
            <DialogDescription>{t("records.upload.localPreviewNote")}</DialogDescription>
          </DialogHeader>
          <div className="max-h-[70vh] min-h-40 overflow-auto rounded-lg border border-border bg-muted/30">
            {previewFile?.type.startsWith("image/") && previewUrl ? (
              <img src={previewUrl} alt={previewFile.name} className="mx-auto max-h-[65vh] max-w-full object-contain" />
            ) : previewFile?.type === "application/pdf" && previewUrl ? (
              <iframe title={previewFile.name} src={previewUrl} className="h-[65vh] w-full" />
            ) : previewText !== null ? (
              <pre className="whitespace-pre-wrap break-words p-4 text-xs leading-5">{previewText}</pre>
            ) : (
              <p className="p-6 text-sm text-muted-foreground">{t("records.upload.previewUnavailable")}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function UploadDropzoneCard({
  phase,
  activeStep,
  findings,
  onDismissFindings,
  onFile,
  onBrowse,
}: {
  phase: ImportPhase;
  activeStep: number;
  findings: ImportFinding[] | null;
  onDismissFindings: () => void;
  onFile: (file: File) => void;
  onBrowse: () => void;
}) {
  const { t } = useI18n();
  const [dragging, setDragging] = useState(false);

  const steps = Array.from({ length: STEP_COUNT }, (_, i) => ({
    label: t(`records.upload.step${i + 1}`),
    desc: t(`records.upload.step${i + 1}desc`),
  }));

  const stepState = (index: number): "pending" | "active" | "done" | "error" => {
    if (phase === "idle") return "pending";
    if (phase === "done") return "done";
    if (index < activeStep) return "done";
    if (index === activeStep) return phase === "error" ? "error" : "active";
    return "pending";
  };

  const stepTones: Record<string, string> = {
    pending: "border-border text-muted-foreground",
    done: "border-forest-600/60 bg-accent text-forest-600 dark:text-emerald-300",
    active: "border-forest-600 text-foreground ring-2 ring-forest-600/30",
    error: "border-destructive bg-destructive/10 text-destructive",
  };

  return (
    <section className="rounded-xl border-2 border-dashed border-border bg-card p-6 text-center sm:p-8">
      <h2 className="display text-xl font-semibold">{t("records.upload.title")}</h2>

      <div
        role="button"
        tabIndex={0}
        aria-label={t("records.upload.dropTitle")}
        onClick={onBrowse}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onBrowse();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) onFile(file);
        }}
        className={cn(
          "mt-4 cursor-pointer rounded-lg border border-dashed border-border/70 bg-background/60 px-6 py-10 transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          dragging && "border-forest-600 bg-accent/50 ring-2 ring-forest-600/30",
        )}
      >
        <IconCircle className="mx-auto">
          <UploadCloud className="size-5" />
        </IconCircle>
        <p className="mt-3 font-medium">{t("records.upload.dropTitle")}</p>
        <p className="mt-1 text-xs text-muted-foreground">{t("records.upload.or")}</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={(e) => {
            e.stopPropagation();
            onBrowse();
          }}
        >
          {t("records.upload.browse")}
        </Button>
        <p className="mt-4 text-xs text-muted-foreground">{t("records.upload.supported")}</p>
      </div>

      {findings !== null && (
        <Alert variant="destructive" className="relative mt-4 text-start">
          <AlertTriangle />
          <AlertTitle>{t("records.upload.parseError")}</AlertTitle>
          {findings.length > 0 && (
            <AlertDescription>
              <ul className="space-y-1">
                {findings.slice(0, 6).map((f, i) => (
                  <li key={`${f.row}-${f.field}-${i}`} className="text-xs">
                    {t("records.upload.findingRow", { row: f.row, field: f.field, message: f.message })}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="absolute end-2 top-2 size-7 text-destructive hover:text-destructive"
            aria-label={t("common.close")}
            onClick={onDismissFindings}
          >
            <X className="size-4" />
          </Button>
        </Alert>
      )}

      <div className="mt-6 text-start">
        <p className="text-sm font-semibold">{t("records.upload.steps")}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{t("records.upload.stepsSubtitle")}</p>
        <ol className="mt-2 divide-y divide-border">
          {steps.map((step, i) => {
            const state = stepState(i);
            return (
              <li key={step.label} className="flex items-start gap-3 py-2.5 first:pt-3 last:pb-0">
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-medium transition-colors",
                    stepTones[state],
                  )}
                >
                  {state === "done" ? (
                    <Check className="size-3.5" />
                  ) : state === "active" ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : state === "error" ? (
                    <AlertTriangle className="size-3.5" />
                  ) : (
                    i + 1
                  )}
                </span>
                <div className="min-w-0">
                  <p className={cn("text-sm font-medium leading-tight", state === "pending" && "text-muted-foreground")}>
                    {step.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{step.desc}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

function UploadFromCard({ onPick }: { onPick: () => void }) {
  const { t } = useI18n();

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(22,36,27,0.05)]">
      <p className="font-medium">{t("records.upload.uploadFrom")}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button
          type="button"
          onClick={onPick}
          className="flex items-center gap-2.5 rounded-lg border border-forest-700 bg-accent/50 p-3 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <HardDrive className="size-4 shrink-0 text-forest-700 dark:text-emerald-300" />
          <span className="truncate">{t("records.upload.local")}</span>
        </button>

        {(
          [
            { label: t("records.upload.drive"), icon: Cloud },
            { label: t("records.upload.oneDrive"), icon: Cloud },
            { label: t("records.upload.database"), icon: Database },
          ] as const
        ).map((option) => (
          <Tooltip key={option.label}>
            <TooltipTrigger asChild>
              <span
                aria-disabled="true"
                className="flex cursor-not-allowed items-center gap-2.5 rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground"
              >
                <option.icon className="size-4 shrink-0" />
                <span className="truncate">{option.label}</span>
                <Lock className="ms-auto size-3.5 shrink-0" aria-hidden="true" />
              </span>
            </TooltipTrigger>
            <TooltipContent>{t("records.upload.requiresBackend")}</TooltipContent>
          </Tooltip>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">{t("records.upload.backendNote")}</p>
    </section>
  );
}

function RecentUploadsCard({
  localFiles,
  onPreview,
}: {
  localFiles: File[];
  onPreview: (file: File) => void;
}) {
  const { t, formatNumber, formatDate } = useI18n();
  const uploadsQuery = useQuery({ queryKey: ["uploads"], queryFn: () => recordsApi.uploads() });
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const uploads = uploadsQuery.data ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return uploads.filter((u) => {
      if (typeFilter !== "all" && u.fileType.toLowerCase() !== typeFilter) return false;
      if (statusFilter !== "all" && u.status !== statusFilter) return false;
      if (q && !u.filename.toLowerCase().includes(q) && !u.uploadedBy.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [uploads, search, typeFilter, statusFilter]);
  const filteredLocalFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return localFiles.filter((file) => {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      if (typeFilter !== "all" && ext !== typeFilter) return false;
      if (statusFilter === "failed") return false;
      return !q || file.name.toLowerCase().includes(q);
    });
  }, [localFiles, search, typeFilter, statusFilter]);

  const downloadLocalFile = (file: File) => {
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = file.name;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5 shadow-[0_1px_2px_rgba(22,36,27,0.05)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[15px] font-semibold">{t("records.upload.recent")}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{t("records.upload.recentSubtitle")}</p>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("records.upload.searchUploads")}
            aria-label={t("records.upload.searchUploads")}
            className="ps-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger aria-label={t("records.upload.type")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("records.upload.allTypes")}</SelectItem>
              {ACCEPTED_EXTENSIONS.map((ext) => (
                <SelectItem key={ext} value={ext}>
                  {ext.toUpperCase()}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger aria-label={t("records.upload.status")} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("records.upload.allStatuses")}</SelectItem>
              <SelectItem value="processed">{t("common.status.processed")}</SelectItem>
              <SelectItem value="failed">{t("common.status.failed")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3">
        {filteredLocalFiles.length > 0 && (
          <div className="mb-3 rounded-lg border border-border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">{t("records.upload.localPreviewNote")}</p>
            <ul className="space-y-2">
              {filteredLocalFiles.map((file) => (
                <li key={`${file.name}-${file.lastModified}`} className="flex items-center gap-2">
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate text-sm" title={file.name}>{file.name}</span>
                  <Button variant="ghost" size="icon" aria-label={`${t("records.upload.previewFile")}: ${file.name}`} onClick={() => onPreview(file)}>
                    <Eye className="size-4" aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`${t("records.upload.downloadFile")}: ${file.name}`} onClick={() => downloadLocalFile(file)}>
                    <Download className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {uploadsQuery.isPending ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : uploadsQuery.isError ? (
          <UploadsError onRetry={() => void uploadsQuery.refetch()} />
        ) : filtered.length === 0 ? (
          <EmptyState
            className="border-0 bg-transparent py-8"
            icon={<FileText className="size-5" />}
            title={t("records.upload.noUploads")}
            description={t("records.upload.noUploadsDesc")}
          />
        ) : (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain scroll-slim">
            {filtered.map((upload) => (
              <li key={upload.id} className="flex gap-3 py-3">
                <IconCircle className="size-9">
                  <FileText className="size-4" />
                </IconCircle>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={upload.filename}>
                    {upload.filename}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{upload.uploadedBy}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                      {upload.fileType}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatNumber(upload.sizeKb)} KB</span>
                    <span className="text-xs text-muted-foreground">
                      {t("records.upload.rowsAdded")}: {formatNumber(upload.rowsAdded)}
                    </span>
                    <span className="text-xs text-muted-foreground">{formatDate(upload.createdAt)}</span>
                    <StatusBadge status={upload.status} label={t(`common.status.${upload.status}`)} className="ms-auto" />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function UploadsError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-3">
      <p className="text-sm font-medium text-destructive">{t("common.error")}</p>
      <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
        {t("common.retry")}
      </Button>
    </div>
  );
}

function ColumnsHintCard() {
  const { t } = useI18n();
  const hint = t("records.upload.columnsHint");
  const colonIndex = hint.indexOf(":");
  return (
    <div className="rounded-xl border border-border bg-muted/50 p-4">
      <p className="text-xs leading-relaxed text-muted-foreground">
        {colonIndex >= 0 ? (
          <>
            {hint.slice(0, colonIndex + 1)}
            <span className="font-mono">{hint.slice(colonIndex + 1)}</span>
          </>
        ) : (
          hint
        )}
      </p>
    </div>
  );
}
