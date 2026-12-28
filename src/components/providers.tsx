"use client";

import { useEffect } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import { useState } from "react";
import { I18nProvider } from "@/lib/i18n";
import type { SupportedLocale } from "@/lib/i18n/locales";
import { RouterSync } from "@/lib/router";
import { rehydrateSkinStore, useSkinStore } from "@/store/skin";
import { useSession } from "@/store/session";
import { BootScript } from "@/components/shared/boot-script";
import { initInkWipe } from "@/lib/theme-wipe";

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem("theme")||"light";var d=document.documentElement;d.classList.remove("light","dark");d.classList.add(t);d.style.colorScheme=t==="dark"?"dark":"light";}catch(e){}})();`;

/**
 * Applies the active theme skin to <html> and hydrates the persisted
 * choice after mount. The pre-paint boot script has already set
 * `data-skin` from localStorage, so rehydration only takes over the
 * React side — no flash of the default skin ever occurs.
 */
function SkinApplier() {
  const skin = useSkinStore((s) => s.skin);

  useEffect(() => {
    void rehydrateSkinStore();
    initInkWipe();
  }, []);

  useEffect(() => {
    document.documentElement.dataset.skin = skin;
  }, [skin]);

  return null;
}

function SessionCacheReset() {
  const userId = useSession((s) => s.user?.id ?? null);
  const queryClient = useQueryClient();

  useEffect(() => {
    queryClient.clear();
  }, [queryClient, userId]);

  return null;
}

export function Providers({
  children,
  initialLocale,
}: {
  children: React.ReactNode;
  initialLocale?: SupportedLocale;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <SessionCacheReset />
      <BootScript id="carbona-theme-init" code={THEME_INIT_SCRIPT} />
      <ThemeProvider
        attribute="class"
        defaultTheme="light"
        enableSystem={false}
        disableTransitionOnChange
        scriptProps={{ type: "application/json" }}
      >
        <SkinApplier />
        <RouterSync initialLocale={initialLocale} />
        <I18nProvider initialLocale={initialLocale}>{children}</I18nProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
