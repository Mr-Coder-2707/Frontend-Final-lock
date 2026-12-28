import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";

const requestSchema = z.object({
  conversationId: z.string().min(1).max(128),
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(8000),
  model: z.string().min(1).max(128).optional(),
});

/**
 * Persists finalized real transcripts from a Gemini Live API voice session
 * into the existing Prisma Conversation & Message tables so Voice and Text
 * histories stay 100% synchronized.
 */
export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();

    const payload = await req.json().catch(() => null);
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) {
      return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    const { conversationId, role, content, model } = parsed.data;
    const conversation = await db.conversation.findFirst({
      where: { id: conversationId, userId: user.id },
    });
    if (!conversation) {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }

    const shouldRetitle =
      role === "user" &&
      (conversation.title === "Voice conversation" || conversation.title === "New conversation");
    const nextTitle = shouldRetitle ? content.slice(0, 60) : conversation.title;

    const saved = await db.$transaction(async (tx) => {
      const message = await tx.message.create({
        data: {
          conversationId: conversation.id,
          role,
          content,
          model: role === "assistant" ? model ?? process.env.GEMINI_LIVE_MODEL?.trim() ?? "gemini-4-live" : null,
          status: "complete",
        },
      });
      await tx.conversation.update({
        where: { id: conversation.id },
        data: {
          ...(shouldRetitle ? { title: nextTitle } : {}),
          updatedAt: new Date(),
        },
      });
      return message;
    });

    return Response.json({
      id: saved.id,
      conversationId: conversation.id,
      title: nextTitle,
    });
  });
}
