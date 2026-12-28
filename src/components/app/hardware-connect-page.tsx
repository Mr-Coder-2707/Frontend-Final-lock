"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Check,
  ChevronRight,
  Clock,
  Code2,
  Cpu,
  Droplets,
  Gauge,
  KeyRound,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  Thermometer,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/lib/i18n";
import { navigate } from "@/lib/router";
import { request } from "@/lib/api/client";
import { useSession } from "@/store/session";
import {
  classifyDeviceApiError,
  type ConfigParseError,
  type ConnectionQuality,
  type DeviceDiagnostics,
  formatDeviceConfig,
  formatUptime,
  type HardwareErrorKind,
  parseDeviceConfigText,
} from "@/lib/hardware/config";
import { Esp32Board3D } from "./hardware/esp32-board-3d";
import { ProvisioningWizard } from "./hardware/provisioning-wizard";

type Reading = {
  id: string;
  timestamp: string;
  voltage: number | null;
  current: number | null;
  power: number | null;
  energyKwh: number | null;
  temperature: number | null;
  humidity: number | null;
  occupancy: boolean | null;
  lightLevel: number | null;
};

type Device = {
  id: string;
  deviceId: string;
  name: string;
  facility: string;
  deviceType: string;
  config: string;
  diagnostics?: DeviceDiagnostics;
  lastSeenAt: string | null;
  online: boolean;
  connectionQuality?: ConnectionQuality;
  readings: Reading[];
};

type DeviceResponse = { devices: Device[] };

const EMPTY_FACILITIES: string[] = [];

const SIMULATED_READINGS: Reading[] = Array.from({ length: 12 }, (_, idx) => {
  const ts = new Date(Date.now() - (11 - idx) * 60_000).toISOString();
  return {
    id: `sim-${idx}`,
    timestamp: ts,
    voltage: 220 + Math.sin(idx * 0.7) * 1.4,
    current: 2.1 + Math.cos(idx * 0.5) * 0.35,
    power: 460 + Math.sin(idx * 0.6) * 42,
    energyKwh: 14.2 + idx * 0.08,
    temperature: 26.2 + Math.sin(idx * 0.4) * 1.8,
    humidity: 47 + Math.cos(idx * 0.35) * 4.5,
    occupancy: idx % 3 !== 0,
    lightLevel: 540 + Math.sin(idx * 0.8) * 65,
  };
});

function getHardwareErrorMessage(error: unknown, t: (key: string) => string): string {
  const kind: HardwareErrorKind = classifyDeviceApiError(error);
  switch (kind) {
    case "unauthorized":
      return t("hardware.errorUnauthorized");
    case "forbidden":
      return t("hardware.errorForbidden");
    case "not_found":
      return t("hardware.errorNotFound");
    case "db_unavailable":
      return t("hardware.errorDbUnavailable");
    case "schema_outdated":
      return t("hardware.errorSchemaOutdated");
    case "server":
      return t("hardware.errorServer");
    case "network":
      return t("hardware.errorNetwork");
    default:
      return t("hardware.loadError");
  }
}

function getConfigErrorMessage(code: ConfigParseError, t: (key: string) => string): string {
  switch (code) {
    case "INVALID_JSON":
      return t("hardware.configErrorInvalidJson");
    case "INVALID_CONFIG_OBJECT":
      return t("hardware.configErrorInvalidObject");
    case "TOO_MANY_KEYS":
      return t("hardware.configErrorTooManyKeys");
    case "INVALID_CONFIG_VALUE":
      return t("hardware.configErrorInvalidValue");
  }
}

function getQualityLabel(quality: ConnectionQuality, t: (key: string) => string): string {
  switch (quality) {
    case "excellent":
      return t("hardware.qualityExcellent");
    case "good":
      return t("hardware.qualityGood");
    case "fair":
      return t("hardware.qualityFair");
    case "poor":
      return t("hardware.qualityPoor");
    default:
      return t("hardware.qualityOffline");
  }
}

const API_CONTRACT_NESTED = `{
  "deviceId": "ESP32-PLANT-01",
  "timestamp": "2026-12-28T20:00:00Z",
  "readings": {
    "temperature": 25.6,
    "humidity": 48.0,
    "voltage": 220.4,
    "current": 2.1,
    "power": 125.4,
    "energy_kwh": 14.82
  },
  "diagnostics": {
    "rssi": -58,
    "ip": "192.168.1.42",
    "firmware": "1.0.0",
    "uptimeSec": 86400
  }
}`;

