import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canMutateOperationalData, forbidden } from "@/lib/auth/rbac";

export async function POST() {
  return withSession(async (user) => {
    if (!canMutateOperationalData(user.role)) return forbidden();
    await db.notification.updateMany({
      where: { companyId: user.companyId, read: false },
      data: { read: true },
    });
    return Response.json({ ok: true });
  });
}
