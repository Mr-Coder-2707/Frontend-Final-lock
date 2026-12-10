"use client";

import * as React from "react";
import {
  AlertCircle,
  Building2,
  Check,
  Loader2,
  UserRound,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";
import { navigate } from "@/lib/router";
import { cn } from "@/lib/utils";
import { authApi } from "@/lib/api/auth";
import { ApiError, isServiceUnavailable } from "@/lib/api/client";
import type { RegistrationResult } from "@/lib/api/types";
import { useSession } from "@/store/session";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AuthShell } from "@/components/auth/auth-shell";
import { FieldError, PasswordInput, isValidEmail } from "@/components/auth/auth-fields";

// Option counts come from the canonical dictionary so selects always match it.
const INDUSTRY_OPTIONS = en.auth.registerCompany.industries;
const SIZE_OPTIONS = en.auth.registerCompany.sizes;

/** Logo + page heading block shared by every auth screen. */
function AuthHeader({ titleKey, subtitleKey }: { titleKey: string; subtitleKey: string }) {
  const { t } = useI18n();
  return (
    <div className="mb-8">
      <Logo tone="dark" size="sm" />
      <h2 className="display mt-6 text-3xl font-semibold text-foreground">{t(titleKey)}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{t(subtitleKey)}</p>
    </div>
  );
}

/** Form-level error banner (inline, non-blocking). */
function FormError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
    >
      <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

