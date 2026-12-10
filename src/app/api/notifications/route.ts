import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";

export async function GET() {
  return withSession(async (user) => {
    const notifications = await db.notification.findMany({
      where: { companyId: user.companyId },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return Response.json({
      notifications: notifications.map((n) => ({
        id: n.id,
        title: n.title,
        body: n.body,
        read: n.read,
        createdAt: n.createdAt.toISOString(),
      })),
      unread: notifications.filter((n) => !n.read).length,
    });
  });
}
