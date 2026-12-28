"use client";

import { cn } from "@/lib/utils";

/** Icon wrapper — soft sage circle used across KPI cards and insights. */
export function IconCircle({
  children,
  tone = "sage",
  className,
}: {
  children: React.ReactNode;
  tone?: "sage" | "gold" | "red" | "blue";
  className?: string;
}) {
  const tones: Record<string, string> = {
    sage: "bg-accent text-forest-700 dark:text-emerald-300",
    gold: "bg-gold/15 text-gold",
    red: "bg-destructive/10 text-destructive",
    blue: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
  };
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-full",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** KPI stat card matching the live dashboard pattern. */
export function KpiCard({
  icon,
  label,
  value,
  unit,
  sub,
  delta,
  deltaGoodWhenDown = false,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit?: string;
  sub?: React.ReactNode;
  delta?: { value: number; label?: string } | null;
  /** When true a negative delta renders green (e.g. energy, CO₂, intensity). */
  deltaGoodWhenDown?: boolean;
  className?: string;
}) {
  const deltaUp = (delta?.value ?? 0) > 0;
  const deltaGood = deltaGoodWhenDown ? !deltaUp : deltaUp;
  return (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col rounded-2xl border border-border/80 bg-card p-4 shadow-[0_2px_10px_-2px_rgba(15,61,46,0.05)] transition-colors hover:border-border",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-[13px] font-medium leading-snug text-muted-foreground">
          {label}
        </p>
        <IconCircle className="size-8 shrink-0 [&_svg]:size-4">{icon}</IconCircle>
      </div>

      <p className="mt-3 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="display text-[24px] font-bold leading-none tracking-tight text-foreground tabular-nums xl:text-[26px]">
          {value}
        </span>
        {unit && (
          <span className="whitespace-nowrap text-xs font-medium text-muted-foreground">
            {unit}
          </span>
        )}
      </p>

      {(delta || sub) && (
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-0.5 pt-2.5 text-[11px] leading-snug">
          {delta && (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 whitespace-nowrap font-semibold tabular-nums",
                deltaGood ? "text-forest-600 dark:text-emerald-400" : "text-destructive",
              )}
            >
              {deltaUp ? "▲" : "▼"} {Math.abs(delta.value)}%
            </span>
          )}
          {sub && <span className="min-w-0 text-muted-foreground">{sub}</span>}
        </div>
      )}
    </div>
  );
}

/** Status pill — Active / Pending / Warning / Completed / Alert etc. */
export function StatusBadge({
  status,
  label,
  className,
}: {
  status:
    | "ACTIVE"
    | "PENDING"
    | "INACTIVE"
    | "RUNNING"
    | "WARNING"
    | "MAINTENANCE"
    | "Completed"
    | "Alert"
    | "processed"
    | "failed";
  label: string;
  className?: string;
}) {
  const tones: Record<string, string> = {
    ACTIVE: "bg-accent text-forest-700 dark:text-emerald-300",
    RUNNING: "bg-accent text-forest-700 dark:text-emerald-300",
    Completed: "bg-accent text-forest-700 dark:text-emerald-300",
    processed: "bg-accent text-forest-700 dark:text-emerald-300",
    PENDING: "bg-gold/15 text-amber-700 dark:text-amber-300",
    WARNING: "bg-destructive/10 text-destructive",
    Alert: "bg-destructive/10 text-destructive",
    failed: "bg-destructive/10 text-destructive",
    INACTIVE: "bg-muted text-muted-foreground",
    MAINTENANCE: "bg-muted text-muted-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
        tones[status],
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Empty state used wherever a dataset or list has no rows. */
export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-background/60 px-6 py-10 text-center",
        className,
      )}
    >
      {icon && (
        <span className="mb-1 inline-flex size-11 items-center justify-center rounded-full bg-accent text-forest-700 dark:text-emerald-300">
          {icon}
        </span>
      )}
      <p className="font-medium text-foreground">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
