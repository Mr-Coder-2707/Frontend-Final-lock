"use client";

import * as React from "react";
import Image from "next/image";
import {
  Bell,
  ChevronDown,
  Clock,
  CreditCard,
  Database,
  Factory,
  FileBarChart2,
  Languages,
  LayoutDashboard,
  Cpu,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  SquarePen,
  Sun,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";

import { cn } from "@/lib/utils";
import { setThemeWithInkWipe } from "@/lib/theme-wipe";
import { Link, navigate, useRoute, useRouterStore } from "@/lib/router";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/store/session";
import { recordsApi } from "@/lib/api/records";
import { reportsApi } from "@/lib/api/reports";
import { notificationsApi } from "@/lib/api/notifications";
import type { Role } from "@/lib/api/types";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { IconCircle } from "@/components/shared/primitives";
import { Logo, LogoMark } from "@/components/shared/logo";
import { UserAvatar } from "@/components/shared/user-avatar";

// ---------------------------------------------------------------------------

const SIDEBAR_KEY = "carbona-sidebar";

type NavItem = { key: string; path: string; icon: LucideIcon; adminOnly?: boolean };

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", path: "/dashboard", icon: LayoutDashboard },
  { key: "admin", path: "/admin/employees", icon: ShieldCheck, adminOnly: true },
  { key: "records", path: "/records", icon: Database },
  { key: "production", path: "/production", icon: Factory },
  { key: "reports", path: "/reports", icon: FileBarChart2 },
  { key: "ai", path: "/ai-assistant", icon: Sparkles },
  { key: "hardware", path: "/hardware-connect", icon: Cpu },
  { key: "subscription", path: "/subscription", icon: CreditCard },
  { key: "settings", path: "/settings", icon: Settings },
];

const canSeeAdmin = (role?: Role) => role === "COMPANY_ADMIN" || role === "MANAGER";

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "1";
  } catch {
    // Storage unavailable (private mode etc.) — default to expanded.
    return false;
  }
}

function writeCollapsed(collapsed: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
  } catch {
    // Ignore persistence failures.
  }
}

// ------------------------------------------------------------------- nav list

function NavList({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { t, dir } = useI18n();
  const route = useRoute();
  const user = useSession((s) => s.user);
  const isCollapsed = collapsed ?? false;

  return (
    <>
      {NAV_ITEMS.filter((item) => !item.adminOnly || canSeeAdmin(user?.role)).map((item) => {
        const active = route === item.path;
        const Icon = item.icon;
        const label = t(`app.nav.${item.key}`);
        const link = (
          <Link
            key={item.key}
            href={item.path}
            aria-current={active ? "page" : undefined}
            aria-label={isCollapsed ? label : undefined}
            onClick={onNavigate}
            className={cn(
              "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
              isCollapsed && "justify-center px-0",
              active
                ? "bg-[#78a98a]/20 font-medium text-white shadow-sm"
                : "text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground",
            )}
          >
            <Icon className="size-[18px] shrink-0" aria-hidden="true" />
            {!isCollapsed && <span className="min-w-0 truncate">{label}</span>}
          </Link>
        );

        if (!isCollapsed) return link;

        return (
          <Tooltip key={item.key}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent
              side={dir === "rtl" ? "left" : "right"}
              sideOffset={12}
              className="rounded-lg px-3 py-1.5 text-[13px] font-medium shadow-lg shadow-black/20"
            >
              {label}
            </TooltipContent>
          </Tooltip>
        );
      })}
    </>
  );
}

// -------------------------------------------------------------- global search

function SearchGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="py-1">
      <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <div>{children}</div>
    </div>
  );
}

function SearchRow({
  icon,
  label,
  hint,
  onClick,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent",
        className,
      )}
    >
      <span className="shrink-0 text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1 truncate text-start">{label}</span>
      {hint && <span className="shrink-0 text-xs text-muted-foreground">{hint}</span>}
    </button>
  );
}

