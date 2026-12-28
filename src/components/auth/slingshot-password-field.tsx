"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Eye, EyeOff } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface SlingshotPasswordFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
  invalid?: boolean;
  autoComplete?: string;
  className?: string;
  /** "signup" shows full slingshot fling + strong U-cradle→ring transition. "login" keeps the same elastic CARBONA baseline without nagging strength rules. */
  mode?: "signup" | "login";
  /** Bump to trigger the weak-password slingshot fling externally (e.g. on form submit). */
  flingTrigger?: number;
  /** Bump to trigger the strong U-cradle→ring celebration (e.g. on successful submit). */
  sealTrigger?: number;
  /** Optional callback fired right after the fling animation clears the weak password. */
  onFlung?: (reason: string) => void;
}

type StrengthTier = "empty" | "weak" | "fair" | "strong";

interface BeadParticle {
  id: number;
  startX: number;
  endX: number;
  peakY: number;
  endY: number;
  rotate: number;
}

const COMMON_WEAK_PATTERNS = [
  "123456",
  "12345678",
  "123456789",
  "password",
  "qwerty",
  "abc123",
  "admin",
  "letmein",
  "welcome",
  "carbona",
  "111111",
  "000000",
];

function evaluatePassword(pw: string, isAr: boolean): {
  tier: StrengthTier;
  message: string;
  sag: number;
} {
  if (!pw) {
    return { tier: "empty", message: "", sag: 0 };
  }

  const lower = pw.toLowerCase();
  const isCommon = COMMON_WEAK_PATTERNS.some((p) => lower === p || lower.includes(p));
  const hasSequential = /(0123|1234|2345|3456|4567|5678|6789|abcd|qwerty)/i.test(pw);
  const words = pw.trim().split(/[\s\-_]+/).filter(Boolean);
  const isLongPassphrase = pw.length >= 14 || (words.length >= 3 && pw.length >= 12);
  const hasUpper = /[A-Z]/.test(pw);
  const hasLower = /[a-z]/.test(pw);
  const hasDigit = /\d/.test(pw);
  const hasSymbol = /[^A-Za-z0-9]/.test(pw);
  const variety = [hasUpper, hasLower, hasDigit, hasSymbol].filter(Boolean).length;

  if (isCommon || (pw.length < 8 && !isLongPassphrase)) {
    return {
      tier: "weak",
      message: isAr
        ? isCommon
          ? "كلمة مرور شائعة جداً. جرّب 3 أو 4 كلمات."
          : "ضعيفة. أضف المزيد من الأحرف أو الكلمات."
        : isCommon
          ? "Too common. Try 3 or 4 words."
          : "Weak. Add more length or 1 more word.",
      sag: isCommon ? 26 : Math.min(22, 8 + (8 - pw.length) * 2.2),
    };
  }

  if (hasSequential && pw.length < 12) {
    return {
      tier: "weak",
      message: isAr
        ? "نمط متسلسل معروف. الطول أقوى من الرموز."
        : "Common pattern. Length beats symbols.",
      sag: 20,
    };
  }

  if (isLongPassphrase || (pw.length >= 10 && variety >= 3)) {
    return {
      tier: "strong",
      message: isAr ? "عبارة مرور قوية — محمية." : "Strong passphrase.",
      sag: 0,
    };
  }

  return {
    tier: "fair",
    message: isAr
      ? "قريبة — أضف كلمة أخرى أو أرقام وحروف كبيرة."
      : "Getting closer — add 1 more word or mixed case.",
    sag: 8,
  };
}

/**
 * CARBONA Slingshot Password Field.
 * Mirrors the exact elastic-bowstring → parabolic bead fling (weak) and
 * U-cradle → full glowing ring seal (strong) animation from the reference video,
 * styled exclusively in CARBONA's Deep Forest Green, Muted Gold, and Terracotta palette.
 */
