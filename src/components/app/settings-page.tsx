"use client";

import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { setThemeWithInkWipe } from "@/lib/theme-wipe";
import { Building2, Camera, Loader2, Monitor, Moon, Sun, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/primitives";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { settingsApi } from "@/lib/api/settings";
import { AVATAR_ACCEPTED_TYPES, fileToAvatarDataUrl } from "@/lib/avatar";
import { useI18n, useI18nStore, type DateFormat, type Lang } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { useSession } from "@/store/session";
import { cn } from "@/lib/utils";

const DATE_FORMATS: DateFormat[] = ["MMM DD, YYYY", "DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"];
const THEME_OPTIONS = [
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
  { value: "system", icon: Monitor },
] as const;

export function SettingsPage() {
  const { t, lang, setLang, formatDate } = useI18n();
  const dateFormat = useI18nStore((s) => s.dateFormat);
  const setDateFormat = useI18nStore((s) => s.setDateFormat);
  const { theme, setTheme } = useTheme();
  const { user, setUser, logout } = useSession();
  const { toast } = useToast();

  const [tab, setTab] = useState("profile");
  const [name, setName] = useState(user?.name ?? "");
  const [companyEditing, setCompanyEditing] = useState(false);
  const [companyDraft, setCompanyDraft] = useState({
    name: "",
    industry: "",
    location: "",
    size: "",
    taxRegistration: "",
    employeeCount: "",
    facilityNumbers: "",
  });
  const [changeOpen, setChangeOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const profileMut = useMutation({
    mutationFn: () => settingsApi.updateProfile({ name: name.trim() }),
    onSuccess: (updated) => {
      setUser(updated);
      toast({ title: t("settings.profile.saved") });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const avatarMut = useMutation({
    mutationFn: (avatar: string) => settingsApi.updateProfile({ avatar }),
    onSuccess: (updated, avatar) => {
      setUser(updated);
      toast({
        title: t(avatar ? "settings.profile.avatarUpdated" : "settings.profile.avatarRemoved"),
      });
    },
    onError: () => toast({ title: t("settings.profile.avatarError"), variant: "destructive" }),
  });

  const handleAvatarFile = async (file: File) => {
    if (avatarMut.isPending) return;
    try {
      // Crop + downscale in the browser before anything leaves the device.
      avatarMut.mutate(await fileToAvatarDataUrl(file));
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      const key =
        code === "INVALID_TYPE"
          ? "avatarInvalidType"
          : code === "FILE_TOO_LARGE"
            ? "avatarTooLarge"
            : "avatarError";
      toast({ title: t(`settings.profile.${key}`), variant: "destructive" });
    }
  };

  const prefsMut = useMutation({
    mutationFn: settingsApi.updatePreferences,
    onSuccess: (updated) => setUser(updated),
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const companyMut = useMutation({
    mutationFn: () => {
      if (!user) throw new Error("A signed-in user is required.");
      return settingsApi.updateCompany({
        name: companyDraft.name.trim(),
        industry: companyDraft.industry.trim(),
        location: companyDraft.location.trim(),
        size: companyDraft.size.trim(),
        taxRegistration: companyDraft.taxRegistration.trim(),
        employeeCount: Number(companyDraft.employeeCount),
        facilityNumbers: companyDraft.facilityNumbers.split(/[,\n]/).map((number) => number.trim()).filter(Boolean),
      });
    },
    onSuccess: (company) => {
      if (!user) return;
      setUser({ ...user, company });
      setCompanyEditing(false);
      toast({ title: t("settings.company.saved") });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  if (!user) return null;

  const prefs = user.preferences ?? {};
  const avatarSrc = prefs.avatar;
  const notifications = (
    [
      { key: "notifyProduction" as const, title: t("settings.preferences.notifProduction"), desc: t("settings.preferences.notifProductionDesc") },
      { key: "notifyReport" as const, title: t("settings.preferences.notifReport"), desc: t("settings.preferences.notifReportDesc") },
      { key: "notifyInsights" as const, title: t("settings.preferences.notifInsights"), desc: t("settings.preferences.notifInsightsDesc") },
    ]
  );

  async function handleChangeCompany() {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login");
    } finally {
      setLoggingOut(false);
    }
  }

  const companyFields = [
    { label: t("settings.company.fields.company"), value: user.company.name },
    { label: t("settings.company.fields.industry"), value: user.company.industry },
    { label: t("settings.company.fields.location"), value: user.company.location },
    { label: t("settings.company.fields.size"), value: user.company.size },
    { label: t("settings.company.fields.taxRegistration"), value: user.company.taxRegistration || "—" },
    { label: t("settings.company.fields.employeeCount"), value: String(user.company.employeeCount ?? 0) },
    { label: t("settings.company.fields.facilityNumbers"), value: user.company.facilityNumbers?.join(", ") || "—" },
    { label: t("settings.company.fields.memberSince"), value: formatDate(user.company.createdAt) },
  ];

  return (
    <main className="px-4 lg:px-8 py-6">
      <PageHeader title={t("settings.title")} description={t("app.pageDescriptions.settings")} />

      <div className="mx-auto mt-6 max-w-3xl">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="profile" className="flex-1">
              {t("settings.sections.profile")}
            </TabsTrigger>
            <TabsTrigger value="company" className="flex-1">
              {t("settings.sections.company")}
            </TabsTrigger>
            <TabsTrigger value="preferences" className="flex-1">
              {t("settings.sections.preferences")}
            </TabsTrigger>
          </TabsList>

          {/* ------------------------------------------------ Profile */}
          <TabsContent value="profile" className="mt-4">
            <section className="rounded-xl border bg-card p-6">
              <h2 className="display text-lg font-semibold tracking-tight">{t("settings.profile.title")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("settings.profile.subtitle")}</p>

              {/* Profile photo */}
              <div className="mt-5 flex flex-wrap items-center gap-4 rounded-lg border border-border p-4">
                <div className="relative shrink-0">
                  <UserAvatar
                    name={user.name}
                    src={avatarSrc}
                    className="size-16 sm:size-20"
                    fallbackClassName="text-lg sm:text-xl"
                  />
                  {avatarMut.isPending && (
                    <span className="absolute inset-0 grid place-items-center rounded-full bg-background/75">
                      <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
                      <span className="sr-only">{t("settings.profile.avatarSaving")}</span>
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{t("settings.profile.photo")}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t("settings.profile.photoHint")}</p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => avatarInputRef.current?.click()}
                      disabled={avatarMut.isPending}
                    >
                      <Camera aria-hidden="true" />
                      {avatarSrc ? t("settings.profile.changePhoto") : t("settings.profile.uploadPhoto")}
                    </Button>
                    {avatarSrc && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground"
                        onClick={() => avatarMut.mutate("")}
                        disabled={avatarMut.isPending}
                      >
                        <Trash2 aria-hidden="true" />
                        {t("settings.profile.removePhoto")}
                      </Button>
                    )}
                  </div>
                </div>

                <input
                  ref={avatarInputRef}
                  type="file"
                  accept={AVATAR_ACCEPTED_TYPES.join(",")}
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void handleAvatarFile(file);
                  }}
                />
              </div>

              <form
                className="mt-5 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (name.trim() !== user.name && !profileMut.isPending) profileMut.mutate();
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="settings-name">{t("settings.profile.fullName")}</Label>
                  <Input
                    id="settings-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-email">{t("settings.profile.email")}</Label>
                  <Input id="settings-email" value={user.email} disabled aria-disabled="true" />
                  <p className="text-xs text-muted-foreground">{t("settings.profile.emailNote")}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="settings-role">{t("settings.profile.role")}</Label>
                    <Input
                      id="settings-role"
                      value={t(`settings.profile.roleNames.${user.role}`)}
                      disabled
                      aria-disabled="true"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="settings-dept">{t("settings.profile.department")}</Label>
                    <Input id="settings-dept" value={user.department} disabled aria-disabled="true" />
                  </div>
                </div>
                <div className="border-t border-border pt-4">
                  <Button
                    type="submit"
                    disabled={name.trim() === user.name || name.trim().length <= 1 || profileMut.isPending}
                  >
                    {profileMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                    {t("common.saveChanges")}
                  </Button>
                </div>
              </form>
            </section>
          </TabsContent>

          {/* ------------------------------------------------ Company */}
          <TabsContent value="company" className="mt-4">
            <section className="rounded-xl border bg-card p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="display text-lg font-semibold tracking-tight">{t("settings.company.title")}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{t("settings.company.subtitle")}</p>
                </div>
                <Button variant="outline" onClick={() => setChangeOpen(true)}>
                  <Building2 aria-hidden="true" />
                  {t("settings.company.change")}
                </Button>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3 rounded-lg border border-border p-4">
                <p className="font-semibold">{user.company.name}</p>
                <StatusBadge status="ACTIVE" label={t("settings.company.active")} />
                <span className="text-xs text-muted-foreground">{t("settings.company.membership")}</span>
              </div>

              {user.role === "COMPANY_ADMIN" && (
                <div className="mt-5 flex justify-end">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setCompanyDraft({
                        name: user.company.name,
                        industry: user.company.industry,
                        location: user.company.location,
                        size: user.company.size,
                        taxRegistration: user.company.taxRegistration ?? "",
                        employeeCount: String(user.company.employeeCount ?? 0),
                        facilityNumbers: user.company.facilityNumbers?.join(", ") ?? "",
                      });
                      setCompanyEditing((editing) => !editing);
                    }}
                  >
                    {companyEditing ? t("common.cancel") : t("settings.company.edit")}
                  </Button>
                </div>
              )}
              {companyEditing ? (
                <form
                  className="mt-5 grid gap-4 sm:grid-cols-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    companyMut.mutate();
                  }}
                >
                  {([
                    ["name", "company-name"],
                    ["industry", "company-industry"],
                    ["location", "company-location"],
                    ["size", "company-size"],
                    ["taxRegistration", "company-tax"],
                    ["employeeCount", "company-employee-count"],
                    ["facilityNumbers", "company-facilities"],
                  ] as const).map(([field, id]) => (
                    <div key={field} className="space-y-2">
                      <Label htmlFor={id}>{t(`settings.company.fields.${field}`)}</Label>
                      <Input
                        id={id}
                        type={field === "employeeCount" ? "number" : "text"}
                        min={field === "employeeCount" ? 1 : undefined}
                        placeholder={field === "facilityNumbers" ? t("settings.company.facilitiesPlaceholder") : undefined}
                        value={companyDraft[field]}
                        onChange={(event) => setCompanyDraft((draft) => ({ ...draft, [field]: event.target.value }))}
                        required
                      />
                    </div>
                  ))}
                  <div className="flex justify-end gap-2 sm:col-span-2">
                    <Button type="button" variant="outline" onClick={() => setCompanyEditing(false)}>
                      {t("common.cancel")}
                    </Button>
                    <Button type="submit" disabled={companyMut.isPending}>
                      {companyMut.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
                      {t("common.saveChanges")}
                    </Button>
                  </div>
                </form>
              ) : (
                <dl className="mt-5 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
                  {companyFields.map((f) => (
                    <div key={f.label} className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{f.label}</dt>
                      <dd className="mt-0.5 truncate font-medium">{f.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          </TabsContent>

          {/* ------------------------------------------------ Preferences */}
          <TabsContent value="preferences" className="mt-4">
            <section className="rounded-xl border bg-card p-6">
              <h2 className="display text-lg font-semibold tracking-tight">{t("settings.preferences.title")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("settings.preferences.subtitle")}</p>

              <div className="mt-5 space-y-6">
                {/* Appearance — light / dark mode */}
                <div>
                  <p className="text-sm font-medium">{t("settings.preferences.mode")}</p>
                  <div className="mt-2 inline-flex rounded-lg border border-border p-0.5">
                    {THEME_OPTIONS.map((o) => (
                      <button
                        key={o.value}
                        type="button"
                        onClick={(e) => setThemeWithInkWipe(o.value, setTheme, e)}
                        aria-pressed={theme === o.value}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition-colors",
                          theme === o.value
                            ? "bg-card shadow-sm"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <o.icon className="size-4" aria-hidden="true" />
                        {t(`settings.preferences.${o.value}`)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Language */}
                <div className="grid gap-2 sm:max-w-sm">
                  <Label htmlFor="settings-lang">{t("settings.preferences.language")}</Label>
                  <Select
                    value={lang}
                    onValueChange={(v) => {
                      setLang(v as Lang);
                      void settingsApi.updatePreferences({ language: v as Lang }).catch(() => undefined);
                    }}
                  >
                    <SelectTrigger id="settings-lang" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">{t("settings.preferences.languageEn")}</SelectItem>
                      <SelectItem value="ar">{t("settings.preferences.languageAr")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Date format */}
                <div className="grid gap-2 sm:max-w-sm">
                  <Label htmlFor="settings-df">{t("settings.preferences.dateFormat")}</Label>
                  <Select
                    value={dateFormat}
                    onValueChange={(v) => {
                      setDateFormat(v as DateFormat);
                      void settingsApi.updatePreferences({ dateFormat: v }).catch(() => undefined);
                    }}
                  >
                    <SelectTrigger id="settings-df" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DATE_FORMATS.map((f) => (
                        <SelectItem key={f} value={f}>
                          {f}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {t("settings.preferences.dateFormatExample", { example: formatDate(new Date()) })}
                  </p>
                </div>

                {/* Notifications */}
                <div>
                  <p className="text-sm font-medium">{t("settings.preferences.notifications")}</p>
                  <div className="mt-2 space-y-2">
                    {notifications.map((n) => (
                      <div
                        key={n.key}
                        className="flex items-center justify-between gap-4 rounded-lg border border-border p-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{n.title}</p>
                          <p className="text-xs text-muted-foreground">{n.desc}</p>
                        </div>
                        <Switch
                          checked={prefs[n.key] ?? true}
                          onCheckedChange={(v) => {
                            prefsMut.mutate({ [n.key]: v });
                            toast({ title: t("settings.preferences.saved") });
                          }}
                          aria-label={n.title}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </TabsContent>
        </Tabs>
      </div>

      {/* Change company dialog */}
      <Dialog open={changeOpen} onOpenChange={setChangeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settings.company.changeDialog.title")}</DialogTitle>
            <DialogDescription>{t("settings.company.changeDialog.desc")}</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-border p-4">
            <p className="text-xs text-muted-foreground">{t("settings.company.changeDialog.current")}</p>
            <p className="mt-1 font-semibold">{user.company.name}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangeOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={() => void handleChangeCompany()}
              disabled={loggingOut}
            >
              {loggingOut && <Loader2 className="animate-spin" aria-hidden="true" />}
              {t("settings.company.changeDialog.logout")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}
