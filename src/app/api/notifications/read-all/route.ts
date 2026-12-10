import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";

export async function POST() {
  return withSession(async (user) => {
    await db.notification.updateMany({
      where: { companyId: user.companyId, read: false },
      data: { read: true },
    });
    return Response.json({ ok: true });
  });
}
