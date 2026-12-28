import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";
import {
  deviceConfigSchema,
  RESERVED_DIAGNOSTICS_KEY,
  splitStoredDeviceConfig,
} from "@/lib/hardware/config";
import { handleHardwareDatabaseError } from "@/lib/hardware/api-error";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  facility: z.string().trim().min(1).max(40).optional(),
  config: deviceConfigSchema.optional(),
}).refine((value) => Object.keys(value).length > 0);

export async function PATCH(req: Request, context: RouteContext<"/api/v1/devices/[id]">) {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    const { id } = await context.params;
    const payload = await req.json().catch(() => null);
    const parsed = updateSchema.safeParse(payload);
    if (!parsed.success) return Response.json({ error: "INVALID_DEVICE_CONFIGURATION" }, { status: 400 });
    if (parsed.data.facility && !user.company.facilityNumbers.includes(parsed.data.facility)) {
      return Response.json({ error: "FACILITY_NOT_OWNED" }, { status: 403 });
    }
    try {
      const existing = await db.device.findFirst({ where: { id, companyId: user.companyId }, select: { id: true, config: true } });
      if (!existing) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

      let nextConfigString: string | undefined;
      if (parsed.data.config !== undefined) {
        const { diagnostics } = splitStoredDeviceConfig(existing.config);
        const sanitizedUserConfig: Record<string, unknown> = { ...parsed.data.config };
        delete sanitizedUserConfig[RESERVED_DIAGNOSTICS_KEY];
        // Replace user keys completely so removed keys are deleted, while preserving device-reported _meta diagnostics.
        const toStore = Object.keys(diagnostics).length > 0
          ? { ...sanitizedUserConfig, [RESERVED_DIAGNOSTICS_KEY]: diagnostics }
          : sanitizedUserConfig;
        nextConfigString = JSON.stringify(toStore);
      }

      const device = await db.device.update({
        where: { id: existing.id },
        data: {
          ...(parsed.data.name ? { name: parsed.data.name } : {}),
          ...(parsed.data.facility ? { facility: parsed.data.facility } : {}),
          ...(nextConfigString !== undefined ? { config: nextConfigString } : {}),
        },
        select: { id: true, deviceId: true, name: true, facility: true, config: true },
      });
      const { userConfig } = splitStoredDeviceConfig(device.config);
      return Response.json({ device: { ...device, config: userConfig } });
    } catch (error) {
      return handleHardwareDatabaseError(error, "update-device");
    }
  });
}