// ---------------------------------------------------------------------------
// /login
// ---------------------------------------------------------------------------
function LoginPage() {
  const { t } = useI18n();
  const setUser = useSession((s) => s.setUser);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [remember, setRemember] = React.useState(false);
  const [role, setRole] = React.useState<"admin" | "employee">("employee");
  const [pending, setPending] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const busy = pending;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const next: typeof fieldErrors = {};
    if (!email.trim()) next.email = t("common.required");
    if (!password) next.password = t("common.required");
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;

    setPending(true);
    try {
      const user = await authApi.login({ email: email.trim(), password, remember, role });
      setUser(user);
      navigate("/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CREDENTIALS") {
        setFormError(t("auth.login.invalidCredentials"));
      } else if (err instanceof ApiError && err.code === "ACCOUNT_INACTIVE") {
        setFormError(t("auth.login.accountInactive"));
      } else if (err instanceof ApiError && err.code === "EMAIL_NOT_CONFIRMED") {
        setFormError(t("auth.login.emailNotConfirmed"));
      } else if (err instanceof ApiError && err.code === "RATE_LIMITED") {
        setFormError(t("common.rateLimited"));
      } else if (isServiceUnavailable(err)) {
        setFormError(t("common.serviceUnavailable"));
      } else {
        setFormError(t("common.error"));
      }
      setPending(false);
    }
  }

  return (
    <AuthShell>
      <AuthHeader titleKey="auth.login.welcome" subtitleKey="auth.login.subtitle" />
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="login-email">{t("auth.login.email")}</Label>
          <Input
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11"
            aria-invalid={Boolean(fieldErrors.email) || undefined}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
          />
          <FieldError id="login-email-error" message={fieldErrors.email} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="login-password">{t("auth.login.password")}</Label>
          <PasswordInput
            id="login-password"
            value={password}
            onChange={setPassword}
            autoComplete="current-password"
            invalid={Boolean(fieldErrors.password)}
            describedBy={fieldErrors.password ? "login-password-error" : undefined}
          />
          <FieldError id="login-password-error" message={fieldErrors.password} />
        </div>
        {process.env.NODE_ENV !== "production" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="login-role">{t("auth.login.role")}</Label>
            <Select value={role} onValueChange={(value) => setRole(value as "admin" | "employee")}>
              <SelectTrigger id="login-role" className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="employee">{t("auth.login.employeeRole")}</SelectItem>
                <SelectItem value="admin">{t("auth.login.adminRole")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="flex items-center justify-between gap-4">
          <label
            htmlFor="login-remember"
            className="flex cursor-pointer items-center gap-2 text-sm text-foreground"
          >
            <Checkbox
              id="login-remember"
              checked={remember}
              onCheckedChange={(checked) => setRemember(checked === true)}
            />
            {t("auth.login.remember")}
          </label>
          <button
            type="button"
            onClick={() => navigate("/forgot-password")}
            className="text-sm font-medium text-forest-700 underline-offset-4 transition-colors hover:underline hover:text-forest-600"
          >
            {t("auth.login.forgot")}
          </button>
        </div>
        {formError && <FormError message={formError} />}
        <Button type="submit" className="h-12 w-full" disabled={busy}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {t("auth.login.signIn")}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          {t("auth.login.noAccount")}{" "}
          <button
            type="button"
            onClick={() => navigate("/register/type")}
            className="font-semibold text-forest-700 underline-offset-4 transition-colors hover:underline hover:text-forest-600"
          >
            {t("auth.login.createAccount")}
          </button>
        </p>
      </form>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// /register/type
// ---------------------------------------------------------------------------
function RegisterTypePage() {
  const { t } = useI18n();
  const options = [
    { key: "employee" as const, icon: UserRound, variant: "outline" as const, href: "/register/employee" },
    { key: "company" as const, icon: Building2, variant: "default" as const, href: "/register/company" },
  ];

  return (
    <AuthShell>
      <AuthHeader titleKey="auth.registerType.title" subtitleKey="auth.registerType.subtitle" />
      <div className="grid gap-4 sm:grid-cols-2">
        {options.map((option) => (
          <div key={option.key} className="flex flex-col rounded-xl border bg-card p-5">
            <span className="flex size-11 items-center justify-center rounded-full bg-accent text-forest-800">
              <option.icon className="size-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-semibold text-foreground">
              {t(`auth.registerType.${option.key}.title`)}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {t(`auth.registerType.${option.key}.desc`)}
            </p>
            <ul className="mt-4 flex flex-1 flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <li key={i} className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Check className="size-3.5 shrink-0 text-forest-600" aria-hidden="true" />
                  {t(`auth.registerType.${option.key}.points.${i}`)}
                </li>
              ))}
            </ul>
            <Button
              variant={option.variant}
              className="mt-4 h-11 w-full"
              onClick={() => navigate(option.href)}
            >
              {t(`auth.registerType.${option.key}.cta`)}
            </Button>
          </div>
        ))}
      </div>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// /register/company — 3-step wizard
// ---------------------------------------------------------------------------
type CompanyDraft = {
  name: string;
  industry: string;
  taxRegistration: string;
  location: string;
  size: string;
  employeeCount: string;
  facilityNumbers: string;
};
type AdminDraft = { name: string; email: string; password: string; confirm: string };

function Stepper({ current, labels }: { current: 1 | 2 | 3; labels: string[] }) {
  return (
    <ol className="mb-8 flex items-center gap-2">
      {labels.map((label, i) => {
        const stepNumber = i + 1;
        const done = current > stepNumber;
        const active = current === stepNumber;
        return (
          <li
            key={label}
            className={cn("flex items-center gap-2", i < labels.length - 1 && "flex-1")}
          >
            <span
              aria-current={active ? "step" : undefined}
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                done && "border-forest-700 bg-forest-700 text-cream",
                active && "border-forest-700 text-forest-700",
                !done && !active && "border-border text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden="true" /> : stepNumber}
            </span>
            <span
              className={cn(
                "hidden text-xs sm:block",
                active ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              {label}
            </span>
            {i < labels.length - 1 && (
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function RegisterCompanyPage() {
  const { t } = useI18n();
  const setSessionUser = useSession((s) => s.setUser);
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [company, setCompany] = React.useState<CompanyDraft>({
    name: "",
    industry: "",
    taxRegistration: "",
    location: "",
    size: "",
    employeeCount: "",
    facilityNumbers: "",
  });
  const [admin, setAdmin] = React.useState<AdminDraft>({ name: "", email: "", password: "", confirm: "" });
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [registrationResult, setRegistrationResult] = React.useState<RegistrationResult | null>(null);

  const progressLabels = [0, 1, 2].map((i) => t(`auth.registerCompany.progress.${i}`));

  const finishRegistration = React.useCallback(() => {
    if (registrationResult?.user) {
      setSessionUser(registrationResult.user);
      navigate("/dashboard");
      return;
    }
    navigate("/login");
  }, [registrationResult, setSessionUser]);

  function handleStep1Continue(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    if (!company.name.trim()) next.name = t("common.required");
    if (!company.industry) next.industry = t("common.required");
    if (!company.location.trim()) next.location = t("common.required");
    if (!company.size) next.size = t("common.required");
    if (!company.taxRegistration.trim()) next.taxRegistration = t("common.required");
    if (!company.employeeCount || !Number.isInteger(Number(company.employeeCount)) || Number(company.employeeCount) < 1) {
      next.employeeCount = t("common.required");
    }
    const facilityNumbers = company.facilityNumbers.split(/[,\n]/).map((number) => number.trim()).filter(Boolean);
    if (facilityNumbers.length === 0) next.facilityNumbers = t("common.required");
    else if (new Set(facilityNumbers).size !== facilityNumbers.length) {
      next.facilityNumbers = t("auth.registerCompany.duplicateFacility");
    }
    setFieldErrors(next);
    if (Object.keys(next).length === 0) setStep(2);
  }

  function handleStep2Submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    if (!admin.name.trim()) next.adminName = t("common.required");
    if (!admin.email.trim()) next.adminEmail = t("common.required");
    else if (!isValidEmail(admin.email)) next.adminEmail = t("common.invalidEmail");
    if (!admin.password) next.adminPassword = t("common.required");
    else if (admin.password.length < 12) next.adminPassword = t("common.weakPassword");
    if (!admin.confirm) next.adminConfirm = t("common.required");
    else if (admin.confirm !== admin.password) next.adminConfirm = t("auth.registerCompany.step2.mismatch");
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;

    setPending(true);
    authApi
      .registerCompany({
        company: {
          name: company.name.trim(),
          industry: company.industry,
          taxRegistration: company.taxRegistration.trim(),
          location: company.location.trim(),
          size: company.size,
          employeeCount: Number(company.employeeCount),
          facilityNumbers: company.facilityNumbers.split(/[,\n]/).map((number) => number.trim()).filter(Boolean),
        },
        admin: { name: admin.name.trim(), email: admin.email.trim(), password: admin.password },
      })
      .then((result) => {
        setRegistrationResult(result);
        setFieldErrors({});
        setStep(3);
      })
      .catch((err: unknown) => {
        const code = err instanceof ApiError ? err.code : "";
        if (code === "EMAIL_TAKEN") {
          setFieldErrors({ adminEmail: t("auth.registerCompany.emailTaken") });
        } else if (code === "COMPANY_TAKEN") {
          setFieldErrors({ name: t("auth.registerCompany.companyTaken") });
          setStep(1);
        } else if (code === "TAX_REGISTRATION_TAKEN") {
          setFieldErrors({ taxRegistration: t("auth.registerCompany.taxRegistrationTaken") });
          setStep(1);
        } else if (code === "WEAK_PASSWORD") {
          setFieldErrors({ adminPassword: t("common.weakPassword") });
        } else if (isServiceUnavailable(err)) {
          setFormError(t("common.serviceUnavailable"));
        } else {
          setFormError(t("common.error"));
        }
      })
      .finally(() => setPending(false));
  }

  if (step === 3) {
    return (
      <AuthShell>
        <Stepper current={3} labels={progressLabels} />
        <div className="flex flex-col items-center text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-forest-700">
            <Check className="size-7" aria-hidden="true" />
          </span>
          <h3 className="display mt-5 text-2xl font-semibold text-foreground">
            {t(registrationResult?.emailConfirmationRequired
              ? "auth.registerCompany.step3.confirmationTitle"
              : "auth.registerCompany.step3.title")}
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            {registrationResult?.emailConfirmationRequired
              ? t("auth.registerCompany.step3.confirmationDesc", { email: registrationResult.email })
              : t("auth.registerCompany.step3.desc")}
          </p>
          <Button
            className="mt-6 h-11 w-full"
            onClick={finishRegistration}
          >
            {t(registrationResult?.emailConfirmationRequired
              ? "auth.registerCompany.step3.confirmationGo"
              : "auth.registerCompany.step3.go")}
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell showBack>
      <AuthHeader
        titleKey="auth.registerCompany.title"
        subtitleKey="auth.registerCompany.subtitle"
      />
      <Stepper current={step} labels={progressLabels} />

      {step === 1 && (
        <form onSubmit={handleStep1Continue} noValidate className="flex flex-col gap-4">
          <p className="text-sm font-semibold text-foreground">{t("auth.registerCompany.step1.section")}</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-name">{t("auth.registerCompany.step1.name")}</Label>
            <Input
              id="company-name"
              value={company.name}
              onChange={(e) => setCompany((c) => ({ ...c, name: e.target.value }))}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.name) || undefined}
              aria-describedby={fieldErrors.name ? "company-name-error" : undefined}
            />
            <FieldError id="company-name-error" message={fieldErrors.name} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-industry">{t("auth.registerCompany.step1.industry")}</Label>
            <Select
              value={company.industry}
              onValueChange={(value) => setCompany((c) => ({ ...c, industry: value }))}
            >
              <SelectTrigger
                id="company-industry"
                className="h-11 w-full"
                aria-invalid={Boolean(fieldErrors.industry) || undefined}
                aria-describedby={fieldErrors.industry ? "company-industry-error" : undefined}
              >
                <SelectValue placeholder={t("auth.registerCompany.step1.industryPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {INDUSTRY_OPTIONS.map((_, i) => (
                  <SelectItem key={i} value={t(`auth.registerCompany.industries.${i}`)}>
                    {t(`auth.registerCompany.industries.${i}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id="company-industry-error" message={fieldErrors.industry} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-tax">{t("auth.registerCompany.step1.taxRegistration")}</Label>
            <Input
              id="company-tax"
              value={company.taxRegistration}
              onChange={(e) => setCompany((c) => ({ ...c, taxRegistration: e.target.value }))}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.taxRegistration) || undefined}
              aria-describedby={fieldErrors.taxRegistration ? "company-tax-error" : undefined}
            />
            <FieldError id="company-tax-error" message={fieldErrors.taxRegistration} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-location">{t("auth.registerCompany.step1.location")}</Label>
            <Input
              id="company-location"
              value={company.location}
              onChange={(e) => setCompany((c) => ({ ...c, location: e.target.value }))}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.location) || undefined}
              aria-describedby={fieldErrors.location ? "company-location-error" : undefined}
            />
            <FieldError id="company-location-error" message={fieldErrors.location} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-size">{t("auth.registerCompany.step1.size")}</Label>
            <Select
              value={company.size}
              onValueChange={(value) => setCompany((c) => ({ ...c, size: value }))}
            >
              <SelectTrigger
                id="company-size"
                className="h-11 w-full"
                aria-invalid={Boolean(fieldErrors.size) || undefined}
                aria-describedby={fieldErrors.size ? "company-size-error" : undefined}
              >
                <SelectValue placeholder={t("auth.registerCompany.step1.sizePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {SIZE_OPTIONS.map((_, i) => (
                  <SelectItem key={i} value={t(`auth.registerCompany.sizes.${i}`)}>
                    {t(`auth.registerCompany.sizes.${i}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id="company-size-error" message={fieldErrors.size} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-employee-count">{t("auth.registerCompany.step1.employeeCount")}</Label>
            <Input
              id="company-employee-count"
              type="number"
              min="1"
              max="1000000"
              value={company.employeeCount}
              onChange={(e) => setCompany((c) => ({ ...c, employeeCount: e.target.value }))}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.employeeCount) || undefined}
              aria-describedby={fieldErrors.employeeCount ? "company-employee-count-error" : undefined}
            />
            <FieldError id="company-employee-count-error" message={fieldErrors.employeeCount} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="company-facilities">{t("auth.registerCompany.step1.facilityNumbers")}</Label>
            <Input
              id="company-facilities"
              value={company.facilityNumbers}
              onChange={(e) => setCompany((c) => ({ ...c, facilityNumbers: e.target.value }))}
              placeholder={t("auth.registerCompany.step1.facilityNumbersPlaceholder")}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.facilityNumbers) || undefined}
              aria-describedby={fieldErrors.facilityNumbers ? "company-facilities-error" : undefined}
            />
            <FieldError id="company-facilities-error" message={fieldErrors.facilityNumbers} />
          </div>
          {formError && <FormError message={formError} />}
          <Button type="submit" className="h-11 w-full">
            {t("auth.registerCompany.step1.next")}
          </Button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleStep2Submit} noValidate className="flex flex-col gap-4">
          <div>
            <p className="text-sm font-semibold text-foreground">{t("auth.registerCompany.step2.section")}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t("auth.registerCompany.step2.sectionDesc")}</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="admin-name">{t("auth.registerCompany.step2.fullName")}</Label>
            <Input
              id="admin-name"
              autoComplete="name"
              value={admin.name}
              onChange={(e) => setAdmin((a) => ({ ...a, name: e.target.value }))}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.adminName) || undefined}
              aria-describedby={fieldErrors.adminName ? "admin-name-error" : undefined}
            />
            <FieldError id="admin-name-error" message={fieldErrors.adminName} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="admin-email">{t("auth.registerCompany.step2.email")}</Label>
            <Input
              id="admin-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={admin.email}
              onChange={(e) => setAdmin((a) => ({ ...a, email: e.target.value }))}
              className="h-11"
              aria-invalid={Boolean(fieldErrors.adminEmail) || undefined}
              aria-describedby={fieldErrors.adminEmail ? "admin-email-error" : undefined}
            />
            <FieldError id="admin-email-error" message={fieldErrors.adminEmail} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="admin-password">{t("auth.registerCompany.step2.password")}</Label>
            <PasswordInput
              id="admin-password"
              value={admin.password}
              onChange={(value) => setAdmin((a) => ({ ...a, password: value }))}
              autoComplete="new-password"
              invalid={Boolean(fieldErrors.adminPassword)}
              describedBy={fieldErrors.adminPassword ? "admin-password-error" : "admin-password-hint"}
            />
            <p id="admin-password-hint" className="text-xs text-muted-foreground">
              {t("auth.registerCompany.step2.passwordHint")}
            </p>
            <FieldError id="admin-password-error" message={fieldErrors.adminPassword} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="admin-confirm">{t("auth.registerCompany.step2.confirmPassword")}</Label>
            <PasswordInput
              id="admin-confirm"
              value={admin.confirm}
              onChange={(value) => setAdmin((a) => ({ ...a, confirm: value }))}
              autoComplete="new-password"
              invalid={Boolean(fieldErrors.adminConfirm)}
              describedBy={fieldErrors.adminConfirm ? "admin-confirm-error" : undefined}
            />
            <FieldError id="admin-confirm-error" message={fieldErrors.adminConfirm} />
          </div>
          {formError && <FormError message={formError} />}
          <div className="flex gap-3">
            <Button
              type="button"
              variant="ghost"
              className="h-11 flex-1"
              disabled={pending}
              onClick={() => {
                setFieldErrors({});
                setFormError(null);
                setStep(1);
              }}
            >
              {t("common.back")}
            </Button>
            <Button type="submit" className="h-11 flex-1" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {t("auth.registerCompany.step2.create")}
            </Button>
          </div>
        </form>
      )}
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// /register/employee
// ---------------------------------------------------------------------------
function RegisterEmployeePage() {
  const { t } = useI18n();
  const setUser = useSession((s) => s.setUser);
  const [code, setCode] = React.useState("");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [confirmationEmail, setConfirmationEmail] = React.useState<string | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    if (!code.trim()) next.code = t("common.required");
    if (!name.trim()) next.name = t("common.required");
    if (!email.trim()) next.email = t("common.required");
    else if (!isValidEmail(email)) next.email = t("common.invalidEmail");
    if (!password) next.password = t("common.required");
    else if (password.length < 12) next.password = t("common.weakPassword");
    if (!confirm) next.confirm = t("common.required");
    else if (confirm !== password) next.confirm = t("auth.registerEmployee.mismatch");
    setFieldErrors(next);
    if (Object.keys(next).length > 0) return;

    setPending(true);
    authApi
      .registerEmployee({ code: code.trim(), name: name.trim(), email: email.trim(), password })
      .then((result) => {
        if (result.emailConfirmationRequired) {
          setConfirmationEmail(result.email);
          setPending(false);
          return;
        }
        setUser(result.user);
        navigate("/dashboard");
      })
      .catch((err: unknown) => {
        const errorCode = err instanceof ApiError ? err.code : "";
        if (errorCode === "INVALID_CODE") {
          setFieldErrors({ code: t("auth.registerEmployee.invalidCode") });
        } else if (errorCode === "EMAIL_TAKEN") {
          setFieldErrors({ email: t("auth.registerEmployee.emailTaken") });
        } else if (errorCode === "WEAK_PASSWORD") {
          setFieldErrors({ password: t("common.weakPassword") });
        } else if (isServiceUnavailable(err)) {
          setFormError(t("common.serviceUnavailable"));
        } else {
          setFormError(t("common.error"));
        }
        setPending(false);
      });
  }

  if (confirmationEmail) {
    return (
      <AuthShell>
        <AuthHeader
          titleKey="auth.registerEmployee.confirmationTitle"
          subtitleKey="auth.registerEmployee.subtitle"
        />
        <p className="text-sm text-muted-foreground">
          {t("auth.registerEmployee.confirmationDesc", { email: confirmationEmail })}
        </p>
        <Button className="mt-6 h-11 w-full" onClick={() => navigate("/login")}>
          {t("auth.registerEmployee.confirmationGo")}
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell showBack>
      <AuthHeader titleKey="auth.registerEmployee.title" subtitleKey="auth.registerEmployee.subtitle" />
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="employee-code">{t("auth.registerEmployee.code")}</Label>
          <Input
            id="employee-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder={t("auth.registerEmployee.codePlaceholder")}
            className="h-11 font-mono"
            aria-invalid={Boolean(fieldErrors.code) || undefined}
            aria-describedby={fieldErrors.code ? "employee-code-error" : undefined}
          />
          <FieldError id="employee-code-error" message={fieldErrors.code} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="employee-name">{t("auth.registerEmployee.fullName")}</Label>
          <Input
            id="employee-name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11"
            aria-invalid={Boolean(fieldErrors.name) || undefined}
            aria-describedby={fieldErrors.name ? "employee-name-error" : undefined}
          />
          <FieldError id="employee-name-error" message={fieldErrors.name} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="employee-email">{t("auth.registerEmployee.email")}</Label>
          <Input
            id="employee-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11"
            aria-invalid={Boolean(fieldErrors.email) || undefined}
            aria-describedby={fieldErrors.email ? "employee-email-error" : undefined}
          />
          <FieldError id="employee-email-error" message={fieldErrors.email} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="employee-password">{t("auth.registerEmployee.password")}</Label>
          <PasswordInput
            id="employee-password"
            value={password}
            onChange={setPassword}
            autoComplete="new-password"
            invalid={Boolean(fieldErrors.password)}
            describedBy={fieldErrors.password ? "employee-password-error" : undefined}
          />
          <FieldError id="employee-password-error" message={fieldErrors.password} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="employee-confirm">{t("auth.registerEmployee.confirmPassword")}</Label>
          <PasswordInput
            id="employee-confirm"
            value={confirm}
            onChange={setConfirm}
            autoComplete="new-password"
            invalid={Boolean(fieldErrors.confirm)}
            describedBy={fieldErrors.confirm ? "employee-confirm-error" : undefined}
          />
          <FieldError id="employee-confirm-error" message={fieldErrors.confirm} />
        </div>
        {formError && <FormError message={formError} />}
        <Button type="submit" className="h-11 w-full" disabled={pending}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {t("auth.registerEmployee.create")}
        </Button>
      </form>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// /forgot-password
// ---------------------------------------------------------------------------
function ForgotPasswordPage() {
  const { t } = useI18n();
  return (
    <AuthShell showBack>
      <AuthHeader titleKey="auth.forgot.title" subtitleKey="auth.forgot.subtitle" />
      <FormError message={t("auth.forgot.unavailable")} />
      <Button variant="outline" className="mt-5 h-11 w-full" onClick={() => navigate("/login")}>
        {t("common.backToLogin")}
      </Button>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// Route switch
// ---------------------------------------------------------------------------
export function AuthPages({ route }: { route: string }) {
  switch (route) {
    case "/register/type":
      return <RegisterTypePage />;
    case "/register/company":
      return <RegisterCompanyPage />;
    case "/register/employee":
      return <RegisterEmployeePage />;
    case "/forgot-password":
      return <ForgotPasswordPage />;
    case "/login":
    default:
      return <LoginPage />;
  }
}
