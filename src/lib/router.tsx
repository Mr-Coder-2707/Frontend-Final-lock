"use client";

import React, { useCallback, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { create } from "zustand";
import {
  DEFAULT_LOCALE,
  extractLocaleFromPathname,
  localizedPath,
  stripLocalePrefix,
  type SupportedLocale,
} from "@/lib/i18n/locales";

type RouterState = {
  path: string;
  locale: SupportedLocale;
  setPath: (path: string) => void;
  setLocale: (locale: SupportedLocale) => void;
};

let nextRouterRef: AppRouterInstance | null = null;

function initialPath(): string {
  if (typeof window === "undefined") return "/";
  return stripLocalePrefix(window.location.pathname);
}

function initialLocale(): SupportedLocale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  return extractLocaleFromPathname(window.location.pathname) ?? DEFAULT_LOCALE;
}

export const useRouterStore = create<RouterState>((set) => ({
  path: initialPath(),
  locale: initialLocale(),
  setPath: (path) => set({ path }),
  setLocale: (locale) => set({ locale }),
}));

export function sanitizeRedirectPath(
  target: string | null | undefined,
  fallback = "/dashboard",
): string {
  if (!target || typeof target !== "string") return fallback;
  const trimmed = target.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("://") || trimmed.includes("\\") || /[\u0000-\u001f]/.test(trimmed)) {
    return fallback;
  }
  return stripLocalePrefix(trimmed);
}

export function navigate(path: string, replace = false) {
  const { locale } = useRouterStore.getState();
  const targetLocale = extractLocaleFromPathname(path) ?? locale;
  const target = localizedPath(targetLocale, path);
  const logicalPath = stripLocalePrefix(target);

  useRouterStore.getState().setLocale(targetLocale);
  useRouterStore.getState().setPath(logicalPath);

  if (nextRouterRef) {
    if (replace) {
      nextRouterRef.replace(target);
    } else {
      nextRouterRef.push(target);
    }
    return;
  }

  if (typeof window !== "undefined") {
    if (replace) {
      window.history.replaceState(null, "", target);
    } else {
      window.history.pushState(null, "", target);
    }
  }
}

export function switchLocaleRoute(newLocale: SupportedLocale) {
  const currentPathname =
    typeof window !== "undefined" ? window.location.pathname : useRouterStore.getState().path;
  const logicalPath = stripLocalePrefix(currentPathname);
  const search = typeof window !== "undefined" ? window.location.search : "";
  const target = `${localizedPath(newLocale, logicalPath)}${search}`;

  useRouterStore.getState().setLocale(newLocale);
  useRouterStore.getState().setPath(logicalPath);

  if (nextRouterRef) {
    nextRouterRef.push(target);
    return;
  }

  if (typeof window !== "undefined") {
    window.history.pushState(null, "", target);
  }
}

/** Keeps the store and Next.js App Router synchronized across route and locale changes. */
export function RouterSync({ initialLocale: serverLocale }: { initialLocale?: SupportedLocale }) {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    nextRouterRef = router;
    return () => {
      if (nextRouterRef === router) nextRouterRef = null;
    };
  }, [router]);

  useEffect(() => {
    if (!pathname) return;
    const urlLocale = extractLocaleFromPathname(pathname) ?? serverLocale ?? DEFAULT_LOCALE;
    const logicalPath = stripLocalePrefix(pathname);
    const store = useRouterStore.getState();
    if (store.locale !== urlLocale) store.setLocale(urlLocale);
    if (store.path !== logicalPath) store.setPath(logicalPath);

    // Upgrade legacy hash deep links (e.g. /en#/dashboard -> /en/dashboard).
    if (typeof window !== "undefined" && window.location.hash.startsWith("#/")) {
      const hashTarget = sanitizeRedirectPath(window.location.hash.slice(1), "/");
      router.replace(localizedPath(urlLocale, hashTarget));
    }
  }, [pathname, serverLocale, router]);

  return null;
}

export function useRoute(): string {
  const pathname = usePathname();
  const storePath = useRouterStore((s) => s.path);
  return pathname ? stripLocalePrefix(pathname) : storePath;
}

/** Scroll to top on route change. */
export function useScrollTopOnNavigate(path: string) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [path]);
}

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export function Link({ href, children, onClick, ...rest }: LinkProps) {
  const locale = useRouterStore((s) => s.locale);
  const localizedHref = localizedPath(extractLocaleFromPathname(href) ?? locale, href);

  const handle = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      navigate(href);
      onClick?.(e);
    },
    [href, onClick],
  );
  return (
    <a href={localizedHref} onClick={handle} {...rest}>
      {children}
    </a>
  );
}

/** Anchor for in-page sections of the landing page (smooth scroll). */
export function SectionLink({
  id,
  children,
  className,
  onClick,
  ariaLabel,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  ariaLabel?: string;
}) {
  return (
    <a
      href={`#${id}`}
      aria-label={ariaLabel}
      className={className}
      onClick={(e) => {
        const el = document.getElementById(id);
        if (el) {
          e.preventDefault();
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        onClick?.();
      }}
    >
      {children}
    </a>
  );
}
