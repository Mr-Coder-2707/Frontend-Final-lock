"use client";

import React, { useCallback, useEffect, useState } from "react";
import { create } from "zustand";

/**
 * Minimal hash-based SPA router.
 * All views live under the single `/` route required by the sandbox preview;
 * hash routing keeps deep links (#/dashboard), back/forward navigation and
 * guards working without extra server routes.
 */

type RouterState = {
  path: string;
  setPath: (path: string) => void;
};

function currentPath(): string {
  const hash = window.location.hash;
  return hash.startsWith("#/") ? hash.slice(1) : "/";
}

export const useRouterStore = create<RouterState>((set) => ({
  path: typeof window === "undefined" ? "/" : currentPath(),
  setPath: (path) => set({ path }),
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
  return trimmed;
}

export function navigate(path: string, replace = false) {
  const target = `#${path.startsWith("/") ? path : `/${path}`}`;
  if (replace) {
    window.history.replaceState(null, "", target);
    useRouterStore.getState().setPath(path.startsWith("/") ? path : `/${path}`);
  } else {
    window.location.hash = target;
  }
}

export function useRoute(): string {
  const path = useRouterStore((s) => s.path);
  useEffect(() => {
    const onChange = () => {
      useRouterStore.getState().setPath(currentPath());
    };
    window.addEventListener("hashchange", onChange);
    if (useRouterStore.getState().path !== currentPath()) onChange();
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return path;
}

/** Scroll to top on route change. */
export function useScrollTopOnNavigate(path: string) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [path]);
}

type LinkProps = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export function Link({ href, children, onClick, ...rest }: LinkProps) {
  const handle = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      navigate(href);
      onClick?.(e);
    },
    [href, onClick],
  );
  return (
    <a href={`#${href}`} onClick={handle} {...rest}>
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
