"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiMessageContent } from "@/components/app/ai-message-content";
import { cn } from "@/lib/utils";
import type { SearchConstraints, SearchResultSnapshot } from "@/lib/ai/search-types";

export interface SearchResultsCardProps {
  snapshot: SearchResultSnapshot;
  canGoBack: boolean;
  historyPosition: { current: number; total: number };
  isSearching: boolean;
  error?: string | null;
  onSearchAgain: (snapshot: SearchResultSnapshot) => void;
  onRefine: (snapshot: SearchResultSnapshot, patch: SearchConstraints) => void;
  onExpandSources: (snapshot: SearchResultSnapshot) => void;
  onPreviousResults: () => void;
  onNewSearch: () => void;
}

const MODE_LABELS = {
  new_search: { ar: "بحث جديد", en: "New search" },
  re_search: { ar: "بحث محدّث", en: "Re-search" },
  refine: { ar: "بحث مُنقَّح", en: "Refined search" },
  expand_sources: { ar: "توسيع المصادر", en: "Expanded sources" },
} as const;

export function SearchResultsCard({
  snapshot,
  canGoBack,
  historyPosition,
  isSearching,
  error,
  onSearchAgain,
  onRefine,
  onExpandSources,
  onPreviousResults,
  onNewSearch,
}: SearchResultsCardProps) {
  const [showRefinements, setShowRefinements] = useState(false);
  const ar = snapshot.isArabic;
  const dir = ar ? "rtl" : "ltr";

  const activeConstraintChips: string[] = [];
  if (snapshot.constraints.region) {
    activeConstraintChips.push(ar ? `المنطقة: ${snapshot.constraints.region}` : snapshot.constraints.region);
  }
  if (snapshot.constraints.timeframe) {
    activeConstraintChips.push(ar ? "آخر سنة" : snapshot.constraints.timeframe);
  }
  if (snapshot.constraints.sourceType === "official") {
    activeConstraintChips.push(ar ? "مصادر رسمية" : "Official sources");
  } else if (snapshot.constraints.sourceType === "academic") {
    activeConstraintChips.push(ar ? "مصادر أكاديمية" : "Academic sources");
  }
  if (snapshot.constraints.excludeOld) {
    activeConstraintChips.push(ar ? "بدون مصادر قديمة" : "Exclude old");
  }
  if (snapshot.constraints.compare) {
    activeConstraintChips.push(ar ? "مقارنة" : "Comparison");
  }

  return (
    <section
      dir={dir}
      aria-label={ar ? "نتائج البحث المباشر" : "Live search results"}
      className="my-3 overflow-hidden rounded-2xl border border-forest-700/20 bg-card shadow-sm dark:border-border"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-forest-950/[0.03] px-4 py-2.5 dark:bg-muted/30">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-forest-900 px-2.5 py-0.5 text-[11px] font-medium text-[#f9f5ec]">
            <Search className="size-3 text-[var(--gold)]" aria-hidden="true" />
            {MODE_LABELS[snapshot.mode][ar ? "ar" : "en"]}
          </span>
          <span className="truncate text-xs font-medium text-foreground">{snapshot.query}</span>
          {snapshot.newSourceCount > 0 &&
            (snapshot.mode === "re_search" || snapshot.mode === "expand_sources") && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--gold)]/20 px-2 py-0.5 text-[10px] font-semibold text-foreground">
                <Sparkles className="size-2.5" aria-hidden="true" />
                {ar ? `+${snapshot.newSourceCount} مصادر جديدة` : `+${snapshot.newSourceCount} new`}
              </span>
            )}
        </div>
        <span className="text-[11px] tabular-nums text-muted-foreground">
          {historyPosition.current}/{historyPosition.total}
        </span>
      </div>

      {/* Active constraint chips */}
      {activeConstraintChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-b border-border/50 px-4 py-2">
          {activeConstraintChips.map((chip) => (
            <span
              key={chip}
              className="rounded-full border border-forest-700/20 bg-accent px-2.5 py-0.5 text-[11px] font-medium text-accent-foreground"
            >
              {chip}
            </span>
          ))}
        </div>
      )}

      {/* Loading banner when running a fresh search */}
      {isSearching && (
        <div className="flex items-center gap-2 border-b border-forest-700/15 bg-[var(--gold)]/10 px-4 py-2 text-xs font-medium text-foreground">
          <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
          {ar ? "جاري تنفيذ بحث مباشر جديد واسترجاع المصادر..." : "Running a fresh live search and retrieving sources..."}
        </div>
      )}

      {/* Transparent error banner */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b border-destructive/20 bg-destructive/5 px-4 py-2.5 text-xs text-destructive"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Formatted synthesis */}
      <div className="px-4 py-3.5 text-sm">
        <AiMessageContent content={snapshot.summaryMarkdown} />
      </div>

      {/* Verified Source Cards */}
      <div className="border-t border-border/60 bg-muted/20 px-4 py-3">
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-forest-800 dark:text-emerald-400">
          {ar
            ? `المصادر الموثقة (${snapshot.sources.length})`
            : `Verified Sources (${snapshot.sources.length})`}
        </p>
        {snapshot.sources.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {ar
              ? "لم يُرجع محرك البحث روابط مصادر مباشرة لهذا الاستعلام."
              : "The search provider did not return direct source links for this query."}
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {snapshot.sources.map((source) => (
              <li key={source.id}>
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex h-full items-start gap-2.5 rounded-xl border border-border/80 bg-card px-3 py-2 text-xs transition-colors hover:border-primary/40 hover:bg-accent/40"
                >
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-md bg-forest-900 text-[10px] font-semibold text-[#f9f5ec]">
                    {source.index}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="line-clamp-1 font-medium text-foreground group-hover:text-primary">
                        {source.title}
                      </span>
                      {source.isNew && (
                        <span className="shrink-0 rounded bg-[var(--gold)]/25 px-1.5 py-0.5 text-[9px] font-semibold text-foreground">
                          {ar ? "جديد" : "NEW"}
                        </span>
                      )}
                    </div>
                    <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                      {source.domain}
                      <ExternalLink className="size-2.5 shrink-0 opacity-70" aria-hidden="true" />
                    </span>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Refine quick pills */}
      {showRefinements && (
        <div className="flex flex-wrap gap-1.5 border-t border-border/60 bg-background/60 px-4 py-2.5">
          {[
            { label: ar ? "مصر فقط" : "Egypt only", patch: { region: "Egypt" } },
            { label: ar ? "مصادر رسمية" : "Official sources", patch: { sourceType: "official" as const } },
            { label: ar ? "مصادر أكاديمية" : "Academic sources", patch: { sourceType: "academic" as const } },
            { label: ar ? "آخر سنة" : "Last year", patch: { timeframe: "last year" } },
            { label: ar ? "استبعاد القديم" : "Exclude old", patch: { excludeOld: true } },
            { label: ar ? "قارن النتائج" : "Compare results", patch: { compare: true } },
          ].map((item) => (
            <Button
              key={item.label}
              type="button"
              size="sm"
              variant="outline"
              disabled={isSearching}
              onClick={() => {
                setShowRefinements(false);
                onRefine(snapshot, item.patch);
              }}
              className="h-7 rounded-full border-forest-700/25 bg-card px-2.5 text-[11px] hover:bg-forest-900 hover:text-[#f9f5ec] dark:border-border dark:hover:bg-primary dark:hover:text-primary-foreground"
            >
              {item.label}
            </Button>
          ))}
        </div>
      )}

      {/* Search History & Action Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSearching}
            onClick={() => onSearchAgain(snapshot)}
            className="h-8 gap-1.5 rounded-full bg-card px-3 text-xs"
          >
            <RefreshCw className={cn("size-3.5", isSearching && "animate-spin")} aria-hidden="true" />
            {ar ? "ابحث تاني" : "Search Again"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isSearching}
            onClick={() => onExpandSources(snapshot)}
            className="h-8 gap-1.5 rounded-full bg-card px-3 text-xs"
          >
            <Sparkles className="size-3.5 text-[var(--gold)]" aria-hidden="true" />
            {ar ? "مصادر أكتر" : "More Sources"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={showRefinements ? "secondary" : "outline"}
            disabled={isSearching}
            onClick={() => setShowRefinements((prev) => !prev)}
            className="h-8 gap-1.5 rounded-full bg-card px-3 text-xs"
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            {ar ? "تنقيح البحث" : "Refine Search"}
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!canGoBack || isSearching}
            onClick={onPreviousResults}
            className="h-8 gap-1 rounded-full px-2.5 text-xs"
          >
            <ArrowLeft className={cn("size-3.5", ar && "rotate-180")} aria-hidden="true" />
            {ar ? "النتائج السابقة" : "Previous Results"}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={isSearching}
            onClick={onNewSearch}
            className="h-8 gap-1 rounded-full px-2.5 text-xs text-forest-800 hover:bg-accent dark:text-emerald-400"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            {ar ? "بحث جديد" : "New Search"}
          </Button>
        </div>
      </div>
    </section>
  );
}
