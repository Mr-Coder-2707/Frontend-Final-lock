import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";
import { hashDeviceToken } from "@/lib/hardware/ingestion";
import { handleHardwareDatabaseError } from "@/lib/hardware/api-error";
import {
  DEVICE_OFFLINE_THRESHOLD_MS,
  getConnectionQuality,
  splitStoredDeviceConfig,
} from "@/lib/hardware/config";

const registerSchema = z.object({
  deviceId: z.string().trim().min(2).max(80).regex(/^[A-Za-z0-9._-]+$/),
  name: z.string().trim().min(1).max(100),
  facility: z.string().trim().min(1).max(40),
  deviceType: z.literal("ESP32 Smart Carbon Monitoring Box").default("ESP32 Smart Carbon Monitoring Box"),
});

export async function GET() {
  return withSession(async (user) => {
    try {
      const devices = await db.device.findMany({
        where: { companyId: user.companyId },
        include: { readings: { orderBy: { timestamp: "desc" }, take: 48 } },
        orderBy: { createdAt: "desc" },
      });
      const now = Date.now();
      return Response.json({
        devices: devices.map(({ tokenHash: _secret, readings, config, ...device }) => {
          const online = !!device.lastSeenAt && now - device.lastSeenAt.getTime() <= DEVICE_OFFLINE_THRESHOLD_MS;
          const { userConfig, diagnostics } = splitStoredDeviceConfig(config);
          return {
            ...device,
            config: JSON.stringify(userConfig),
            diagnostics,
            online,
            connectionQuality: getConnectionQuality(online, diagnostics.rssi),
            readings: readings.reverse(),
          };
        }),
      });
    } catch (error) {
      return handleHardwareDatabaseError(error, "list-devices");
    }
  });
}

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    const payload = await req.json().catch(() => null);
    const parsed = registerSchema.safeParse(payload);
    if (!parsed.success) return Response.json({ error: "INVALID_DEVICE" }, { status: 400 });
    const facilities = user.company.facilityNumbers;
    if (!facilities.includes(parsed.data.facility)) return Response.json({ error: "FACILITY_NOT_OWNED" }, { status: 403 });
    const token = `cb_${randomBytes(32).toString("base64url")}`;
    const tokenHash = hashDeviceToken(token);
    try {
      const device = await db.device.create({ data: { ...parsed.data, companyId: user.companyId, tokenHash } });
      return Response.json({ device: { id: device.id, deviceId: device.deviceId, name: device.name, facility: device.facility }, token }, { status: 201 });
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
        return Response.json({ error: "DEVICE_ID_EXISTS" }, { status: 409 });
      }
      return handleHardwareDatabaseError(error, "register-device");
    }
  });
}
