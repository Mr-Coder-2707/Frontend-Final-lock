import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const nonnegative = z.number().finite().nonnegative();

const measurementsSchema = z.object({
  voltage: nonnegative.optional(),
  current: nonnegative.optional(),
  power: nonnegative.optional(),
  energy_kwh: nonnegative.optional(),
  energyKwh: nonnegative.optional(),
  temperature: z.number().finite().min(-80).max(100).optional(),
  humidity: z.number().finite().min(0).max(100).optional(),
  occupancy: z.boolean().optional(),
  light_level: nonnegative.optional(),
  lightLevel: nonnegative.optional(),
});

const diagnosticsSchema = z.object({
  rssi: z.number().finite().min(-120).max(0).optional(),
  ip: z.string().trim().max(45).optional(),
  firmware: z.string().trim().max(40).optional(),
  uptime_sec: z.number().int().nonnegative().optional(),
  uptimeSec: z.number().int().nonnegative().optional(),
});

export type NormalizedReading = {
  device_id: string;
  timestamp: string;
  voltage?: number;
  current?: number;
  power?: number;
  energy_kwh?: number;
  temperature?: number;
  humidity?: number;
  occupancy?: boolean;
  light_level?: number;
  diagnostics?: {
    rssi?: number;
    ip?: string;
    firmware?: string;
    uptimeSec?: number;
  };
};

export const deviceReadingSchema = z
  .object({
    device_id: z.string().trim().min(2).max(80),
    timestamp: z.string().datetime({ offset: true }),
    voltage: nonnegative.optional(),
    current: nonnegative.optional(),
    power: nonnegative.optional(),
    energy_kwh: nonnegative.optional(),
    temperature: z.number().finite().min(-80).max(100).optional(),
    humidity: z.number().finite().min(0).max(100).optional(),
    occupancy: z.boolean().optional(),
    light_level: nonnegative.optional(),
    diagnostics: diagnosticsSchema.optional(),
  })
  .refine(
    (value) =>
      Object.keys(value).some(
        (key) => key !== "device_id" && key !== "timestamp" && key !== "diagnostics",
      ),
    { message: "at least one measurement is required" },
  );

const nestedReadingSchema = z.object({
  deviceId: z.string().trim().min(2).max(80),
  timestamp: z.string().datetime({ offset: true }),
  readings: measurementsSchema.refine(
    (value) => Object.values(value).some((v) => v !== undefined),
    { message: "at least one measurement is required" },
  ),
  diagnostics: diagnosticsSchema.optional(),
});

/**
 * Accepts both the existing flat ESP32 payload (`device_id`, `energy_kwh`, `light_level`)
 * and the nested `readings` format (`deviceId`, `readings: { ... }`), normalizing into a
 * single canonical shape for storage in `DeviceReading`.
 */
export function parseDeviceTelemetryPayload(
  payload: unknown,
): { success: true; data: NormalizedReading } | { success: false } {
  const flat = deviceReadingSchema.safeParse(payload);
  if (flat.success) {
    const diag = flat.data.diagnostics;
    return {
      success: true,
      data: {
        device_id: flat.data.device_id,
        timestamp: flat.data.timestamp,
        voltage: flat.data.voltage,
        current: flat.data.current,
        power: flat.data.power,
        energy_kwh: flat.data.energy_kwh,
        temperature: flat.data.temperature,
        humidity: flat.data.humidity,
        occupancy: flat.data.occupancy,
        light_level: flat.data.light_level,
        diagnostics: diag
          ? {
              rssi: diag.rssi,
              ip: diag.ip,
              firmware: diag.firmware,
              uptimeSec: diag.uptimeSec ?? diag.uptime_sec,
            }
          : undefined,
      },
    };
  }

  const nested = nestedReadingSchema.safeParse(payload);
  if (nested.success) {
    const r = nested.data.readings;
    const diag = nested.data.diagnostics;
    return {
      success: true,
      data: {
        device_id: nested.data.deviceId,
        timestamp: nested.data.timestamp,
        voltage: r.voltage,
        current: r.current,
        power: r.power,
        energy_kwh: r.energy_kwh ?? r.energyKwh,
        temperature: r.temperature,
        humidity: r.humidity,
        occupancy: r.occupancy,
        light_level: r.light_level ?? r.lightLevel,
        diagnostics: diag
          ? {
              rssi: diag.rssi,
              ip: diag.ip,
              firmware: diag.firmware,
              uptimeSec: diag.uptimeSec ?? diag.uptime_sec,
            }
          : undefined,
      },
    };
  }

  return { success: false };
}

export function hashDeviceToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function matchesDeviceToken(token: string, expectedHash: string): boolean {
  const supplied = Buffer.from(hashDeviceToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