export function HardwareConnectPage() {
  const { t, dir, formatDate } = useI18n();
  const user = useSession((s) => s.user);
  const queryClient = useQueryClient();
  const facilities = user?.company.facilityNumbers ?? EMPTY_FACILITIES;

  const [activeId, setActiveId] = useState<string | null>(null);
  const [simulationMode, setSimulationMode] = useState(false);
  const [rotatedToken, setRotatedToken] = useState<string | null>(null);
  const [showContract, setShowContract] = useState(false);

  const [configDraft, setConfigDraft] = useState<{ deviceId: string; text: string } | null>(null);
  const [configValidationError, setConfigValidationError] = useState<string | null>(null);
  const [configSaved, setConfigSaved] = useState(false);

  const devicesQ = useQuery({
    queryKey: ["hardware-devices"],
    queryFn: () => request<DeviceResponse>("/api/v1/devices"),
    refetchInterval: 30_000,
  });

  const devices = useMemo(() => devicesQ.data?.devices ?? [], [devicesQ.data]);
  const active = devices.find((device) => device.id === activeId) ?? devices[0];

  const configText =
    active && configDraft?.deviceId === active.id
      ? configDraft.text
      : formatDeviceConfig(active?.config);

  const selectDevice = (id: string) => {
    setActiveId(id);
    setConfigDraft(null);
    setConfigValidationError(null);
    setConfigSaved(false);
    setRotatedToken(null);
  };

  const saveConfig = useMutation({
    mutationFn: (payload: { id: string; config: Record<string, string | number | boolean> }) =>
      request<{ device: { id: string; config: Record<string, unknown> } }>(
        `/api/v1/devices/${encodeURIComponent(payload.id)}`,
        { method: "PATCH", body: { config: payload.config } },
      ),
    onSuccess: (result) => {
      setConfigDraft({ deviceId: result.device.id, text: JSON.stringify(result.device.config, null, 2) });
      setConfigValidationError(null);
      setConfigSaved(true);
      void queryClient.invalidateQueries({ queryKey: ["hardware-devices"] });
    },
  });

  const rotateToken = useMutation({
    mutationFn: (id: string) =>
      request<{ deviceId: string; token: string }>(
        `/api/v1/devices/${encodeURIComponent(id)}/rotate-token`,
        { method: "POST" },
      ),
    onSuccess: (result) => {
      setRotatedToken(result.token);
      void queryClient.invalidateQueries({ queryKey: ["hardware-devices"] });
    },
  });

  const handleSaveConfig = () => {
    if (!active) return;
    setConfigSaved(false);
    const parsed = parseDeviceConfigText(configText);
    if (!parsed.ok) {
      setConfigValidationError(getConfigErrorMessage(parsed.error, t));
      return;
    }
    setConfigValidationError(null);
    saveConfig.mutate({ id: active.id, config: parsed.value });
  };

  const canMutate = ["COMPANY_ADMIN", "MANAGER", "ANALYST"].includes(user?.role ?? "");

  // Never mix synthetic UI demo readings with real device readings.
  const displayedReadings = simulationMode ? SIMULATED_READINGS : active?.readings ?? [];
  const latest = displayedReadings[displayedReadings.length - 1];
  const chartData = displayedReadings.map((row) => ({
    time: new Date(row.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    power: row.power,
    temperature: row.temperature,
  }));

  const cards = [
    { label: t("hardware.voltage"), value: latest?.voltage, unit: "V", icon: Gauge },
    { label: t("hardware.current"), value: latest?.current, unit: "A", icon: Zap },
    { label: t("hardware.power"), value: latest?.power, unit: "W", icon: BarChart3 },
    { label: t("hardware.energy"), value: latest?.energyKwh, unit: "kWh", icon: Zap },
    { label: t("hardware.temperature"), value: latest?.temperature, unit: "°C", icon: Thermometer },
    { label: t("hardware.humidity"), value: latest?.humidity, unit: "%", icon: Droplets },
    {
      label: t("hardware.occupancy"),
      value: latest?.occupancy == null ? null : latest.occupancy ? t("hardware.occupied") : t("hardware.vacant"),
      unit: "",
      icon: Wifi,
    },
    { label: t("hardware.light"), value: latest?.lightLevel, unit: "lx", icon: Lightbulb },
  ];

  const missingSensors = latest ? cards.filter((card) => card.value == null).map((card) => card.label) : [];
  const diagnostics: DeviceDiagnostics = simulationMode
    ? {
        rssi: -54,
        ip: "192.168.1.42",
        firmware: "demo-sim",
        uptimeSec: 172_800,
        lastHeartbeatAt: latest?.timestamp ?? null,
      }
    : active?.diagnostics ?? {};

  const quality: ConnectionQuality = simulationMode
    ? "excellent"
    : active?.connectionQuality ?? (active?.online ? "good" : "offline");

  const timelineItems = displayedReadings
    .slice(-5)
    .reverse()
    .map((row) => ({
      id: row.id,
      time: row.timestamp,
      label: simulationMode ? t("hardware.timelineSimReading") : t("hardware.timelineReading"),
      detail: [
        row.power != null ? `${row.power.toFixed(1)} W` : null,
        row.temperature != null ? `${row.temperature.toFixed(1)} °C` : null,
        row.humidity != null ? `${row.humidity.toFixed(0)} %` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    }));

  const openAi = () => {
    if (active) window.sessionStorage.setItem("carbona:hardware-device", active.id);
    navigate("/ai-assistant");
  };

  return (
    <div dir={dir} className="mx-auto w-full max-w-[1500px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-gold">CARBONA · IOT</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">{t("hardware.title")}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{t("hardware.subtitle")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={simulationMode ? "default" : "outline"}
            onClick={() => setSimulationMode((value) => !value)}
          >
            <Activity className="me-1.5 size-4" />
            {t("hardware.simulationToggle")}
          </Button>
          <Button
            className="bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => document.getElementById("register-device")?.scrollIntoView({ behavior: "smooth" })}
          >
            <Cpu className="me-2 size-4" />
            {t("hardware.addDevice")}
          </Button>
        </div>
      </header>

      {simulationMode && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
        >
          {t("hardware.simulationBanner")}
        </div>
      )}

      {rotatedToken && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-center gap-2 font-semibold">
            <Check className="size-4" />
            {t("hardware.rotateTokenSuccess")}
          </div>
          <code className="mt-2 block break-all rounded bg-card p-2.5 text-xs text-foreground">{rotatedToken}</code>
          <p className="mt-2 text-xs">{t("hardware.tokenHint")}</p>
          <Button className="mt-2" size="sm" variant="outline" onClick={() => setRotatedToken(null)}>
            {t("common.close")}
          </Button>
        </div>
      )}

      {devicesQ.isPending && !simulationMode ? (
        <div className="grid min-h-48 place-items-center text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : devicesQ.isError && !simulationMode ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
        >
          <span>{getHardwareErrorMessage(devicesQ.error, t)}</span>
          <Button size="sm" variant="outline" onClick={() => void devicesQ.refetch()}>
            <RotateCcw className="me-1.5 size-3.5" />
            {t("hardware.retry")}
          </Button>
        </div>
      ) : (
        <>
          {devices.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {devices.map((device) => (
                <button
                  key={device.id}
                  onClick={() => selectDevice(device.id)}
                  className={`rounded-xl border p-4 text-start transition hover:border-primary/40 ${
                    active?.id === device.id ? "border-primary/50 bg-accent ring-1 ring-primary/25" : "border-border bg-card"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-foreground">{device.name}</span>
                    <span
                      className={`flex items-center gap-1 text-xs ${
                        device.online ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground"
                      }`}
                    >
                      {device.online ? <Wifi className="size-3.5" /> : <WifiOff className="size-3.5" />}
                      {device.online ? t("hardware.online") : t("hardware.offline")}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {device.deviceId} · {device.facility}
                  </p>
                  <p className="mt-3 text-[11px] text-muted-foreground">
                    {device.lastSeenAt ? `${t("hardware.lastSeen")}: ${formatDate(device.lastSeenAt)}` : t("hardware.neverSeen")}
                  </p>
                </button>
              ))}
            </div>
          ) : !simulationMode ? (
            <div className="rounded-2xl border border-dashed border-border p-10 text-center">
              <Cpu className="mx-auto size-8 text-muted-foreground" />
              <h2 className="mt-3 font-semibold text-foreground">{t("hardware.empty")}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("hardware.emptyHint")}</p>
            </div>
          ) : null}

          <div className="grid gap-5 xl:grid-cols-[1.65fr_1fr]">
            <Esp32Board3D online={Boolean(active?.online) && !simulationMode} simulated={simulationMode} t={t} />

            {/* Live Connection & Diagnostics Panel */}
            <section className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-sm">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-foreground">{t("hardware.diagnosticsTitle")}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      quality === "excellent" || quality === "good"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : quality === "fair" || quality === "poor"
                          ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {getQualityLabel(quality, t)}
                  </span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <dt className="text-muted-foreground">{t("hardware.rssi")}</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {diagnostics.rssi != null ? `${diagnostics.rssi} dBm` : "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <dt className="text-muted-foreground">{t("hardware.ipAddress")}</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {diagnostics.ip ?? "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <dt className="text-muted-foreground">{t("hardware.firmware")}</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {diagnostics.firmware ?? "—"}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-border/80 bg-muted/20 p-3">
                    <dt className="text-muted-foreground">{t("hardware.uptime")}</dt>
                    <dd className="mt-1 font-mono text-sm font-semibold text-foreground">
                      {formatUptime(diagnostics.uptimeSec)}
                    </dd>
                  </div>
                  <div className="col-span-2 rounded-lg border border-border/80 bg-muted/20 p-3">
                    <dt className="flex items-center gap-1.5 text-muted-foreground">
                      <Clock className="size-3.5" />
                      {t("hardware.lastHeartbeat")}
                    </dt>
                    <dd className="mt-1 text-xs font-medium text-foreground">
                      {diagnostics.lastHeartbeatAt ? formatDate(diagnostics.lastHeartbeatAt) : t("hardware.neverSeen")}
                    </dd>
                  </div>
                  <div className="col-span-2 rounded-lg border border-border/80 bg-muted/20 p-3">
                    <dt className="text-muted-foreground">{t("hardware.lastData")}</dt>
                    <dd className="mt-1 text-xs font-medium text-foreground">
                      {latest ? formatDate(latest.timestamp) : t("hardware.waiting")}
                    </dd>
                  </div>
                </dl>
              </div>
              {active && !simulationMode && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={rotateToken.isPending || !canMutate}
                    onClick={() => rotateToken.mutate(active.id)}
                  >
                    {rotateToken.isPending ? (
                      <Loader2 className="me-1.5 size-3.5 animate-spin" />
                    ) : (
                      <KeyRound className="me-1.5 size-3.5" />
                    )}
                    {t("hardware.rotateToken")}
                  </Button>
                  {rotateToken.isError && (
                    <span role="alert" className="text-xs text-destructive">
                      {getHardwareErrorMessage(rotateToken.error, t)}
                    </span>
                  )}
                </div>
              )}
            </section>
          </div>

          {(active || simulationMode) && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map(({ label, value, unit, icon: Icon }) => (
                  <div key={label} className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>{label}</span>
                      <Icon className="size-4 text-gold" />
                    </div>
                    <div className="mt-3 text-2xl font-semibold text-foreground">
                      {value == null
                        ? "—"
                        : typeof value === "number"
                          ? value.toLocaleString(undefined, { maximumFractionDigits: 2 })
                          : value}
                      <span className="ms-1 text-xs font-normal text-muted-foreground">{unit}</span>
                    </div>
                  </div>
                ))}
              </div>

              {missingSensors.length > 0 && !simulationMode && (
                <p
                  role="status"
                  className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100"
                >
                  {t("hardware.missingSensors")}: {missingSensors.join(", ")}
                </p>
              )}

              <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
                <section className="rounded-2xl border border-border bg-card p-5">
                  <div className="flex items-start justify-between">
                    <div>
                      <h2 className="font-semibold text-foreground">{t("hardware.history")}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">{t("hardware.actualReadings")}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {latest ? `${t("hardware.lastSync")}: ${formatDate(latest.timestamp)}` : t("hardware.waiting")}
                    </span>
                  </div>
                  {chartData.length ? (
                    <div className="mt-5 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={chartData} margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                          <XAxis dataKey="time" tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                          <YAxis
                            yAxisId="power"
                            orientation="left"
                            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                            label={{ value: "W", angle: -90, position: "insideLeft", style: { fontSize: 11, fill: "var(--muted-foreground)" } }}
                          />
                          <YAxis
                            yAxisId="temperature"
                            orientation="right"
                            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                            label={{ value: "°C", angle: 90, position: "insideRight", style: { fontSize: 11, fill: "var(--muted-foreground)" } }}
                          />
                          <Tooltip
                            contentStyle={{
                              backgroundColor: "var(--popover)",
                              borderColor: "var(--border)",
                              color: "var(--popover-foreground)",
                              borderRadius: "0.75rem",
                            }}
                          />
                          <Line yAxisId="power" type="monotone" dataKey="power" name={t("hardware.powerW")} stroke="var(--chart-1)" strokeWidth={2} dot={false} connectNulls={false} />
                          <Line yAxisId="temperature" type="monotone" dataKey="temperature" name={t("hardware.temperatureC")} stroke="var(--chart-3)" strokeWidth={2} dot={false} connectNulls={false} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <div className="grid h-52 place-items-center text-center text-sm text-muted-foreground">
                      {t("hardware.noReadings")}
                    </div>
                  )}
                </section>

                <div className="space-y-5">
                  <section className="rounded-2xl border border-border bg-card p-5">
                    <h2 className="font-semibold text-foreground">{t("hardware.timelineTitle")}</h2>
                    {timelineItems.length > 0 ? (
                      <ol className="mt-4 space-y-3">
                        {timelineItems.map((item) => (
                          <li key={item.id} className="flex items-start gap-2.5 text-xs">
                            <span
                              className={`mt-1 size-2 shrink-0 rounded-full ${
                                simulationMode ? "bg-amber-500" : "bg-emerald-500"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-medium text-foreground">{item.label}</p>
                              <p className="text-muted-foreground">
                                {formatDate(item.time)}
                                {item.detail ? ` · ${item.detail}` : ""}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">{t("hardware.timelineEmpty")}</p>
                    )}
                  </section>

                  <section className="rounded-2xl border border-border bg-card p-5">
                    <div className="flex items-center gap-2">
                      <Sparkles className="size-4 text-gold" />
                      <h2 className="font-semibold text-foreground">{t("hardware.insights")}</h2>
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{t("hardware.aiDescription")}</p>
                    <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
                      <li className="flex gap-2">
                        <ChevronRight className="size-4 shrink-0" />
                        {t("hardware.energyAnalysis")}
                      </li>
                      <li className="flex gap-2">
                        <ChevronRight className="size-4 shrink-0" />
                        {t("hardware.anomaly")}
                      </li>
                      <li className="flex gap-2">
                        <ChevronRight className="size-4 shrink-0" />
                        {t("hardware.health")}
                      </li>
                    </ul>
                    <Button
                      className="mt-5 w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      disabled={!active}
                      onClick={openAi}
                    >
                      <Sparkles className="me-2 size-4" />
                      {t("hardware.analyze")}
                    </Button>
                  </section>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <ProvisioningWizard
        facilities={facilities}
        canMutate={canMutate}
        devices={devices}
        onDeviceRegistered={(id) => selectDevice(id)}
        onRefreshDevices={() => devicesQ.refetch()}
        errorMessage={(err) => getHardwareErrorMessage(err, t)}
        t={t}
      />

      {active && !simulationMode && (
        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="mb-3">
            <h2 className="font-semibold text-foreground">{t("hardware.configuration")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{t("hardware.configurationHint")}</p>
          </div>
          <Textarea
            value={configText}
            onChange={(event) => {
              setConfigDraft({ deviceId: active.id, text: event.target.value });
              setConfigValidationError(null);
              setConfigSaved(false);
            }}
            aria-label={t("hardware.configuration")}
            className="min-h-24 font-mono text-xs"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button disabled={saveConfig.isPending || !canMutate} onClick={handleSaveConfig}>
              {saveConfig.isPending ? <Loader2 className="me-2 size-4 animate-spin" /> : null}
              {t("hardware.saveConfiguration")}
            </Button>
            {configSaved && (
              <span role="status" className="text-xs text-emerald-700 dark:text-emerald-400">
                {t("hardware.configSaved")}
              </span>
            )}
            {(configValidationError || saveConfig.isError) && (
              <span role="alert" className="text-xs text-destructive">
                {configValidationError ?? getHardwareErrorMessage(saveConfig.error, t)}
              </span>
            )}
          </div>
        </section>
      )}

      {/* Collapsible ESP32 Firmware API Contract */}
      <section className="rounded-2xl border border-border bg-card p-5">
        <button
          type="button"
          className="flex w-full items-center justify-between gap-2 text-start"
          onClick={() => setShowContract((value) => !value)}
        >
          <span className="flex items-center gap-2 font-semibold text-foreground">
            <Code2 className="size-4 text-gold" />
            {t("hardware.apiContractTitle")}
          </span>
          <ChevronRight className={`size-4 text-muted-foreground transition ${showContract ? "rotate-90" : ""}`} />
        </button>
        <p className="mt-1 text-xs text-muted-foreground">{t("hardware.apiContractHint")}</p>
        {showContract && (
          <pre className="mt-4 overflow-x-auto rounded-xl border border-border bg-muted/40 p-4 font-mono text-xs text-foreground" dir="ltr">
            {`POST /api/v1/devices/data\nAuthorization: Bearer cb_<your-device-token>\nContent-Type: application/json\n\n${API_CONTRACT_NESTED}`}
          </pre>
        )}
      </section>

      <p className="text-xs leading-relaxed text-muted-foreground">{t("hardware.integrityNote")}</p>
    </div>
  );
}