function SearchMenu() {
  const { t, formatMonth } = useI18n();
  const user = useSession((s) => s.user);
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const reportsQuery = useQuery({
    queryKey: ["reports"],
    queryFn: () => reportsApi.list(),
    enabled: open,
  });
  const recordsQuery = useQuery({
    queryKey: ["records"],
    queryFn: () => recordsApi.list(),
    enabled: open,
  });

  const q = query.trim().toLowerCase();

  const pageResults = React.useMemo(() => {
    return NAV_ITEMS.filter((item) => !item.adminOnly || canSeeAdmin(user?.role)).filter((item) =>
      t(`app.nav.${item.key}`).toLowerCase().includes(q),
    );
  }, [q, user?.role, t]);

  const reportResults = React.useMemo(() => {
    return (reportsQuery.data ?? [])
      .filter((r) => r.title.toLowerCase().includes(q))
      .slice(0, 4);
  }, [reportsQuery.data, q]);

  const recordResults = React.useMemo(() => {
    return (recordsQuery.data ?? [])
      .filter(
        (r) => r.month.toLowerCase().includes(q) || formatMonth(r.month).toLowerCase().includes(q),
      )
      .slice(0, 4);
  }, [recordsQuery.data, q, formatMonth]);

  const hasResults =
    pageResults.length > 0 || reportResults.length > 0 || recordResults.length > 0;

  const firstResultPath =
    pageResults[0]?.path ??
    (reportResults.length > 0 ? "/reports" : recordResults.length > 0 ? "/records" : null);

  const go = (path: string) => {
    setOpen(false);
    setQuery("");
    navigate(path);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className="flex h-10 w-full items-center gap-2.5 rounded-full border border-input bg-card px-4 text-sm text-muted-foreground transition-colors hover:bg-accent/50"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-start">
            {t("app.topbar.searchPlaceholder")}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(26rem,calc(100vw-2rem))] overflow-hidden rounded-xl p-0"
      >
        <div className="relative border-b border-border">
          <Search
            className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("app.topbar.searchPlaceholder")}
            aria-label={t("app.topbar.searchPlaceholder")}
            autoFocus
            className="h-12 border-0 bg-transparent pe-4 ps-11 shadow-none focus-visible:ring-0"
            onKeyDown={(e) => {
              if (e.key === "Enter" && firstResultPath) {
                e.preventDefault();
                go(firstResultPath);
              }
            }}
          />
        </div>
        <div className="max-h-80 overflow-y-auto p-2 scroll-slim">
          {hasResults ? (
            <>
              {pageResults.length > 0 && (
                <SearchGroup title={t("app.topbar.searchPages")}>
                  {pageResults.map((item) => {
                    const Icon = item.icon;
                    return (
                      <SearchRow
                        key={item.key}
                        icon={<Icon className="size-4" />}
                        label={t(`app.nav.${item.key}`)}
                        onClick={() => go(item.path)}
                      />
                    );
                  })}
                </SearchGroup>
              )}
              {reportResults.length > 0 && (
                <SearchGroup title={t("app.topbar.searchReports")}>
                  {reportResults.map((r) => (
                    <SearchRow
                      key={r.id}
                      icon={<FileBarChart2 className="size-4" />}
                      label={r.title}
                      hint={r.createdByName}
                      onClick={() => go("/reports")}
                    />
                  ))}
                </SearchGroup>
              )}
              {recordResults.length > 0 && (
                <SearchGroup title={t("app.topbar.searchRecords")}>
                  {recordResults.map((r) => (
                    <SearchRow
                      key={r.month}
                      icon={<Database className="size-4" />}
                      label={formatMonth(r.month)}
                      hint={r.month}
                      onClick={() => go("/records")}
                    />
                  ))}
                </SearchGroup>
              )}
            </>
          ) : (
            <p className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t("app.topbar.searchEmpty")}
            </p>
          )}
        </div>
        <div className="border-t border-border p-2">
          <SearchRow
            icon={<Sparkles className="size-4" />}
            label={t("app.topbar.askAi")}
            onClick={() => go("/ai-assistant")}
            className="font-medium text-forest-700 dark:text-emerald-400"
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

// -------------------------------------------------------------- notifications