export function SlingshotPasswordField({
  id,
  value,
  onChange,
  describedBy,
  invalid = false,
  autoComplete = "new-password",
  className,
  mode = "signup",
  flingTrigger = 0,
  sealTrigger = 0,
  onFlung,
}: SlingshotPasswordFieldProps) {
  const { dir } = useI18n();
  const isAr = dir === "rtl";
  const reducedMotion = useReducedMotion();

  const [show, setShow] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [phase, setPhase] = React.useState<"idle" | "pull" | "snap" | "cradle" | "ring">("idle");
  const [thrownBeads, setThrownBeads] = React.useState<BeadParticle[]>([]);
  const [flungMessage, setFlungMessage] = React.useState<string | null>(null);

  const timersRef = React.useRef<number[]>([]);
  const beadIdRef = React.useRef(0);
  const lastFlingRef = React.useRef(flingTrigger);
  const lastSealRef = React.useRef(sealTrigger);

  const evalResult = React.useMemo(
    () => (mode === "signup" ? evaluatePassword(value, isAr) : { tier: "empty" as StrengthTier, message: "", sag: 0 }),
    [isAr, mode, value],
  );
  const { tier, message, sag } = evalResult;

  const clearTimers = React.useCallback(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  }, []);

  React.useEffect(() => clearTimers, [clearTimers]);

  const runWeakFling = React.useCallback(() => {
    if (reducedMotion) {
      setFlungMessage(
        isAr ? "تم رفضها: ضعيفة أو شائعة. جرّب عبارة أطول." : "Thrown out: too weak. Try 3 or 4 words.",
      );
      onChange("");
      return;
    }

    clearTimers();
    const beadCount = Math.min(14, Math.max(6, value.length));
    const reason =
      message ||
      (isAr ? "تم طردها: شائعة جداً. جرّب 3 أو 4 كلمات." : "Thrown out: too common. Try 3 or 4 words.");

    // 1. Deep slingshot pullback
    setPhase("pull");
    setFlungMessage(null);

    const t1 = window.setTimeout(() => {
      // 2. Snap upward & launch white/cream password beads across the card in high parabolic arcs
      setPhase("snap");
      const batch: BeadParticle[] = Array.from({ length: beadCount }).map((_, idx) => {
        const spread = (idx / Math.max(1, beadCount - 1)) * 2 - 1; // -1..1
        return {
          id: ++beadIdRef.current,
          startX: 18 + idx * 14,
          endX: 140 + spread * 195 + (Math.random() - 0.5) * 30,
          peakY: -125 - Math.abs(spread) * 45 - Math.random() * 45,
          endY: 16 + Math.random() * 35,
          rotate: spread * 220,
        };
      });
      setThrownBeads(batch);
      setFlungMessage(reason);
      onChange("");
      onFlung?.(reason);

      const t2 = window.setTimeout(() => setPhase("idle"), 280);
      const t3 = window.setTimeout(() => setThrownBeads([]), 920);
      timersRef.current.push(t2, t3);
    }, 240);

    timersRef.current.push(t1);
  }, [clearTimers, isAr, message, onChange, onFlung, reducedMotion, value.length]);

  const runStrongSeal = React.useCallback(() => {
    clearTimers();
    setFlungMessage(null);
    if (reducedMotion) {
      setPhase("ring");
      return;
    }
    // 1. Bend into deep U-cradle holding the beads
    setPhase("cradle");
    const t1 = window.setTimeout(() => {
      // 2. Curl upward into a complete protected ring seal with checkmark
      setPhase("ring");
    }, 380);
    timersRef.current.push(t1);
  }, [clearTimers, reducedMotion]);

  const [dismissedAutoSeal, setDismissedAutoSeal] = React.useState(false);

  // Reset auto-seal dismissal whenever the password drops below strong
  React.useEffect(() => {
    if (tier !== "strong" && dismissedAutoSeal) {
      const t = window.setTimeout(() => setDismissedAutoSeal(false), 0);
      return () => window.clearTimeout(t);
    }
  }, [dismissedAutoSeal, tier]);

  // Live curl into U-cradle → full circle + checkmark as soon as the passphrase becomes strong
  React.useEffect(() => {
    if (mode !== "signup" || tier !== "strong" || dismissedAutoSeal) return;
    if (phase === "cradle" || phase === "ring") return;
    const t = window.setTimeout(() => {
      runStrongSeal();
    }, 260);
    return () => window.clearTimeout(t);
  }, [dismissedAutoSeal, mode, phase, runStrongSeal, tier]);

  // External fling trigger from form submission
  React.useEffect(() => {
    if (flingTrigger !== lastFlingRef.current) {
      lastFlingRef.current = flingTrigger;
      if (value) {
        window.requestAnimationFrame(() => runWeakFling());
      }
    }
  }, [flingTrigger, runWeakFling, value]);

  // External seal trigger from successful sign-up/strong submit
  React.useEffect(() => {
    if (sealTrigger !== lastSealRef.current) {
      lastSealRef.current = sealTrigger;
      window.requestAnimationFrame(() => {
        setDismissedAutoSeal(false);
        runStrongSeal();
      });
    }
  }, [runStrongSeal, sealTrigger]);

  // Calculate live SVG bottom-line bow depth (matches video V-slingshot on weak)
  const activeSag =
    phase === "pull"
      ? 34
      : phase === "snap"
        ? -14
        : mode === "signup"
          ? sag
          : invalid
            ? 14
            : focused && value
              ? 4
              : 0;

  const lineColor =
    phase === "pull" || phase === "snap" || invalid || (flungMessage && !value)
      ? "#c2410c" // CARBONA warm terracotta alert
      : phase === "cradle" || phase === "ring" || tier === "strong"
        ? "#1e7a57" // CARBONA emerald green
        : tier === "fair"
          ? "#b99a62" // CARBONA muted gold
          : tier === "weak"
            ? "#c2410c"
            : focused
              ? "#123c32"
              : "#b99a62";

  const statusText = flungMessage && !value ? flungMessage : mode === "signup" ? message : "";

  return (
    <div className={cn("relative flex flex-col", className)}>
      {/* Strong U-cradle → full glowing CARBONA ring overlay when sealed */}
      <AnimatePresence>
        {(phase === "cradle" || phase === "ring") && (
          <motion.div
            key="carbona-ring-overlay"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            onClick={() => {
              if (mode === "signup" && phase === "ring") {
                setDismissedAutoSeal(true);
                setPhase("idle");
              }
            }}
            role={mode === "signup" && phase === "ring" ? "button" : undefined}
            tabIndex={mode === "signup" && phase === "ring" ? 0 : undefined}
            onKeyDown={(e) => {
              if (mode === "signup" && phase === "ring" && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                setDismissedAutoSeal(true);
                setPhase("idle");
              }
            }}
            className={cn(
              "flex h-28 w-full flex-col items-center justify-center gap-1 rounded-2xl border border-[#1e7a57]/30 bg-[#0f3d2e]/[0.045] transition-colors",
              mode === "signup" && phase === "ring" && "cursor-pointer hover:border-[#1e7a57]/55",
            )}
          >
            <svg viewBox="0 0 120 120" className="h-[74px] w-[74px] overflow-visible">
              <defs>
                <linearGradient id="carbona-seal-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1e7a57" />
                  <stop offset="55%" stopColor="#0f3d2e" />
                  <stop offset="100%" stopColor="#b99a62" />
                </linearGradient>
              </defs>

              {phase === "cradle" ? (
                <>
                  <motion.path
                    d="M 18 42 Q 60 112 102 42"
                    fill="none"
                    stroke="url(#carbona-seal-grad)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    initial={{ pathLength: 0.3, opacity: 0.7 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ duration: 0.42, ease: "easeOut" }}
                  />
                  {Array.from({ length: 11 }).map((_, idx) => {
                    const t = 0.1 + (idx / 10) * 0.8;
                    const cx = 18 + (102 - 18) * t;
                    const cy = 42 + 2 * t * (1 - t) * 70 - 7;
                    return (
                      <motion.circle
                        key={idx}
                        cx={cx}
                        cy={cy}
                        r="3.2"
                        fill="#0f3d2e"
                        className="dark:fill-[#f5f3ec]"
                        initial={{ opacity: 0, y: -12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.025, duration: 0.25 }}
                      />
                    );
                  })}
                </>
              ) : (
                <>
                  <motion.circle
                    cx="60"
                    cy="60"
                    r="38"
                    fill="rgba(15,61,46,0.09)"
                    stroke="url(#carbona-seal-grad)"
                    strokeWidth="3.8"
                    initial={{ pathLength: 0.55, rotate: -90 }}
                    animate={{ pathLength: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 200, damping: 18 }}
                    style={{ originX: "60px", originY: "60px" }}
                  />
                  <motion.path
                    d="M 44 61 L 55 72 L 77 48"
                    fill="none"
                    stroke="#0f3d2e"
                    className="dark:stroke-[#d7f5e5]"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={reducedMotion ? false : { pathLength: 0, opacity: 0 }}
                    animate={{ pathLength: 1, opacity: 1 }}
                    transition={{ delay: 0.06, duration: 0.26 }}
                  />
                </>
              )}
            </svg>
            {phase === "ring" && mode === "signup" && (
              <span className="text-[11px] font-medium text-[#0f3d2e] dark:text-emerald-300">
                {isAr ? "كلمة مرور قوية — اضغط للتعديل" : "Strong passphrase — tap to edit"}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Input Field (matches sibling inputs cleanly; hidden during ring celebration) */}
      {phase !== "cradle" && phase !== "ring" && (
        <div className="relative">
          <div
            className={cn(
              "relative flex h-11 items-center rounded-xl border bg-background px-3 transition-colors duration-200",
              focused ? "border-[#123c32]/50 ring-2 ring-[#0f3d2e]/10" : "border-border/80",
              (invalid || phase === "pull" || phase === "snap" || (mode === "signup" && tier === "weak")) &&
                "border-[#c2410c]/60 ring-2 ring-[#c2410c]/10",
              tier === "strong" && mode === "signup" && "border-[#1e7a57]/60",
            )}
          >
            <input
              id={id}
              type={show ? "text" : "password"}
              value={value}
              autoComplete={autoComplete}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                if (flungMessage) setFlungMessage(null);
                onChange(e.target.value);
              }}
              className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground/60"
            />

            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              aria-label={
                show
                  ? isAr
                    ? "إخفاء كلمة المرور"
                    : "Hide password"
                  : isAr
                    ? "إظهار كلمة المرور"
                    : "Show password"
              }
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>

          {/* Crisp elastic slingshot tension line below the rounded input (no warped SVG dots) */}
          {(activeSag !== 0 || thrownBeads.length > 0 || phase !== "idle") && (
            <div
              aria-hidden="true"
              className="pointer-events-none relative mx-3 -mt-[2px] h-2 w-[calc(100%-1.5rem)] overflow-visible"
            >
              <svg
                viewBox="0 0 360 12"
                preserveAspectRatio="none"
                className="h-full w-full overflow-visible"
              >
                <motion.path
                  fill="none"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  animate={{
                    d: `M 0 2 Q 180 ${2 + Math.min(24, Math.max(-10, activeSag * 0.65))} 360 2`,
                    stroke: lineColor,
                  }}
                  transition={
                    phase === "snap"
                      ? { type: "spring", stiffness: 540, damping: 12 }
                      : { type: "spring", stiffness: 260, damping: 20 }
                  }
                />
              </svg>
            </div>
          )}

          {/* Parabolic thrown beads (perfectly round HTML circles) exploding on weak submit */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-0 overflow-visible">
            <AnimatePresence>
              {thrownBeads.map((bead, idx) => (
                <motion.span
                  key={bead.id}
                  initial={{
                    x: bead.startX,
                    y: 22,
                    opacity: 1,
                    scale: 1,
                  }}
                  animate={{
                    x: [bead.startX, (bead.startX + bead.endX) / 2, bead.endX],
                    y: [22, bead.peakY, bead.endY],
                    opacity: [1, 1, 0],
                    scale: [1, 1.15, 0.7],
                    rotate: bead.rotate,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{
                    duration: 0.78,
                    delay: idx * 0.016,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="pointer-events-none absolute top-0 size-2.5 rounded-full bg-[#0f3d2e] shadow-[0_0_0_1.5px_#b99a62] dark:bg-[#f5f3ec]"
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Subtle inline feedback text (tightly aligned to field) */}
      {statusText && phase !== "cradle" && phase !== "ring" && (
        <p
          aria-live="polite"
          className={cn(
            "mt-1.5 text-xs font-medium transition-colors",
            flungMessage && !value
              ? "text-[#c2410c]"
              : tier === "strong"
                ? "text-[#0f3d2e] dark:text-emerald-300"
                : tier === "fair"
                  ? "text-[#8b6d31] dark:text-[#e6be6a]"
                  : "text-[#c2410c]",
          )}
        >
          {statusText}
        </p>
      )}
    </div>
  );
}
