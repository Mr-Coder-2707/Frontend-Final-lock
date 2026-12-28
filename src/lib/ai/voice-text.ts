import type { VoiceLanguage } from "./voice-types.ts";

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;
const LATIN_CHAR_RE = /[A-Za-z]/g;

/**
 * Strips Markdown formatting and fenced code/data blocks so TTS speaks
 * clean, natural sentences instead of reading syntax or JSON aloud.
 */
export function sanitizeForSpeech(raw: string): string {
  return raw
    // Remove complete fenced carbona-data / code blocks
    .replace(/```[\s\S]*?```/g, " ")
    // Remove any trailing unclosed fenced block (e.g. during interrupted streams)
    .replace(/```[\s\S]*$/g, " ")
    // Replace markdown links [label](url) with just the label
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    // Strip inline code backticks while keeping content
    .replace(/`([^`]+)`/g, "$1")
    // Strip bold/italic/strikethrough markers
    .replace(/(\*\*|__|\*|_|~~)/g, "")
    // Strip heading hashes and blockquote markers
    .replace(/^\s{0,3}(?:#{1,6}|>+)\s*/gm, "")
    // Convert markdown table dividers to empty and pipes to natural pauses
    .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm, " ")
    .replace(/\|/g, ", ")
    // Normalize bullet prefixes to short pauses
    .replace(/^\s*[-*+]\s+/gm, "")
    // Replace common chemistry/unit notation for smoother speech (longest first)
    .replace(/tCO[₂2]e/gi, "tonnes of CO2 equivalent")
    .replace(/CO[₂2]e/gi, "CO2 equivalent")
    .replace(/CO₂/g, "CO2")
    // Collapse whitespace
    .replace(/\n{2,}/g, ". ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Detects whether a text segment is predominantly Arabic or English.
 */
export function detectTextLanguage(text: string): "ar" | "en" {
  const arCount = (text.match(ARABIC_CHAR_RE) ?? []).length;
  const enCount = (text.match(LATIN_CHAR_RE) ?? []).length;
  if (arCount === 0 && enCount === 0) return "en";
  return arCount >= enCount ? "ar" : "en";
}

/**
 * Resolves the BCP-47 speech recognition language tag given the user's
 * preference and current UI locale.
 */
export function resolveRecognitionLang(
  preference: VoiceLanguage,
  appLocale: "ar" | "en",
): string {
  if (preference !== "auto") return preference;
  return appLocale === "ar" ? "ar-EG" : "en-US";
}

/**
 * Finds the earliest safe sentence boundary index (exclusive) in `text`,
 * ignoring decimal points between digits (e.g. `1,250.45`).
 * Returns -1 when no safe boundary is found.
 */
function findSafeBoundary(text: string): { endIndex: number; isNewline: boolean } | null {
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") {
      let end = i + 1;
      while (end < text.length && text[end] === "\n") end++;
      return { endIndex: end, isNewline: true };
    }
    if (ch === "." || ch === "!" || ch === "?" || ch === "؟" || ch === "؛") {
      // Never split inside decimal numbers like 12.5 or 1,250.45
      if (ch === ".") {
        const prev = i > 0 ? text[i - 1] : "";
        const next = i + 1 < text.length ? text[i + 1] : "";
        if (/\d/.test(prev) && /\d/.test(next)) continue;
      }
      let end = i + 1;
      while (end < text.length && /[.!?؟؛]/.test(text[end] ?? "")) end++;
      return { endIndex: end, isNewline: false };
    }
  }
  return null;
}

/**
 * Splits a growing stream buffer into complete speakable chunks while
 * leaving any unfinished trailing fragment for the next delta.
 * Tracks `inCodeFence` so streamed ```carbona-data / code blocks are never
 * read aloud by TTS.
 */
export function extractSpeakableChunks(
  buffer: string,
  inCodeFence = false,
): {
  chunks: string[];
  remainder: string;
  inCodeFence: boolean;
} {
  const chunks: string[] = [];
  let remaining = buffer;
  let insideFence = inCodeFence;

  while (remaining.length > 0) {
    const fenceIdx = remaining.indexOf("```");

    if (insideFence) {
      if (fenceIdx === -1) {
        // Still inside fenced block — discard everything and wait for closing ```
        return { chunks, remainder: "", inCodeFence: true };
      }
      // Drop everything up to and including closing ```
      remaining = remaining.slice(fenceIdx + 3);
      insideFence = false;
      continue;
    }

    // Check if a code fence opens before any sentence boundary
    const boundary = findSafeBoundary(remaining);
    if (fenceIdx !== -1 && (!boundary || fenceIdx < boundary.endIndex)) {
      const beforeFence = sanitizeForSpeech(remaining.slice(0, fenceIdx));
      if (beforeFence.length > 0) chunks.push(beforeFence);
      remaining = remaining.slice(fenceIdx + 3);
      insideFence = true;
      continue;
    }

    if (!boundary) break;

    const candidate = remaining.slice(0, boundary.endIndex).trim();

    // Avoid speaking tiny fragments like "1." or "e.g." alone unless a newline ends it
    if (candidate.length < 18 && !boundary.isNewline) {
      const nextSlice = remaining.slice(boundary.endIndex);
      if (!findSafeBoundary(nextSlice)) break;
    }

    const clean = sanitizeForSpeech(candidate);
    if (clean.length > 0) chunks.push(clean);
    remaining = remaining.slice(boundary.endIndex);
  }

  return { chunks, remainder: remaining, inCodeFence: insideFence };
}

/**
 * Picks the best available SpeechSynthesisVoice for a target language.
 * Prefers Egyptian Arabic (ar-EG) when speaking Arabic, falling back to
 * any Arabic voice.
 */
export function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  targetLang: "ar" | "en",
  preferredVoiceURI?: string | null,
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  if (preferredVoiceURI) {
    const explicit = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (explicit) return explicit;
  }

  const normalized = voices.map((v) => ({
    voice: v,
    lang: v.lang.toLowerCase().replace("_", "-"),
  }));

  if (targetLang === "ar") {
    const egypt = normalized.find((item) => item.lang.startsWith("ar-eg"));
    if (egypt) return egypt.voice;
    const anyArabic = normalized.find((item) => item.lang.startsWith("ar"));
    if (anyArabic) return anyArabic.voice;
    return null;
  }

  const naturalEn = normalized.find(
    (item) =>
      (item.lang === "en-us" || item.lang === "en-gb") &&
      /google|microsoft|samantha|natural|neural|online/i.test(item.voice.name),
  );
  if (naturalEn) return naturalEn.voice;

  const anyEn = normalized.find((item) => item.lang.startsWith("en"));
  return anyEn?.voice ?? voices[0] ?? null;
}

/**
 * Formats a voice language code into a concise display label.
 */
export function formatVoiceLangLabel(lang: string): string {
  const lower = lang.toLowerCase().replace("_", "-");
  if (lower.startsWith("ar-eg")) return "العربية (مصر)";
  if (lower.startsWith("ar-sa")) return "العربية (السعودية)";
  if (lower.startsWith("ar")) return "العربية";
  if (lower.startsWith("en-gb")) return "English (UK)";
  if (lower.startsWith("en")) return "English (US)";
  return lang;
}
