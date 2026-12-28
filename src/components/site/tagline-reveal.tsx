"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";

export function TaglineReveal() {
  const { t } = useI18n();
  const words = t("landing.tagline").split(/\s+/);

  return (
    <section
      aria-label={t("landing.taglineLabel")}
      className="bg-forest-950 py-16 text-[#f9f5ec] sm:py-20"
    >
      <div className="shell">
        <h2
          aria-label={t("landing.tagline")}
          className="display mx-auto max-w-3xl text-center text-3xl font-semibold leading-tight tracking-tight sm:text-4xl"
        >
          {words.map((word, index) => (
            <TaglineWord key={`${word}-${index}`} word={word} index={index} />
          ))}
        </h2>
      </div>
    </section>
  );
}

function TaglineWord({ word, index }: { word: string; index: number }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || !("IntersectionObserver" in window)) {
      const frame = window.requestAnimationFrame(() => setActive(true));
      return () => window.cancelAnimationFrame(frame);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActive(true);
          observer.disconnect();
        }
      },
      { threshold: 0.75, rootMargin: "-20% 0px -20% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      style={{ transitionDelay: `${Math.min(index * 60, 360)}ms` }}
      className={`inline-block pe-1 transition-opacity duration-700 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] motion-reduce:opacity-100 motion-reduce:transition-none ${active ? "opacity-100" : "opacity-30"}`}
    >
      {word}
    </span>
  );
}
