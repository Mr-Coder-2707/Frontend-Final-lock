"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { en } from "./en";
import { ar } from "./ar";
import { switchLocaleRoute } from "@/lib/router";

export type Lang = "en" | "ar";
export type DateFormat = "MMM DD, YYYY" | "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";

type I18nState = {
  lang: Lang;
  dateFormat: DateFormat;
  setLang: (lang: Lang) => void;
  setDateFormat: (fmt: DateFormat) => void;
};

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      lang: "en",
      dateFormat: "MMM DD, YYYY",
      setLang: (lang) => set({ lang }),
      setDateFormat: (dateFormat) => set({ dateFormat }),
    }),
    {
      name: "carbona-i18n",
      // Deferred rehydration (see I18nProvider): the first client render must
      // match the server-rendered output, otherwise Arabic users hit a
      // hydration mismatch and React regenerates the whole tree.
      skipHydration: true,
    },
  ),
);

type Dictionary = typeof en;

function resolve(dict: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    const idx = Number(key);
    if (Array.isArray(acc) && !Number.isNaN(idx)) return acc[idx];
    if (typeof acc === "object") return (acc as Record<string, unknown>)[key];
    return undefined;
  }, dict);
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`,
  );
}

export type I18nApi = {
  lang: Lang;
  dir: "ltr" | "rtl";
  t: (key: string, params?: Record<string, string | number>) => string;
  formatNumber: (n: number, opts?: Intl.NumberFormatOptions) => string;
  formatCompact: (n: number) => string;
  formatDate: (d: Date | string, fmt?: DateFormat) => string;
  formatMonth: (month: string, short?: boolean) => string;
  formatPeriod: (start: string, end: string) => string;
  setLang: (lang: Lang) => void;
};

const I18nContext = createContext<I18nApi | null>(null);

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const EN_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function I18nProvider({
  children,
  initialLocale,
}: {
  children: React.ReactNode;
  initialLocale?: Lang;
}) {
  const storeLang = useI18nStore((s) => s.lang);
  const dateFormat = useI18nStore((s) => s.dateFormat);
  const setStoreLang = useI18nStore((s) => s.setLang);

  // When a route provides `initialLocale` (/en or /ar), it is the source of truth
  // so server rendering and the initial client hydration pass match identically.
  const lang: Lang = initialLocale ?? storeLang;
  const dir: "ltr" | "rtl" = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    // Rehydrate persisted preferences (such as dateFormat) after mount, then
    // ensure the store's language matches the URL's locale when present.
    void Promise.resolve(useI18nStore.persist.rehydrate()).then(() => {
      if (initialLocale && useI18nStore.getState().lang !== initialLocale) {
        setStoreLang(initialLocale);
      }
    });
  }, [initialLocale, setStoreLang]);

  useEffect(() => {
    if (initialLocale && storeLang !== initialLocale) {
      setStoreLang(initialLocale);
    }
  }, [initialLocale, storeLang, setStoreLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    // Keep the pre-paint splash localization class in sync with the live language.
    document.documentElement.classList.toggle("preload-ar", lang === "ar");
  }, [lang, dir]);

  const setLang = useCallback(
    (nextLang: Lang) => {
      setStoreLang(nextLang);
      switchLocaleRoute(nextLang);
    },
    [setStoreLang],
  );

  const api = useMemo<I18nApi>(() => {
    const dict: Dictionary = lang === "ar" ? (ar as Dictionary) : en;
    const locale = lang === "ar" ? "ar-EG" : "en-US";

    const t = (key: string, params?: Record<string, string | number>) => {
      const value = resolve(dict, key) ?? resolve(en, key);
      if (typeof value === "string") return interpolate(value, params);
      return key;
    };

    const formatNumber = (n: number, opts?: Intl.NumberFormatOptions) =>
      new Intl.NumberFormat(locale, opts).format(n);

    const formatCompact = (n: number) => {
      if (Math.abs(n) >= 1_000_000) return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n / 1_000_000)}M`;
      if (Math.abs(n) >= 1000) return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n / 1000)}K`;
      return new Intl.NumberFormat(locale).format(n);
    };

    const asDate = (d: Date | string): Date => (typeof d === "string" ? new Date(d) : d);

    const formatDate = (d: Date | string, fmt: DateFormat = dateFormat) => {
      const date = asDate(d);
      if (Number.isNaN(date.getTime())) return String(d);
      const mm = date.getMonth() + 1;
      const dd = date.getDate();
      const yyyy = date.getFullYear();
      const monthShort = lang === "ar" ? AR_MONTHS[date.getMonth()] : EN_MONTHS_SHORT[date.getMonth()];
      const two = (x: number) => String(x).padStart(2, "0");
      switch (fmt) {
        case "DD/MM/YYYY":
          return `${two(dd)}/${two(mm)}/${yyyy}`;
        case "MM/DD/YYYY":
          return `${two(mm)}/${two(dd)}/${yyyy}`;
        case "YYYY-MM-DD":
          return `${yyyy}-${two(mm)}-${two(dd)}`;
        default:
          return lang === "ar"
            ? `${AR_MONTHS[date.getMonth()]} ${dd}، ${yyyy}`
            : `${monthShort} ${dd}, ${yyyy}`;
      }
    };

    const formatMonth = (month: string, short = false) => {
      const [y, m] = month.split("-").map(Number);
      if (lang === "ar") {
        return short ? `${AR_MONTHS[m - 1]} ${String(y).slice(2)}` : `${AR_MONTHS[m - 1]} ${y}`;
      }
      return short ? `${EN_MONTHS_SHORT[m - 1]} ${String(y).slice(2)}` : `${EN_MONTHS_SHORT[m - 1]} ${y}`;
    };

    const formatPeriod = (start: string, end: string) => `${formatMonth(start)} – ${formatMonth(end)}`;

    return {
      lang,
      dir,
      t,

      formatNumber,
      formatCompact,
      formatDate,
      formatMonth,
      formatPeriod,
      setLang,
    };
  }, [lang, dir, dateFormat, setLang]);

  return <I18nContext.Provider value={api}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nApi {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

/** Convenience hook to read the language and switch it. */
export function useLang(): [Lang, (l: Lang) => void] {
  const { lang, setLang } = useI18n();
  return [lang, setLang];
}
