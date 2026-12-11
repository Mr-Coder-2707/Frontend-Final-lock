import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";
import { GeminiServiceError, generateGeminiReply } from "@/lib/server/gemini";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { MAX_ATTACHMENT_COUNT, normalizeAttachmentMimeType } from "@/lib/ai/attachments";

const requestSchema = z.object({
  conversationId: z.string().min(1).max(128).optional(),
  message: z.string().trim().min(1).max(4000),
  // The MIME type is normalized below: browsers report aliases such as
  // `image/jpg` or the Windows CSV type, which are still the same formats.
  attachments: z.array(z.object({
    name: z.string().min(1).max(255),
    mimeType: z.string().max(128),
    data: z.string().min(1).max(7_000_000),
  })).max(MAX_ATTACHMENT_COUNT).optional(),
});

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();
    const payload = await req.json().catch(() => null);
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) {
      return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    const allowed = await consumeRateLimit(`ai-chat:${user.id}`, { limit: 10, windowMs: 60_000 });
    if (!allowed) return Response.json({ error: "AI_RATE_LIMITED" }, { status: 429 });

    const { message, conversationId: requestedId, attachments = [] } = parsed.data;
    if (attachments.some((attachment) => !/^[A-Za-z0-9+/]+={0,2}$/.test(attachment.data))) {
      return Response.json({ error: "INVALID_ATTACHMENT" }, { status: 400 });
    }
    const normalizedAttachments: { name: string; mimeType: string; data: string }[] = [];
    for (const attachment of attachments) {
      const mimeType = normalizeAttachmentMimeType(attachment.name, attachment.mimeType);
      if (!mimeType) return Response.json({ error: "INVALID_ATTACHMENT" }, { status: 400 });
      normalizedAttachments.push({ ...attachment, mimeType });
    }
    let conversation;
    if (requestedId) {
      conversation = await db.conversation.findFirst({ where: { id: requestedId, userId: user.id } });
      if (!conversation) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    } else {
      conversation = await db.conversation.create({
        data: { userId: user.id, title: message.slice(0, 60) },
      });
    }

    const userMessage = await db.message.create({
      data: {
        conversationId: conversation.id,
        role: "user",
        content: normalizedAttachments.length ? `${message}\n[Attachments: ${normalizedAttachments.map((file) => file.name).join(", ")}]` : message,
        status: "pending",
      },
    });

    try {
      const [history, records] = await Promise.all([
        db.message.findMany({
          where: { conversationId: conversation.id, status: "complete" },
          orderBy: { createdAt: "desc" },
          take: 20,
        }),
        db.monthlyRecord.findMany({
          where: { companyId: user.companyId },
          orderBy: { month: "desc" },
          take: 24,
        }),
      ]);

      const dataContext = [
        `Company industry: ${user.company.industry}`,
        `Company location: ${user.company.location}`,
        records.length
          ? `Stored monthly records (up to 24 latest):\n${records
              .reverse()
              .map((r) => `${r.month}: fuel ${r.fuel}, process ${r.process}, electricity ${r.electricity}, transport ${r.transport}, raw materials ${r.rawMaterials}, waste ${r.waste}, energy ${r.energy} MWh, output ${r.output} t`)
              .join("\n")}`
          : "No monthly activity records have been uploaded for this company.",
      ].join("\n");

      const reply = await generateGeminiReply({
        history: [
          ...history.reverse().map((entry) => ({
            role: entry.role === "assistant" ? ("assistant" as const) : ("user" as const),
            content: entry.content,
          })),
          { role: "user", content: message },
        ],
        context: dataContext,
        attachments: normalizedAttachments,
      });

      const assistantMessage = await db.$transaction(async (tx) => {
        await tx.message.update({ where: { id: userMessage.id }, data: { status: "complete" } });
        const created = await tx.message.create({
          data: {
            conversationId: conversation.id,
            role: "assistant",
            content: reply.text,
            model: reply.model,
            status: "complete",
          },
        });
        await tx.conversation.update({
          where: { id: conversation.id },
          data: {
            ...(conversation.title === "New conversation" ? { title: message.slice(0, 60) } : {}),
            updatedAt: new Date(),
          },
        });
        return created;
      });

      return Response.json({
        conversationId: conversation.id,
        title: conversation.title === "New conversation" ? message.slice(0, 60) : conversation.title,
        reply: assistantMessage.content,
      });
    } catch (error) {
      const code = error instanceof GeminiServiceError ? error.code : "AI_UNAVAILABLE";
      await db.message.update({
        where: { id: userMessage.id },
        data: { status: "failed", errorCode: code },
      });
      if (error instanceof GeminiServiceError) {
        console.error("[ai/chat] Gemini request failed", { code, providerStatus: error.providerStatus });
      } else {
        console.error("[ai/chat] request failed", error);
      }
      const status = code === "AI_NOT_CONFIGURED" ? 503 : ["AI_RATE_LIMITED", "AI_QUOTA_EXCEEDED"].includes(code) ? 429 : 502;
      return Response.json({ error: code, conversationId: conversation.id, title: conversation.title }, { status });
    }
  });
}