function NotificationsMenu() {
  const { t, formatDate } = useI18n();
  const queryClient = useQueryClient();
  const notificationsQuery = useQuery({
    queryKey: ["notifications"],
    queryFn: () => notificationsApi.list(),
  });
  const unread = notificationsQuery.data?.unread ?? 0;

  const markAllRead = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const openNotification = (title: string) => {
    navigate(title.toLowerCase().includes("employee") ? "/admin/employees" : "/records");
  };

  const items = notificationsQuery.data?.notifications ?? [];

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={t("app.topbar.notifications")}
        >
          <Bell className="size-[18px]" />
          {unread > 0 && (
            <span className="absolute -end-1 -top-1 grid size-5 place-items-center rounded-full bg-destructive text-[10px] font-semibold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 rounded-xl p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <p className="text-sm font-semibold text-foreground">{t("app.topbar.notifications")}</p>
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            disabled={unread === 0 || markAllRead.isPending}
            className="text-xs font-medium text-forest-700 hover:underline disabled:pointer-events-none disabled:opacity-50 dark:text-emerald-400"
          >
            {t("app.topbar.markAllRead")}
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto scroll-slim">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {t("app.topbar.emptyNotifications")}
            </p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => openNotification(n.title)}
                className={cn(
                  "flex w-full flex-col items-start gap-0.5 border-b border-border/60 px-4 py-3 text-start transition-colors last:border-0 hover:bg-accent/50",
                  !n.read && "bg-accent/50",
                )}
              >
                <span className="flex w-full items-center gap-2">
                  {!n.read && (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-forest-500"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {n.title}
                  </span>
                </span>
                <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>
                <span className="text-[11px] text-muted-foreground/80">
                  {formatDate(n.createdAt)}
                </span>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// -------------------------------------------------------------- mobile drawer

function MobileNavSheet({
  open,
  onOpenChange,
  onLogout,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLogout: () => void;
}) {
  const { t, dir } = useI18n();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="lg:hidden"
          aria-label={t("app.topbar.menu")}
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side={dir === "rtl" ? "right" : "left"}
        className="brand-rail w-[280px] gap-0 border-white/10 p-0 [&>button]:end-4! [&>button]:start-auto!"
      >
        <SheetTitle className="sr-only">{t("app.nav.dashboard")}</SheetTitle>
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <Image
            src="/nile-scene.png"
            alt=""
            fill
            sizes="280px"
            className="object-cover object-bottom opacity-60"
          />
          <div className="absolute inset-0 bg-[linear-gradient(to_top,#052315_0%,rgba(5,35,21,0.3)_20%,rgba(5,35,21,0.1)_42%,#052315_100%)]" />
        </div>
        <div className="relative z-10 flex h-full flex-col">
          <div className="flex h-16 shrink-0 items-center px-4">
            <Link href="/dashboard" aria-label="CARBONA" onClick={() => onOpenChange(false)}>
              <Logo tone="light" size="sm" />
            </Link>
          </div>
          <nav
            aria-label="Main"
            className="flex-1 space-y-1 overflow-y-auto px-3 py-4 scroll-slim"
          >
            <NavList onNavigate={() => onOpenChange(false)} />
          </nav>
          <div className="border-t border-white/10 p-3">
            <Button
              variant="ghost"
              className="w-full justify-start text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground"
              onClick={() => {
                onOpenChange(false);
                onLogout();
              }}
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
              {t("app.topbar.logout")}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// -------------------------------------------------------------- pending gate

function PendingScreen() {
  const { t } = useI18n();
  const logout = useSession((s) => s.logout);

  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-4">
      <div className="flex max-w-md flex-col items-center gap-3 text-center">
        <Logo tone="dark" size="md" />
        <IconCircle className="mt-6 size-14" tone="sage">
          <Clock className="size-7" aria-hidden="true" />
        </IconCircle>
        <h1 className="display mt-2 text-2xl font-semibold tracking-tight text-foreground">
          {t("app.pending.title")}
        </h1>
        <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
          {t("app.pending.desc")}
        </p>
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => {
            void logout().then(() => navigate("/login"));
          }}
        >
          <LogOut className="size-4" aria-hidden="true" />
          {t("app.topbar.logout")}
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ app shell

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, lang, setLang, dir } = useI18n();
  const route = useRoute();
  const isAiAssistant = route === "/ai-assistant";
  const user = useSession((s) => s.user);
  const previewMode = useSession((s) => s.previewMode);
  const logout = useSession((s) => s.logout);
  const { resolvedTheme, setTheme } = useTheme();

  const [collapsed, setCollapsed] = React.useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [aiSidebarVisible, setAiSidebarVisible] = React.useState(true);

  React.useEffect(() => {
    const handleSidebarVisibility = (event: Event) => {
      setAiSidebarVisible((event as CustomEvent<{ visible: boolean }>).detail.visible);
    };
    window.addEventListener("ai-sidebar-visibility", handleSidebarVisibility);
    const unsubscribe = useRouterStore.subscribe((state, previousState) => {
      if (state.path !== previousState.path && state.path !== "/ai-assistant") {
        setAiSidebarVisible(true);
      }
    });
    return () => {
      window.removeEventListener("ai-sidebar-visibility", handleSidebarVisibility);
      unsubscribe();
    };
  }, []);

  const toggleCollapsed = React.useCallback(() => {
    setCollapsed((prev) => {
      writeCollapsed(!prev);
      return !prev;
    });
  }, []);

  const handleLogout = React.useCallback(async () => {
    await logout();
    navigate("/login");
  }, [logout]);

  const isDark = resolvedTheme === "dark";

  if (user?.status === "PENDING") return <PendingScreen />;

  return (
    <div className={cn("relative bg-background", isAiAssistant ? "h-svh overflow-hidden" : "min-h-svh")}>
      {/* ------------------------------------------------ desktop sidebar */}
      {!isAiAssistant && <aside
        className={cn(
          "brand-rail fixed inset-y-0 start-0 z-40 hidden flex-col overflow-hidden transition-[width] duration-200 lg:flex",
          collapsed ? "w-[76px]" : "w-[260px]",
        )}
      >
        {/* Nile dusk photo layer */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <Image
            src="/nile-scene.png"
            alt=""
            fill
            sizes="260px"
            className="object-cover object-bottom opacity-60"
          />
          <div className="absolute inset-0 bg-[linear-gradient(to_top,#052315_0%,rgba(5,35,21,0.3)_20%,rgba(5,35,21,0.1)_42%,#052315_100%)]" />
        </div>

        <div className="relative z-10 flex h-full flex-col">
          <div
            className={cn(
              "flex h-16 shrink-0 items-center border-b border-white/10",
              collapsed ? "justify-center px-2" : "gap-2 px-4",
            )}
          >
            <Link href="/dashboard" aria-label="CARBONA" className="min-w-0">
              {collapsed ? <LogoMark className="h-8" /> : <Logo tone="light" size="sm" />}
            </Link>
            {!collapsed && (
              <Button
                variant="ghost"
                size="icon"
                className="ms-auto text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground"
                onClick={toggleCollapsed}
                aria-label={t("app.nav.collapse")}
              >
                <PanelLeftClose className="size-[18px]" />
              </Button>
            )}
          </div>

          {collapsed && (
            <div className="flex justify-center pt-3">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-primary-foreground/70 hover:bg-white/10 hover:text-primary-foreground"
                    onClick={toggleCollapsed}
                    aria-label={t("app.nav.expand")}
                  >
                    <PanelLeftOpen className="size-[18px]" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent
                  side={dir === "rtl" ? "left" : "right"}
                  sideOffset={12}
                  className="rounded-lg px-3 py-1.5 text-[13px] font-medium shadow-lg shadow-black/20"
                >
                  {t("app.nav.expand")}
                </TooltipContent>
              </Tooltip>
            </div>
          )}

          <nav
            aria-label="Main"
            className={cn(
              "flex-1 space-y-1 overflow-y-auto py-4 scroll-slim",
              collapsed ? "px-2" : "px-3",
            )}
          >
            <NavList collapsed={collapsed} />
          </nav>
        </div>
      </aside>}

      {/* -------------------------------------------------- content column */}
      <div
        className={cn(
          "flex min-h-0 min-w-0 flex-col transition-[padding] duration-200",
          isAiAssistant && "h-full",
          !isAiAssistant && "min-h-svh",
          !isAiAssistant && (collapsed ? "lg:ps-[76px]" : "lg:ps-[260px]"),
        )}
      >
        <header
          className={cn(
            "z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-background/90 px-4 backdrop-blur lg:px-8",
              isAiAssistant
                ? aiSidebarVisible
                  ? "absolute start-0 end-0 top-0 md:start-[clamp(260px,20vw,300px)]"
                  : "absolute start-0 end-0 top-0"
                : "sticky top-0",
          )}
        >
          <MobileNavSheet
            open={mobileOpen}
            onOpenChange={setMobileOpen}
            onLogout={() => void handleLogout()}
          />

          {!isAiAssistant ? (
            <div className="flex min-w-0 max-w-md flex-1">
              <SearchMenu />
            </div>
          ) : !aiSidebarVisible ? (
            <div className="hidden items-center gap-1 md:flex">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label={t("ai.history.showSidebar")}
                    onClick={() => window.dispatchEvent(new CustomEvent("ai-sidebar-request-show"))}
                  >
                    <PanelLeftOpen className="size-[18px]" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("ai.history.showSidebar")}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                    aria-label={t("ai.history.newChat")}
                    onClick={() => window.dispatchEvent(new CustomEvent("ai-new-chat-request"))}
                  >
                    <SquarePen className="size-[17px]" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("ai.history.newChat")}</TooltipContent>
              </Tooltip>
              <span className="mx-1.5 h-5 w-px bg-border" aria-hidden="true" />
              <Link
                href="/dashboard"
                aria-label="CARBONA"
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 transition-colors hover:bg-accent/60"
              >
                <LogoMark className="h-6" />
                <span className="text-sm font-semibold tracking-tight text-foreground">CARBONA</span>
              </Link>
            </div>
          ) : null}

          <div className="ms-auto flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              className="h-9 gap-1.5 px-2.5"
              onClick={() => setLang(lang === "en" ? "ar" : "en")}
              aria-label={t("app.topbar.switchLanguage")}
            >
              <Languages className="size-[18px]" aria-hidden="true" />
              <span className="text-xs font-semibold">{lang === "en" ? "AR" : "EN"}</span>
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => setThemeWithInkWipe(isDark ? "light" : "dark", setTheme, e)}
              aria-label={t(isDark ? "app.topbar.switchToLight" : "app.topbar.switchToDark")}
            >
              {isDark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
            </Button>

            <NotificationsMenu />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="h-10 gap-2 px-2"
                  aria-label={t("app.topbar.accountMenu")}
                >
                  <UserAvatar
                    name={user?.name ?? ""}
                    src={user?.preferences?.avatar}
                    className="size-8"
                  />
                  <span className="hidden min-w-0 flex-col items-start leading-tight md:flex">
                    <span className="max-w-[160px] truncate text-sm font-medium text-foreground">
                      {user?.name}
                    </span>
                    <span className="hidden max-w-[160px] truncate text-xs text-muted-foreground lg:block">
                      {user?.company?.name}
                    </span>
                  </span>
                  <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="px-2 py-2">
                  <p className="truncate text-sm font-medium text-foreground">{user?.name}</p>
                  <p className="truncate text-xs font-normal text-muted-foreground">
                    {user?.email}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => navigate("/settings")}>
                  <UserRound aria-hidden="true" />
                  {t("app.topbar.profile")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => void handleLogout()}>
                  <LogOut aria-hidden="true" />
                  {t("app.topbar.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {previewMode && (
          <div
            role="status"
            className={cn(
              "border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100",
              isAiAssistant && (
                aiSidebarVisible
                  ? "absolute start-0 end-0 top-16 z-20 md:start-[clamp(260px,20vw,300px)]"
                  : "absolute start-0 end-0 top-16 z-20"
              ),
            )}
          >
            {t("app.previewNotice")}
          </div>
        )}

        <main className={cn("min-w-0 flex-1", isAiAssistant && "flex min-h-0", !isAiAssistant && "pb-20 lg:pb-0")}>{children}</main>

        {!isAiAssistant && (
          <nav
            aria-label="Mobile primary"
            className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border bg-card/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
          >
            {NAV_ITEMS.filter((item) => !item.adminOnly || canSeeAdmin(user?.role))
              .filter((item) => item.key !== "admin" && item.key !== "settings")
              .slice(0, 5)
              .map((item) => {
                const active = route === item.path;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.key}
                    href={item.path}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-medium",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    <span className={cn("grid size-8 place-items-center rounded-full", active && "bg-accent")}>
                      <Icon className="size-[18px]" aria-hidden="true" />
                    </span>
                    <span className="max-w-full truncate">{t(`app.nav.${item.key}`)}</span>
                  </Link>
                );
              })}
          </nav>
        )}
      </div>
    </div>
  );
}
