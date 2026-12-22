"use client";

import { useState } from "react";
import { Check, Share2 } from "lucide-react";
import { profileCopy } from "@/lib/team-profiles";
import type { SupportedLocale } from "@/lib/i18n/locales";
import styles from "./team-profile.module.css";

export function ShareProfile({ url, title, locale }: { url: string; title: string; locale: SupportedLocale }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const c = profileCopy[locale];

  async function share() {
    setStatus("idle");
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return <div className={styles.share}>
    <button type="button" onClick={share} className={styles.shareButton}>
      <Share2 size={18} aria-hidden="true" /> {c.share}
    </button>
    <div role="status" aria-live="polite" className={styles.shareStatus}>
      {status === "copied" && <><Check size={16} aria-hidden="true" /> {c.copied}</>}
      {status === "manual" && <label>{c.copyFailed}
        <input readOnly value={url} dir="ltr" onFocus={(event) => event.currentTarget.select()} />
      </label>}
    </div>
  </div>;
}
