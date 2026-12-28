import { z } from "zod";

export const MAX_DEVICE_CONFIG_KEYS = 30;
export const MAX_DEVICE_CONFIG_KEY_LENGTH = 80;
export const MAX_DEVICE_CONFIG_STRING_LENGTH = 500;
export const DEVICE_OFFLINE_THRESHOLD_MS = 120_000;
export const RESERVED_DIAGNOSTICS_KEY = "_meta";

export type DeviceConfigValue = string | number | boolean;
export type DeviceConfig = Record<string, DeviceConfigValue>;

export type DeviceDiagnostics = {
  rssi?: number | null;
  ip?: string | null;
  firmware?: string | null;
  uptimeSec?: number | null;
  lastHeartbeatAt?: string | null;
};

export type ConnectionQuality = "excellent" | "good" | "fair" | "poor" | "offline";

export const deviceConfigValueSchema = z.union([
  z.string().max(MAX_DEVICE_CONFIG_STRING_LENGTH),
  z.number().finite(),
  z.boolean(),
]);

export const deviceConfigSchema = z
  .record(z.string().max(MAX_DEVICE_CONFIG_KEY_LENGTH), deviceConfigValueSchema)
  .refine((value) => Object.keys(value).length <= MAX_DEVICE_CONFIG_KEYS, {
    message: `Configuration cannot contain more than ${MAX_DEVICE_CONFIG_KEYS} keys.`,
  });

export type ConfigParseError =
  | "INVALID_JSON"
  | "INVALID_CONFIG_OBJECT"
  | "TOO_MANY_KEYS"
  | "INVALID_CONFIG_VALUE";

export type ConfigParseResult =
  | { ok: true; value: DeviceConfig }
  | { ok: false; error: ConfigParseError };

export function parseDeviceConfigText(raw: string): ConfigParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: "INVALID_JSON" };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "INVALID_CONFIG_OBJECT" };
  }

  const sanitized: Record<string, unknown> = { ...(parsed as Record<string, unknown>) };
  delete sanitized[RESERVED_DIAGNOSTICS_KEY];

  const keys = Object.keys(sanitized);
  if (keys.length > MAX_DEVICE_CONFIG_KEYS) {
    return { ok: false, error: "TOO_MANY_KEYS" };
  }

  const result = deviceConfigSchema.safeParse(sanitized);
  if (!result.success) {
    return { ok: false, error: "INVALID_CONFIG_VALUE" };
  }

  return { ok: true, value: result.data };
}

export function splitStoredDeviceConfig(raw: string | null | undefined): {
  userConfig: Record<string, unknown>;
  diagnostics: DeviceDiagnostics;
} {
  if (!raw || !raw.trim()) {
    return { userConfig: {}, diagnostics: {} };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      const meta = record[RESERVED_DIAGNOSTICS_KEY];
      const userConfig: Record<string, unknown> = { ...record };
      delete userConfig[RESERVED_DIAGNOSTICS_KEY];
      const diagnostics: DeviceDiagnostics =
        meta !== null && typeof meta === "object" && !Array.isArray(meta)
          ? (meta as DeviceDiagnostics)
          : {};
      return { userConfig, diagnostics };
    }
  } catch {
    // Fall back safely for malformed stored configuration.
  }
  return { userConfig: {}, diagnostics: {} };
}

export function formatDeviceConfig(raw: string | null | undefined): string {
  const { userConfig } = splitStoredDeviceConfig(raw);
  return JSON.stringify(userConfig, null, 2);
}

export function resolveInitialFacility(
  current: string,
  facilities: readonly string[],
  hasUserSelected: boolean,
): string {
  if (facilities.length === 0) return "";
  if (hasUserSelected && facilities.includes(current)) return current;
  if (!current || !facilities.includes(current)) return facilities[0];
  return current;
}

export function getConnectionQuality(
  online: boolean,
  rssi?: number | null,
): ConnectionQuality {
  if (!online) return "offline";
  if (typeof rssi !== "number" || !Number.isFinite(rssi)) return "good";
  if (rssi >= -55) return "excellent";
  if (rssi >= -67) return "good";
  if (rssi >= -78) return "fair";
  return "poor";
}

export function formatUptime(seconds?: number | null): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return "—";
  const s = Math.floor(seconds);
  const days = Math.floor(s / 86_400);
  const hours = Math.floor((s % 86_400) / 3_600);
  const mins = Math.floor((s % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${s % 60}s`;
}

export type HardwareErrorKind =
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "db_unavailable"
  | "schema_outdated"
  | "server"
  | "network"
  | "unknown";

export function classifyDeviceApiError(error: unknown): HardwareErrorKind {
  if (error && typeof error === "object") {
    const record = error as { status?: unknown; code?: unknown; name?: unknown };
    const status = typeof record.status === "number" ? record.status : undefined;
    const code = typeof record.code === "string" ? record.code : "";

    if (code === "DATABASE_SCHEMA_OUTDATED") return "schema_outdated";
    if (code === "DATABASE_UNAVAILABLE" || code === "SERVICE_NOT_CONFIGURED") return "db_unavailable";
    if (code === "NETWORK_ERROR" || code === "REQUEST_TIMEOUT") return "network";

    if (status === 401) return "unauthorized";
    if (status === 403) return "forbidden";
    if (status === 404) return "not_found";
    if (status === 503) return "db_unavailable";
    if (status === 0) return "network";
    if (status !== undefined && status >= 500) return "server";

    if (record.name === "TypeError") return "network";
  }

  return "unknown";
}
