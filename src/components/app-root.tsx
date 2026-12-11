"use client";

import { useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import dynamic from "next/dynamic";
import { useRoute, navigate, sanitizeRedirectPath } from "@/lib/router";
import { useSession } from "@/store/session";
import { useI18n } from "@/lib/i18n";
import { LandingPage } from "@/components/site/landing";
import { NotFound } from "@/components/shared/not-found";
import { SplashScreen } from "@/components/shared/splash-screen";
import { Button } from "@/components/ui/button";

/**
 * Route-level code splitting.
 *
 * The landing page is statically imported: it is the default route, so its
 * markup is server-rendered and paints immediately. Everything behind an
 * interaction (auth screens) or a session (the workspace) is loaded on
 * demand via next/dynamic, so visitors never download dashboard, charts
 * (recharts), records or AI-assistant code they have not opened.
 */

function RouteFallback() {
  return (
    <div className="flex min-h-svh w-full items-center justify-center bg-background" role="status" aria-live="polite">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-forest-700 border-t-transparent" aria-hidden="true" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}

const AuthPages = dynamic(
  () => import("@/components/auth/auth-pages").then((m) => ({ default: m.AuthPages })),
  { ssr: false },
);

const AppShell = dynamic(
  () => import("@/components/app/app-shell").then((m) => ({ default: m.AppShell })),
  { ssr: false },
);

const DashboardPage = dynamic(
  () => import("@/components/app/dashboard-page").then((m) => ({ default: m.DashboardPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const RecordsPage = dynamic(
  () => import("@/components/app/records-page").then((m) => ({ default: m.RecordsPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const ProductionPage = dynamic(
  () => import("@/components/app/production-page").then((m) => ({ default: m.ProductionPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const ReportsPage = dynamic(
  () => import("@/components/app/reports-page").then((m) => ({ default: m.ReportsPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const AiAssistantPage = dynamic(
  () => import("@/components/app/ai-assistant-page").then((m) => ({ default: m.AiAssistantPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const AdminPage = dynamic(
  () => import("@/components/app/admin-page").then((m) => ({ default: m.AdminPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const SettingsPage = dynamic(
  () => import("@/components/app/settings-page").then((m) => ({ default: m.SettingsPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const SubscriptionPages = dynamic(
  () => import("@/components/app/subscription-pages").then((m) => ({
    default: m.SubscriptionManagementPage,
  })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const PricingPage = dynamic(
  () => import("@/components/app/subscription-pages").then((m) => ({ default: m.PricingPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);
const CheckoutPage = dynamic(
  () => import("@/components/app/subscription-pages").then((m) => ({ default: m.CheckoutPage })),
  { ssr: false, loading: () => <RouteFallback /> },
);

const AUTH_ROUTES = ["/login", "/register/type", "/register/company", "/register/employee", "/forgot-password"];

const PRIVATE_ROUTE_TITLES: Record<string, string> = {
  "/login": "Sign in",
  "/register/type": "Create an account",
  "/register/company": "Company registration",
  "/register/employee": "Employee registration",
  "/forgot-password": "Password recovery",
  "/dashboard": "Dashboard",
  "/admin/employees": "Employee administration",
  "/records": "Emissions records",
  "/production": "Production",
  "/reports": "Reports",
  "/ai-assistant": "AI assistant",
  "/settings": "Settings",
  "/subscription": "Subscription",
};

const APP_ROUTES: Record<string, () => React.ReactNode> = {
  "/dashboard": () => <DashboardPage />,
  "/admin/employees": () => <AdminPage />,
  "/records": () => <RecordsPage />,
  "/production": () => <ProductionPage />,
  "/reports": () => <ReportsPage />,
  "/ai-assistant": () => <AiAssistantPage />,
  "/settings": () => <SettingsPage />,
  "/subscription": () => <SubscriptionPages />,
};

export function AppRoot() {
  const route = useRoute();
  const { t } = useI18n();
  const status = useSession((s) => s.status);
  const user = useSession((s) => s.user);
  const redirectAfterLogin = useSession((s) => s.redirectAfterLogin);
  const load = useSession((s) => s.load);
  const setUser = useSession((s) => s.setUser);
  const setRedirectAfterLogin = useSession((s) => s.setRedirectAfterLogin);

  useEffect(() => {
    const isPublicRoute = route === "/" || route === "" || route === "/pricing";
    const title =
      route === "/pricing"
        ? "Plans and pricing | CARBONA"
        : route.startsWith("/checkout/")
          ? "Checkout unavailable | CARBONA"
          : isPublicRoute
            ? "Carbon Footprint Management for Egyptian Industry | CARBONA"
            : `${PRIVATE_ROUTE_TITLES[route] ?? "Page not found"} | CARBONA`;
    const robotsContent = isPublicRoute ? "index, follow" : "noindex, nofollow";
    const syncMetadata = () => {
      if (document.title !== title) document.title = title;

      for (const selector of ['meta[name="robots"]', 'meta[name="googlebot"]']) {
        document.querySelectorAll<HTMLMetaElement>(selector).forEach((meta) => {
          if (meta.content !== robotsContent) meta.content = robotsContent;
        });
      }
    };

    syncMetadata();
    const observer = new MutationObserver(syncMetadata);
    observer.observe(document.head, {
      attributes: true,
      attributeFilter: ["content"],
      characterData: true,
      childList: true,
      subtree: true,
    });

    return () => observer.disconnect();
  }, [route]);

  useEffect(() => {
    const handleSessionExpired = () => setUser(null);
    window.addEventListener("carbona:session-expired", handleSessionExpired);
    return () => window.removeEventListener("carbona:session-expired", handleSessionExpired);
  }, [setUser]);

  useEffect(() => {
    if (status === "loading") void load();
  }, [status, load]);

  // Signed-in users never see auth screens; signed-out users never see the app.
  const isAuthRoute = AUTH_ROUTES.includes(route);
  const isCheckoutRoute = route.startsWith("/checkout/");
  const isAppRoute = route in APP_ROUTES || isCheckoutRoute;
  const canAccessAdmin = user?.role === "COMPANY_ADMIN" || user?.role === "MANAGER";
  const isForbiddenAdminRoute =
    status === "authenticated" && route === "/admin/employees" && !canAccessAdmin;

  // Hand the boot splash over to React as soon as the app root is live.
  useEffect(() => {
    (window as unknown as { __carbonaDismissBoot?: () => void }).__carbonaDismissBoot?.();
  }, []);

  useEffect(() => {
    if (status === "authenticated" && isAuthRoute) {
      const target = sanitizeRedirectPath(redirectAfterLogin);
      setRedirectAfterLogin(null);
      navigate(target, true);
    }
  }, [status, isAuthRoute, route, redirectAfterLogin, setRedirectAfterLogin]);

  useEffect(() => {
    if (isForbiddenAdminRoute) navigate("/dashboard", true);
  }, [isForbiddenAdminRoute]);

  useEffect(() => {
    if (status === "unauthenticated" && isAppRoute) {
      setRedirectAfterLogin(sanitizeRedirectPath(route));
      navigate("/login", true);
    }
  }, [status, isAppRoute, route, setRedirectAfterLogin]);

  const showSplash =
    status === "loading" ||
    (isAuthRoute && status === "authenticated") ||
    isForbiddenAdminRoute ||
    ((isAppRoute || route === "/subscription") && status === "unauthenticated");

  return (
    <>
      {/* Branded splash while the session resolves or a redirect is pending.
          AnimatePresence keeps it mounted through its fade-out exit, so the
          underlying screen reveals smoothly rather than snapping. */}
      <AnimatePresence>{showSplash && <SplashScreen key="carbona-splash" />}</AnimatePresence>

      {!showSplash && (
        // Public landing
        route === "/" || route === "" ? (
          <LandingPage />
        ) : route === "/pricing" ? (
          <PricingPage />
        ) : isCheckoutRoute ? (
          status === "authenticated" ? (
            <CheckoutPage route={route} />
          ) : (
            <SplashScreen />
          )
        ) : // Auth screens
        isAuthRoute ? (
          <AuthPages route={route} />
        ) : // Protected app routes
        isAppRoute ? (
          status === "error" ? (
            <div className="flex min-h-svh items-center justify-center bg-background px-4">
              <div role="alert" className="max-w-md text-center">
                <p className="text-sm text-muted-foreground">{t("common.serviceUnavailable")}</p>
                <Button className="mt-4" onClick={() => void load()}>
                  {t("common.retry")}
                </Button>
              </div>
            </div>
          ) : (
            <AppShell>{APP_ROUTES[route]()}</AppShell>
          )
        ) : (
          <NotFound />
        )
      )}
    </>
  );
}
