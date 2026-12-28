"use client";

import { useEffect, useState } from "react";
import { Bluetooth, Check, Copy, Cpu, Loader2, Radio, RotateCcw, ShieldCheck, Wifi } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { request } from "@/lib/api/client";
import { resolveInitialFacility } from "@/lib/hardware/config";

type ProvisioningTransport = "ble" | "softap" | "manual";

type RegisteredDeviceInfo = {
  id: string;
  deviceId: string;
  name: string;
  facility: string;
  token: string;
};

type OnboardingWizardProps = {
  facilities: string[];
  canMutate: boolean;
  devices: Array<{ id: string; deviceId: string; online: boolean; lastSeenAt: string | null }>;
  onDeviceRegistered: (deviceId: string) => void;
  onRefreshDevices: () => Promise<unknown>;
  errorMessage: (error: unknown) => string;
  t: (key: string) => string;
};

const VERIFICATION_TIMEOUT_MS = 60_000;

export function ProvisioningWizard({
  facilities,
  canMutate,
  devices,
  onDeviceRegistered,
  onRefreshDevices,
  errorMessage,
  t,
}: OnboardingWizardProps) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [name, setName] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [facilitySelection, setFacilitySelection] = useState("");
  const [facilityTouched, setFacilityTouched] = useState(false);

  // Transient in-memory Wi-Fi fields: never persisted, never logged, never sent to CARBONA backend.
  const [transport, setTransport] = useState<ProvisioningTransport>("softap");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPassword, setWifiPassword] = useState("");

  const [registered, setRegistered] = useState<RegisteredDeviceInfo | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);
  const [verifyStartedAt, setVerifyStartedAt] = useState<number | null>(null);
  const [verifyTimedOut, setVerifyTimedOut] = useState(false);

  const facility = resolveInitialFacility(facilitySelection, facilities, facilityTouched);
  const bleSupported =
    typeof navigator !== "undefined" &&
    "bluetooth" in navigator &&
    typeof (navigator as Navigator & { bluetooth?: unknown }).bluetooth === "object";

  const registerMutation = useMutation({
    mutationFn: () =>
      request<{ device: { id: string; deviceId: string; name: string; facility: string }; token: string }>(
        "/api/v1/devices",
        { method: "POST", body: { name: name.trim(), deviceId: deviceId.trim(), facility } },
      ),
    onSuccess: (res) => {
      // Clear transient Wi-Fi credentials immediately after leaving provisioning input.
      setWifiSsid("");
      setWifiPassword("");
      setRegistered({ ...res.device, token: res.token });
      onDeviceRegistered(res.device.id);
      void queryClient.invalidateQueries({ queryKey: ["hardware-devices"] });
    },
  });

  const matchedDevice = registered ? devices.find((d) => d.id === registered.id) : undefined;
  const deviceVerifiedOnline = Boolean(matchedDevice?.online || matchedDevice?.lastSeenAt);

  useEffect(() => {
    if (step !== 4 || !registered || deviceVerifiedOnline) return;
    const started = verifyStartedAt ?? Date.now();

    const interval = window.setInterval(() => {
      if (Date.now() - started >= VERIFICATION_TIMEOUT_MS) {
        setVerifyTimedOut(true);
        window.clearInterval(interval);
        return;
      }
      void onRefreshDevices();
    }, 5_000);

    return () => window.clearInterval(interval);
  }, [step, registered, deviceVerifiedOnline, verifyStartedAt, onRefreshDevices]);

  const effectiveStep = step === 4 && deviceVerifiedOnline ? 5 : step;

  const canProceedStep1 =
    name.trim().length > 0 &&
    /^[A-Za-z0-9._-]{2,80}$/.test(deviceId.trim()) &&
    !!facility &&
    facilities.includes(facility);

  const handleCopyToken = async () => {
    if (!registered?.token) return;
    try {
      await navigator.clipboard.writeText(registered.token);
      setCopiedToken(true);
      window.setTimeout(() => setCopiedToken(false), 2_000);
    } catch {
      // Clipboard may be restricted in non-HTTPS contexts.
    }
  };

  const resetWizard = () => {
    setStep(1);
    setName("");
    setDeviceId("");
    setWifiSsid("");
    setWifiPassword("");
    setRegistered(null);
    setCopiedToken(false);
    setVerifyStartedAt(null);
    setVerifyTimedOut(false);
    registerMutation.reset();
  };

  const steps = [
    { num: 1, label: t("hardware.wizardStep1") },
    { num: 2, label: t("hardware.wizardStep2") },
    { num: 3, label: t("hardware.wizardStep3") },
    { num: 4, label: t("hardware.wizardStep4") },
    { num: 5, label: t("hardware.wizardStep5") },
  ] as const;

  return (
    <section id="register-device" className="rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-foreground">{t("hardware.wizardTitle")}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t("hardware.wizardSubtitle")}</p>
        </div>
        {effectiveStep > 1 && (
          <Button size="sm" variant="ghost" onClick={resetWizard}>
            <RotateCcw className="me-1.5 size-3.5" />
            {t("hardware.wizardRestart")}
          </Button>
        )}
      </div>

      {/* Step Indicator */}
      <ol className="mb-6 grid gap-2 sm:grid-cols-5">
        {steps.map(({ num, label }) => {
          const active = effectiveStep === num;
          const done = effectiveStep > num;
          return (
            <li
              key={num}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                active
                  ? "border-primary bg-primary/10 font-semibold text-foreground"
                  : done
                    ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    : "border-border bg-muted/20 text-muted-foreground"
              }`}
            >
              <span
                className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] ${
                  done
                    ? "bg-emerald-600 text-white"
                    : active
                      ? "bg-primary text-primary-foreground"
                      : "bg-border text-foreground"
                }`}
              >
                {done ? <Check className="size-3" /> : num}
              </span>
              <span className="truncate">{label}</span>
            </li>
          );
        })}
      </ol>

      {/* Step 1: Device Identification */}
      {effectiveStep === 1 && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("hardware.deviceName")}
              aria-label={t("hardware.deviceName")}
              maxLength={100}
            />
            <Input
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              placeholder={t("hardware.deviceId")}
              aria-label={t("hardware.deviceId")}
              maxLength={80}
            />
            <select
              value={facility}
              onChange={(e) => {
                setFacilityTouched(true);
                setFacilitySelection(e.target.value);
              }}
              disabled={facilities.length === 0}
              className="h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60"
              aria-label={t("hardware.facility")}
            >
              <option value="">{t("hardware.chooseFacility")}</option>
              {facilities.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>
          {facilities.length === 0 && (
            <p role="status" className="text-xs text-amber-800 dark:text-amber-300">
              {t("hardware.noFacilities")}
            </p>
          )}
          <div className="flex justify-end">
            <Button
              disabled={!canProceedStep1 || !canMutate}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => setStep(2)}
            >
              {t("hardware.wizardNext")}
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Wi-Fi Provisioning */}
      {effectiveStep === 2 && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { id: "softap" as const, icon: Radio, title: t("hardware.transportSoftAp"), desc: t("hardware.transportSoftApDesc") },
              { id: "ble" as const, icon: Bluetooth, title: t("hardware.transportBle"), desc: bleSupported ? t("hardware.transportBleReady") : t("hardware.transportBleUnsupported") },
              { id: "manual" as const, icon: Cpu, title: t("hardware.transportManual"), desc: t("hardware.transportManualDesc") },
            ].map(({ id, icon: Icon, title, desc }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTransport(id)}
                className={`rounded-xl border p-3.5 text-start transition ${
                  transport === id ? "border-primary bg-primary/5 ring-1 ring-primary/30" : "border-border bg-background hover:border-primary/40"
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Icon className="size-4 text-gold" />
                  {title}
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">{desc}</p>
              </button>
            ))}
          </div>

          {transport !== "manual" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                value={wifiSsid}
                onChange={(e) => setWifiSsid(e.target.value)}
                placeholder={t("hardware.wifiSsid")}
                aria-label={t("hardware.wifiSsid")}
                autoComplete="off"
              />
              <Input
                type="password"
                value={wifiPassword}
                onChange={(e) => setWifiPassword(e.target.value)}
                placeholder={t("hardware.wifiPassword")}
                aria-label={t("hardware.wifiPassword")}
                autoComplete="new-password"
              />
            </div>
          )}

          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100">
            {t("hardware.wifiSecurityNotice")}
          </p>

          <div className="flex justify-between gap-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              {t("hardware.wizardBack")}
            </Button>
            <Button className="bg-primary text-primary-foreground hover:bg-primary/90" onClick={() => setStep(3)}>
              {t("hardware.wizardNext")}
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Device Authentication */}
      {effectiveStep === 3 && (
        <div className="space-y-4">
          {!registered ? (
            <>
              <div className="rounded-xl border border-border bg-muted/20 p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <ShieldCheck className="size-4 text-gold" />
                  {t("hardware.authSummaryTitle")}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {name} · <code className="font-mono text-foreground">{deviceId}</code> · {facility}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{t("hardware.registerHint")}</p>
              </div>
              {registerMutation.isError && (
                <p role="alert" className="text-xs text-destructive">
                  {errorMessage(registerMutation.error)}
                </p>
              )}
              <div className="flex justify-between gap-2">
                <Button variant="outline" onClick={() => setStep(2)}>
                  {t("hardware.wizardBack")}
                </Button>
                <Button
                  disabled={registerMutation.isPending || !canMutate}
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={() => registerMutation.mutate()}
                >
                  {registerMutation.isPending ? <Loader2 className="me-2 size-4 animate-spin" /> : <Cpu className="me-2 size-4" />}
                  {t("hardware.generateTokenBtn")}
                </Button>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                <div className="flex items-center justify-between gap-2 font-semibold">
                  <span className="flex items-center gap-2">
                    <Check className="size-4" />
                    {t("hardware.tokenOnce")}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => void handleCopyToken()}>
                    {copiedToken ? <Check className="me-1.5 size-3.5" /> : <Copy className="me-1.5 size-3.5" />}
                    {copiedToken ? t("hardware.copied") : t("hardware.copy")}
                  </Button>
                </div>
                <code className="mt-2 block break-all rounded bg-card p-2.5 text-xs text-foreground">
                  {registered.token}
                </code>
                <p className="mt-2 text-xs">{t("hardware.tokenHint")}</p>
              </div>
              <div className="flex justify-end">
                <Button
                  className="bg-primary text-primary-foreground hover:bg-primary/90"
                  onClick={() => {
                    setVerifyStartedAt(Date.now());
                    setVerifyTimedOut(false);
                    setStep(4);
                  }}
                >
                  {t("hardware.verifyConnectionBtn")}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 4: Connection Verification */}
      {effectiveStep === 4 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-center">
            {verifyTimedOut ? (
              <>
                <Wifi className="mx-auto size-7 text-amber-600 dark:text-amber-400" />
                <p className="mt-3 text-sm font-semibold text-foreground">{t("hardware.verifyTimeoutTitle")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("hardware.verifyTimeoutDesc")}</p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setVerifyStartedAt(Date.now());
                      setVerifyTimedOut(false);
                      void onRefreshDevices();
                    }}
                  >
                    <RotateCcw className="me-1.5 size-3.5" />
                    {t("hardware.retry")}
                  </Button>
                  <Button size="sm" variant="default" onClick={resetWizard}>
                    {t("hardware.monitorOfflineBtn")}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <Loader2 className="mx-auto size-7 animate-spin text-gold" />
                <p className="mt-3 text-sm font-semibold text-foreground">{t("hardware.verifyWaitingTitle")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("hardware.verifyWaitingDesc")}</p>
                <div className="mt-4 flex justify-center gap-2">
                  <Button size="sm" variant="outline" onClick={resetWizard}>
                    {t("hardware.monitorOfflineBtn")}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Step 5: Successful Onboarding */}
      {effectiveStep === 5 && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/70 p-5 text-center dark:border-emerald-800 dark:bg-emerald-950/30">
          <Check className="mx-auto size-8 text-emerald-600 dark:text-emerald-400" />
          <p className="mt-3 text-sm font-semibold text-foreground">{t("hardware.onboardSuccessTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t("hardware.onboardSuccessDesc")}</p>
          <Button className="mt-4" size="sm" variant="outline" onClick={resetWizard}>
            {t("hardware.addAnotherDevice")}
          </Button>
        </div>
      )}
    </section>
  );
}
