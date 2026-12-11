import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const { id } = await params;
    const conversation = await db.conversation.findFirst({
      where: { id, userId: user.id },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    return Response.json({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        messages: conversation.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          status: m.status,
          model: m.model,
          errorCode: m.errorCode,
          createdAt: m.createdAt.toISOString(),
        })),
      },
    });
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const { id } = await params;
    const deleted = await db.conversation.deleteMany({ where: { id, userId: user.id } });
    if (!deleted.count) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    return new Response(null, { status: 204 });
  });
}
