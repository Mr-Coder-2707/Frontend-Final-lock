import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";
import { GeminiServiceError, streamGeminiReply } from "@/lib/server/gemini";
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
  references: z.array(z.object({ id: z.string().min(1).max(128), type: z.enum(["company", "records", "report", "device"]) })).max(20).optional(),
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

    const { message, conversationId: requestedId, attachments = [], references = [] } = parsed.data;
    if (attachments.some((attachment) => !/^[A-Za-z0-9+/]+={0,2}$/.test(attachment.data))) {
      return Response.json({ error: "INVALID_ATTACHMENT" }, { status: 400 });
    }
    const normalizedAttachments: { name: string; mimeType: string; data: string }[] = [];
    for (const attachment of attachments) {
      const mimeType = normalizeAttachmentMimeType(attachment.name, attachment.mimeType);
      if (!mimeType) return Response.json({ error: "INVALID_ATTACHMENT" }, { status: 400 });
      normalizedAttachments.push({ ...attachment, mimeType });
    }
    const uniqueReferences = [...new Map(references.map((reference) => [`${reference.type}:${reference.id}`, reference])).values()];
    const referenceContext: string[] = [];
    const referenceLabels: string[] = [];
    for (const reference of uniqueReferences) {
      if (reference.type === "company") {
        if (reference.id !== user.companyId) return Response.json({ error: "INVALID_REFERENCE" }, { status: 400 });
        referenceLabels.push(user.company.name);
        referenceContext.push(`Company: ${user.company.name}; industry: ${user.company.industry}; location: ${user.company.location}`);
      } else if (reference.type === "records") {
        if (reference.id !== "company-records") return Response.json({ error: "INVALID_REFERENCE" }, { status: 400 });
        const rows = await db.monthlyRecord.findMany({ where: { companyId: user.companyId }, orderBy: { month: "asc" }, take: 120 });
        if (!rows.length) return Response.json({ error: "INVALID_REFERENCE" }, { status: 400 });
        referenceLabels.push("Emissions data");
        referenceContext.push(`Referenced emissions data:\n${rows.map((r) => `${r.month}: fuel ${r.fuel}, process ${r.process}, electricity ${r.electricity}, transport ${r.transport}, raw materials ${r.rawMaterials}, waste ${r.waste}, energy ${r.energy} MWh, output ${r.output} t`).join("\n")}`);
      } else if (reference.type === "device") {
        const device = await db.device.findFirst({
          where: { id: reference.id, companyId: user.companyId },
          include: { readings: { orderBy: { timestamp: "desc" }, take: 48 } },
        });
        if (!device) return Response.json({ error: "INVALID_REFERENCE" }, { status: 400 });
        referenceLabels.push(device.name);
        referenceContext.push(`Hardware device context (actual stored readings only): name ${device.name}; ID ${device.deviceId}; facility ${device.facility}; device type ${device.deviceType}; status ${device.lastSeenAt && Date.now() - device.lastSeenAt.getTime() <= 120_000 ? "online" : "offline"}; last seen ${device.lastSeenAt?.toISOString() ?? "never"}.\nLatest readings: ${device.readings.length ? device.readings.reverse().map((r) => `${r.timestamp.toISOString()}: voltage ${r.voltage ?? "missing"} V, current ${r.current ?? "missing"} A, power ${r.power ?? "missing"} W, cumulative energy ${r.energyKwh ?? "missing"} kWh, temperature ${r.temperature ?? "missing"} C, humidity ${r.humidity ?? "missing"}%, occupancy ${r.occupancy ?? "missing"}, light ${r.lightLevel ?? "missing"} lx`).join("\n") : "No readings have been received."}\nNo facility-linked official carbon calculation is available from these readings. Do not estimate emissions or invent missing sensors. Interpret only recorded measurements and call out missing data.`);
      } else {
        const report = await db.report.findFirst({ where: { id: reference.id, companyId: user.companyId }, select: { title: true, type: true, periodStart: true, periodEnd: true, content: true } });
        if (!report) return Response.json({ error: "INVALID_REFERENCE" }, { status: 400 });
        referenceLabels.push(report.title);
        referenceContext.push(`Referenced report: ${report.title} (${report.type}, ${report.periodStart} to ${report.periodEnd})\n${report.content}`);
      }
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
        content: [message, normalizedAttachments.length ? `[Attachments: ${normalizedAttachments.map((file) => file.name).join(", ")}]` : "", referenceLabels.length ? `[References: ${referenceLabels.join(", ")}]` : ""].filter(Boolean).join("\n"),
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

      const historyTurns = [
        ...history.reverse().map((entry) => ({
          role: entry.role === "assistant" ? ("assistant" as const) : ("user" as const),
          content: entry.content,
        })),
        { role: "user" as const, content: message },
      ];
      const title = conversation.title === "New conversation" ? message.slice(0, 60) : conversation.title;
      const encoder = new TextEncoder();
      const encodeEvent = (event: string, data: unknown) => encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const responseStream = new ReadableStream<Uint8Array>({
        start(controller) {
          let output = "";
          let persisted = false;
          const send = (event: string, data: unknown) => {
            if (req.signal.aborted) return;
            try { controller.enqueue(encodeEvent(event, data)); } catch { /* browser disconnected */ }
          };
          void (async () => {
            send("meta", { conversationId: conversation.id, title });
            try {
              for await (const chunk of streamGeminiReply({
                history: historyTurns,
                context: [dataContext, ...referenceContext].join("\n\n"),
                attachments: normalizedAttachments,
                signal: req.signal,
              })) {
                output += chunk.text;
                send("delta", { text: chunk.text });
              }
              if (req.signal.aborted) throw new DOMException("Generation cancelled", "AbortError");
              const saved = await db.$transaction(async (tx) => {
                await tx.message.update({ where: { id: userMessage.id }, data: { status: "complete" } });
                const assistant = await tx.message.create({
                  data: { conversationId: conversation.id, role: "assistant", content: output.trim(), model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash", status: "complete" },
                });
                await tx.conversation.update({
                  where: { id: conversation.id },
                  data: { ...(conversation.title === "New conversation" ? { title } : {}), updatedAt: new Date() },
                });
                return assistant;
              });
              persisted = true;
              send("done", { messageId: saved.id });
            } catch (error) {
              const cancelled = req.signal.aborted || (error instanceof Error && error.name === "AbortError");
              const code = cancelled ? "AI_CANCELLED" : error instanceof GeminiServiceError ? error.code : "AI_UNAVAILABLE";
              if (!persisted) {
                await db.$transaction(async (tx) => {
                  await tx.message.update({ where: { id: userMessage.id }, data: { status: "failed", errorCode: code } });
                  if (output) await tx.message.create({
                    data: { conversationId: conversation.id, role: "assistant", content: output, model: process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash", status: "failed", errorCode: code },
                  });
                }).catch((persistError) => console.error("[ai/chat] failed to persist interrupted stream", persistError));
              }
              if (!cancelled) {
                console.error("[ai/chat] Gemini stream failed", { code, providerStatus: error instanceof GeminiServiceError ? error.providerStatus : undefined });
                send("error", { error: code });
              }
            } finally {
              if (!req.signal.aborted) {
                try { controller.close(); } catch { /* browser disconnected */ }
              }
            }
          })();
        },
      });
      return new Response(responseStream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
          "X-Accel-Buffering": "no",
        },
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
