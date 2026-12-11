import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";

export async function GET() {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const conversations = await db.conversation.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
    return Response.json({
      conversations: conversations.map((c) => ({
        id: c.id,
        title: c.title,
        updatedAt: c.updatedAt.toISOString(),
      })),
    });
  });
}

export async function POST() {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const created = await db.conversation.create({
      data: { userId: user.id, title: "New conversation" },
    });
    return Response.json({ conversationId: created.id, title: created.title });
  });
}

export async function DELETE() {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const deleted = await db.conversation.deleteMany({ where: { userId: user.id } });
    return Response.json({ deletedCount: deleted.count });
  });
}
