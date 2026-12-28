import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";
import { hashDeviceToken } from "@/lib/hardware/ingestion";
import { handleHardwareDatabaseError } from "@/lib/hardware/api-error";

export async function POST(_req: Request, context: RouteContext<"/api/v1/devices/[id]/rotate-token">) {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    const { id } = await context.params;
    try {
      const existing = await db.device.findFirst({
        where: { id, companyId: user.companyId },
        select: { id: true, deviceId: true },
      });
      if (!existing) return Response.json({ error: "NOT_FOUND" }, { status: 404 });

      const token = `cb_${randomBytes(32).toString("base64url")}`;
      const tokenHash = hashDeviceToken(token);
      await db.device.update({
        where: { id: existing.id },
        data: { tokenHash },
      });

      return Response.json({
        deviceId: existing.deviceId,
        token,
      });
    } catch (error) {
      return handleHardwareDatabaseError(error, "rotate-device-token");
    }
  });
}
