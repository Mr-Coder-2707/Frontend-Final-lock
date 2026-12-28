"use client";

import { AlertTriangle, Pause } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VoiceAudioBands } from "@/hooks/use-gemini-live";
import type { VoiceState } from "@/lib/ai/voice-types";

interface VoiceOrbProps {
  state: VoiceState;
  audioLevel: number;
  audioBands?: VoiceAudioBands;
  waveform: number[];
  isPaused: boolean;
  onClick: () => void;
  ariaLabel: string;
}

const ZERO_BANDS: VoiceAudioBands = { bass: 0, mid: 0, treble: 0 };

const PARTICLE_ANCHORS = [
  { x: 50, y: 12, size: 2.2 },
  { x: 24, y: 34, size: 1.8 },
  { x: 76, y: 34, size: 1.8 },
  { x: 16, y: 66, size: 2.0 },
  { x: 84, y: 66, size: 2.0 },
  { x: 34, y: 84, size: 1.5 },
  { x: 66, y: 84, size: 1.5 },
  { x: 50, y: 90, size: 1.9 },
] as const;

/**
 * CARBONA Animated Geometric Voice Avatar.
 * Built around the official CARBONA pyramid mark (`/mascot.png`) layered with
 * holographic triangular geometry that reacts directly to real Web Audio API
 * AnalyserNode amplitude and bass/mid/treble frequency bands.
 */
