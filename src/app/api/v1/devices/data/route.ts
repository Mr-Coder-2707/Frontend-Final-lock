import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { matchesDeviceToken, parseDeviceTelemetryPayload } from "@/lib/hardware/ingestion";
import { handleHardwareDatabaseError } from "@/lib/hardware/api-error";
import { RESERVED_DIAGNOSTICS_KEY, splitStoredDeviceConfig } from "@/lib/hardware/config";

export async function POST(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!/^cb_[A-Za-z0-9_-]{40,60}$/.test(token)) return Response.json({ error: "DEVICE_UNAUTHORIZED" }, { status: 401 });
  const payload = await req.json().catch(() => null);
  const parsed = parseDeviceTelemetryPayload(payload);
  if (!parsed.success) return Response.json({ error: "INVALID_READING" }, { status: 400 });
  const data = parsed.data;
  try {
    const candidates = await db.device.findMany({ where: { deviceId: data.device_id } });
    const device = candidates.find((candidate) => matchesDeviceToken(token, candidate.tokenHash));
    if (!device) return Response.json({ error: "DEVICE_UNAUTHORIZED" }, { status: 401 });
    const timestamp = new Date(data.timestamp);
    if (timestamp.getTime() > Date.now() + 60_000 || timestamp.getTime() < Date.now() - 31 * 24 * 60 * 60_000) {
      return Response.json({ error: "TIMESTAMP_OUT_OF_RANGE" }, { status: 400 });
    }
    if (!await consumeRateLimit(`device-ingest:${device.id}`, { limit: 120, windowMs: 60_000 })) {
      return Response.json({ error: "RATE_LIMITED" }, { status: 429 });
    }

    const nowIso = new Date().toISOString();
    const { userConfig, diagnostics: prevDiagnostics } = splitStoredDeviceConfig(device.config);
    const nextDiagnostics = {
      ...prevDiagnostics,
      ...(data.diagnostics?.rssi !== undefined ? { rssi: data.diagnostics.rssi } : {}),
      ...(data.diagnostics?.ip !== undefined ? { ip: data.diagnostics.ip } : {}),
      ...(data.diagnostics?.firmware !== undefined ? { firmware: data.diagnostics.firmware } : {}),
      ...(data.diagnostics?.uptimeSec !== undefined ? { uptimeSec: data.diagnostics.uptimeSec } : {}),
      lastHeartbeatAt: nowIso,
    };
    const nextConfigString = JSON.stringify({
      ...userConfig,
      [RESERVED_DIAGNOSTICS_KEY]: nextDiagnostics,
    });

    const reading = await db.$transaction(async (tx) => {
      const row = await tx.deviceReading.create({
        data: {
          deviceId: device.id,
          timestamp,
          voltage: data.voltage,
          current: data.current,
          power: data.power,
          energyKwh: data.energy_kwh,
          temperature: data.temperature,
          humidity: data.humidity,
          occupancy: data.occupancy,
          lightLevel: data.light_level,
        },
      });
      await tx.device.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date(), config: nextConfigString },
      });
      return row;
    });
    return Response.json({ accepted: true, readingId: reading.id }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return Response.json({ error: "DUPLICATE_READING" }, { status: 409 });
    }
    return handleHardwareDatabaseError(error, "ingest-reading");
  }
}