export function VoiceOrb({
  state,
  audioLevel,
  audioBands = ZERO_BANDS,
  waveform,
  isPaused,
  onClick,
  ariaLabel,
}: VoiceOrbProps) {
  const isListening = state === "listening" && !isPaused;
  const isProcessing = state === "processing";
  const isThinking = state === "thinking";
  const isSpeaking = state === "speaking" && !isPaused;
  const isInterrupted = state === "interrupted";
  const isError = state === "error";
  const isActiveAudio = isListening || isSpeaking;

  const { bass, mid, treble } = isActiveAudio ? audioBands : ZERO_BANDS;
  const energy = isActiveAudio ? Math.min(1, audioLevel) : 0;

  // Dynamic geometric transforms driven purely by real audio bands
  const outerTriScale = isSpeaking
    ? 1 + bass * 0.2 + energy * 0.08
    : isListening
      ? 1 + bass * 0.16 + energy * 0.06
      : 1;
  const midTriScale = isSpeaking
    ? 1 + mid * 0.16 + energy * 0.05
    : isListening
      ? 1 + mid * 0.12 + energy * 0.04
      : 1;
  const innerTriScale = isSpeaking
    ? 1 + treble * 0.14 + energy * 0.04
    : isListening
      ? 1 + treble * 0.1 + energy * 0.03
      : 1;

  const pyramidScale = isSpeaking
    ? 1 + energy * 0.1 + bass * 0.05
    : isListening
      ? 1 + energy * 0.08 + bass * 0.03
      : 1;

  const tiltY = isActiveAudio ? (mid - treble) * 14 : 0;
  const tiltX = isActiveAudio ? (bass - 0.5 * mid) * -8 : 0;
  const glowIntensity = isActiveAudio ? 0.28 + energy * 0.52 : state === "idle" ? 0.2 : 0.16;

  return (
    <div className="flex flex-col items-center gap-6">
      <div
        className="relative grid size-56 place-items-center sm:size-64"
        style={{ perspective: "900px" }}
      >
        {/* Ambient holographic radial aura */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-1 rounded-full blur-2xl transition-all duration-200",
            state === "idle" &&
              "animate-[pulse_4.5s_ease-in-out_infinite] bg-[radial-gradient(circle,rgba(212,168,87,0.22)_0%,rgba(46,107,86,0.18)_45%,transparent_72%)] motion-reduce:animate-none",
            isListening &&
              "bg-[radial-gradient(circle,rgba(212,168,87,0.42)_0%,rgba(46,107,86,0.22)_48%,transparent_75%)]",
            (isProcessing || isThinking) &&
              "bg-[radial-gradient(circle,rgba(120,169,138,0.34)_0%,rgba(15,61,46,0.24)_50%,transparent_74%)]",
            isSpeaking &&
              "bg-[radial-gradient(circle,rgba(212,168,87,0.46)_0%,rgba(46,107,86,0.32)_46%,transparent_76%)]",
            isInterrupted &&
              "bg-[radial-gradient(circle,rgba(245,158,11,0.3)_0%,rgba(120,82,20,0.18)_50%,transparent_72%)]",
            isError &&
              "bg-[radial-gradient(circle,rgba(220,38,38,0.28)_0%,rgba(127,29,29,0.14)_50%,transparent_72%)]",
            isPaused && "bg-muted/40",
          )}
          style={{
            opacity: isActiveAudio ? Math.min(1, 0.55 + energy * 0.6) : undefined,
            transform: isActiveAudio ? `scale(${1 + bass * 0.18})` : undefined,
          }}
        />

        {/* Layered SVG Triangular Geometry & Audio-Reactive Energy Waves */}
        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          <defs>
            <linearGradient id="carbona-gold-edge" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ebd9b7" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#d4a857" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#78a98a" stopOpacity="0.7" />
            </linearGradient>
            <linearGradient id="carbona-forest-fill" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stopColor="#2e6b56" stopOpacity="0.28" />
              <stop offset="65%" stopColor="#0f3d2e" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#00261a" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="carbona-cream-wave" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#d4a857" stopOpacity="0.15" />
              <stop offset="50%" stopColor="#f9f5ec" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#d4a857" stopOpacity="0.15" />
            </linearGradient>
          </defs>

          {/* Outer Energy Wave Triangle (bass-reactive) */}
          <g
            style={{
              transformOrigin: "100px 106px",
              transform: `scale(${outerTriScale}) rotate(${isActiveAudio ? (mid - bass) * 6 : 0}deg)`,
              transition: isActiveAudio ? "transform 90ms ease-out" : "transform 450ms ease-out",
            }}
            className={cn(
              (isProcessing || isThinking) &&
                "origin-[100px_106px] animate-[spin_10s_linear_infinite] motion-reduce:animate-none",
            )}
          >
            <polygon
              points="100,14 184,158 16,158"
              fill="none"
              stroke={isError ? "rgba(220,38,38,0.45)" : isInterrupted ? "rgba(245,158,11,0.5)" : "url(#carbona-gold-edge)"}
              strokeWidth={isActiveAudio ? 1.2 + bass * 1.4 : 1}
              strokeOpacity={isActiveAudio ? 0.35 + energy * 0.55 : isPaused ? 0.18 : 0.28}
              strokeDasharray={isProcessing || isThinking ? "10 8" : undefined}
              strokeLinejoin="round"
            />
          </g>

          {/* Mid Translucent Geometric Pyramid Layer (mid-reactive) */}
          <g
            style={{
              transformOrigin: "100px 106px",
              transform: `scale(${midTriScale}) rotate(${isActiveAudio ? (treble - mid) * 8 : 0}deg)`,
              transition: isActiveAudio ? "transform 85ms ease-out" : "transform 420ms ease-out",
            }}
            className={cn(
              isThinking &&
                "origin-[100px_106px] animate-[spin_7s_linear_infinite_reverse] motion-reduce:animate-none",
            )}
          >
            <polygon
              points="100,26 172,150 28,150"
              fill={isError ? "rgba(220,38,38,0.06)" : "url(#carbona-forest-fill)"}
              stroke={isListening ? "#d4a857" : isSpeaking ? "#78a98a" : isInterrupted ? "#f59e0b" : "#2e6b56"}
              strokeWidth={isActiveAudio ? 1.1 + mid * 1.2 : 0.9}
              strokeOpacity={isActiveAudio ? 0.45 + mid * 0.45 : isPaused ? 0.2 : 0.36}
              strokeLinejoin="round"
            />
          </g>

          {/* Inner Inverted Lattice Triangle (treble-reactive holographic frame) */}
          <g
            style={{
              transformOrigin: "100px 106px",
              transform: `scale(${innerTriScale})`,
              transition: isActiveAudio ? "transform 80ms ease-out" : "transform 400ms ease-out",
            }}
            className={cn(
              (isProcessing || isThinking) &&
                "origin-[100px_106px] animate-[spin_5.5s_linear_infinite] motion-reduce:animate-none",
            )}
          >
            <polygon
              points="100,164 42,66 158,66"
              fill="none"
              stroke="url(#carbona-cream-wave)"
              strokeWidth={isActiveAudio ? 0.9 + treble * 1.1 : 0.75}
              strokeOpacity={isActiveAudio ? 0.3 + treble * 0.55 : isThinking || isProcessing ? 0.4 : 0.16}
              strokeLinejoin="round"
            />
          </g>

          {/* Audio-reactive expanding energy ring */}
          {isActiveAudio && (
            <circle
              cx="100"
              cy="104"
              r={68 + bass * 18 + energy * 10}
              fill="none"
              stroke={isListening ? "#d4a857" : "#78a98a"}
              strokeWidth={1 + energy * 1.4}
              strokeOpacity={0.18 + energy * 0.45}
              style={{ transition: "r 90ms ease-out, stroke-opacity 90ms ease-out" }}
            />
          )}

          {/* Subtle holographic light particles near pyramid vertices */}
          {PARTICLE_ANCHORS.map((pt, idx) => {
            const bandVal = idx % 3 === 0 ? bass : idx % 3 === 1 ? mid : treble;
            const cx = pt.x * 2 + (isActiveAudio ? (idx % 2 === 0 ? -1 : 1) * bandVal * 6 : 0);
            const cy = pt.y * 2 - (isActiveAudio ? bandVal * 8 : 0);
            return (
              <circle
                key={idx}
                cx={cx}
                cy={cy}
                r={pt.size + (isActiveAudio ? bandVal * 1.6 : 0)}
                fill={idx % 2 === 0 ? "#d4a857" : "#f9f5ec"}
                fillOpacity={isActiveAudio ? 0.35 + bandVal * 0.65 : isThinking || isProcessing ? 0.5 : 0.22}
                className={cn(
                  (isThinking || isProcessing) && "animate-pulse motion-reduce:animate-none",
                )}
                style={{
                  animationDelay: isThinking || isProcessing ? `${idx * 120}ms` : undefined,
                  transition: "cx 110ms ease-out, cy 110ms ease-out, r 110ms ease-out, fill-opacity 110ms ease-out",
                }}
              />
            );
          })}
        </svg>

        {/* Interactive Official CARBONA Pyramid Avatar Button */}
        <button
          type="button"
          onClick={onClick}
          aria-label={ariaLabel}
          className={cn(
            "group relative z-10 grid size-36 cursor-pointer place-items-center rounded-full border transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)] focus-visible:ring-offset-4 focus-visible:ring-offset-background sm:size-40",
            state === "idle" &&
              "border-forest-700/35 bg-[radial-gradient(circle_at_50%_38%,#1b523e_0%,#0f3d2e_56%,#00261a_100%)]",
            isListening &&
              "border-[var(--gold)]/85 bg-[radial-gradient(circle_at_50%_34%,#24624b_0%,#0f3d2e_54%,#00261a_100%)]",
            (isProcessing || isThinking) &&
              "border-[var(--gold)]/55 bg-[radial-gradient(circle_at_50%_36%,#1f5743_0%,#0d3528_58%,#002116_100%)]",
            isSpeaking &&
              "border-[var(--gold)]/90 bg-[radial-gradient(circle_at_50%_32%,#2e6b56_0%,#0f3d2e_54%,#00261a_100%)]",
            isInterrupted &&
              "border-amber-400/75 bg-[radial-gradient(circle_at_50%_36%,#6b4e1e_0%,#3d2f16_60%,#1a140a_100%)]",
            isError &&
              "border-destructive/70 bg-[radial-gradient(circle_at_50%_36%,#a2442e_0%,#6c291b_62%,#36120a_100%)]",
            isPaused &&
              "border-border bg-[radial-gradient(circle_at_50%_36%,#3f5149_0%,#21302a_62%,#101915_100%)]",
          )}
          style={{
            transform: `scale(${pyramidScale}) rotateY(${tiltY}deg) rotateX(${tiltX}deg)`,
            boxShadow: isError
              ? "0 16px 40px rgba(127,29,29,0.35)"
              : isListening
                ? `0 18px 46px rgba(0,38,26,0.36), 0 0 ${Math.round(28 + energy * 34)}px rgba(212,168,87,${glowIntensity})`
                : isSpeaking
                  ? `0 20px 52px rgba(0,38,26,0.4), 0 0 ${Math.round(32 + energy * 40)}px rgba(120,169,138,${glowIntensity})`
                  : "0 18px 44px rgba(0,38,26,0.32), 0 0 24px rgba(212,168,87,0.16)",
          }}
        >
          {/* Specular top-rim cream sheen */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-1.5 rounded-full bg-[radial-gradient(circle_at_50%_14%,rgba(249,245,236,0.22)_0%,transparent_52%)]"
          />

          {/* Official CARBONA Pyramid Mascot */}
          <div
            className={cn(
              "relative z-10 flex items-center justify-center transition-transform duration-200 group-hover:scale-105",
              state === "idle" && "animate-[pulse_4.5s_ease-in-out_infinite] motion-reduce:animate-none",
            )}
          >
            <img
              src="/mascot.png"
              alt=""
              draggable={false}
              className={cn(
                "pointer-events-none h-auto w-24 select-none object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.35)] sm:w-28",
                isPaused && "opacity-65 grayscale-[0.35]",
                isError && "opacity-55",
              )}
              style={{
                filter: isSpeaking
                  ? `drop-shadow(0 0 ${Math.round(8 + energy * 16)}px rgba(212,168,87,${0.35 + energy * 0.45}))`
                  : isListening
                    ? `drop-shadow(0 0 ${Math.round(6 + energy * 12)}px rgba(235,217,183,${0.3 + energy * 0.45}))`
                    : undefined,
              }}
            />

            {/* Small state glyph badge when paused or error */}
            {(isError || isPaused) && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -bottom-1 -end-1 grid size-7 place-items-center rounded-full border shadow-sm",
                  isError
                    ? "border-destructive/60 bg-destructive text-white"
                    : "border-border bg-forest-950 text-[#f9f5ec]",
                )}
              >
                {isError ? (
                  <AlertTriangle className="size-3.5" />
                ) : (
                  <Pause className="size-3.5" />
                )}
              </span>
            )}
          </div>
        </button>
      </div>

      {/* Real Web Audio AnalyserNode Frequency Waveform */}
      <div className="flex h-10 items-center justify-center gap-1" aria-hidden="true">
        {waveform.map((level, index) => {
          const heightPct = isActiveAudio
            ? Math.max(12, Math.min(100, Math.round(level * 100)))
            : isThinking || isProcessing
              ? 20 + Math.round(14 * Math.abs(Math.sin(index * 0.55)))
              : 12;
          return (
            <span
              key={index}
              className={cn(
                "w-1 rounded-full transition-all duration-75",
                isListening
                  ? "bg-[var(--gold)]"
                  : isSpeaking
                    ? "bg-forest-700"
                    : isThinking || isProcessing
                      ? "animate-pulse bg-forest-600/60 motion-reduce:animate-none"
                      : isInterrupted
                        ? "bg-amber-500/60"
                        : isError
                          ? "bg-destructive/50"
                          : "bg-forest-700/25",
              )}
              style={{
                height: `${heightPct}%`,
                animationDelay: isThinking || isProcessing ? `${index * 45}ms` : undefined,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}