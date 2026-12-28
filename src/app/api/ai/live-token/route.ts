import { GoogleGenAI, Modality } from "@google/genai";
import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { buildCarbonaIdentityContext } from "@/lib/server/carbona-identity";

const requestSchema = z.object({
  conversationId: z.string().min(1).max(128).optional(),
  language: z.enum(["auto", "ar-EG", "ar-SA", "en-US", "en-GB"]).optional(),
  voiceName: z.string().min(1).max(64).optional(),
});

const DEFAULT_LIVE_MODEL = "gemini-4-live";
const ALLOWED_PRESET_VOICES = new Set([
  "Aoede",
  "Charon",
  "Fenrir",
  "Kore",
  "Puck",
  "Leda",
  "Orus",
  "Zephyr",
]);

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return Response.json({ error: "AI_NOT_CONFIGURED" }, { status: 503 });
    }

    const payload = await req.json().catch(() => ({}));
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) {
      return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    const allowed = await consumeRateLimit(`ai-live-token:${user.id}`, {
      limit: 10,
      windowMs: 60_000,
    });
    if (!allowed) {
      return Response.json({ error: "AI_RATE_LIMITED" }, { status: 429 });
    }

    const model = process.env.GEMINI_LIVE_MODEL?.trim() || DEFAULT_LIVE_MODEL;
    const voiceName =
      parsed.data.voiceName && ALLOWED_PRESET_VOICES.has(parsed.data.voiceName)
        ? parsed.data.voiceName
        : "Aoede";

    let conversation;
    if (parsed.data.conversationId) {
      conversation = await db.conversation.findFirst({
        where: { id: parsed.data.conversationId, userId: user.id },
      });
      if (!conversation) {
        return Response.json({ error: "NOT_FOUND" }, { status: 404 });
      }
    } else {
      conversation = await db.conversation.create({
        data: { userId: user.id, title: "Voice conversation" },
      });
    }

    const [history, records] = await Promise.all([
      db.message.findMany({
        where: { conversationId: conversation.id, status: "complete" },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      db.monthlyRecord.findMany({
        where: { companyId: user.companyId },
        orderBy: { month: "desc" },
        take: 24,
      }),
    ]);

    const languageInstruction =
      parsed.data.language === "ar-EG"
        ? "Speak naturally in Egyptian Arabic while keeping technical terms (Scope 1, Scope 2, Scope 3, CO2e, kWh, MWh, CARBONA) clear."
        : parsed.data.language === "ar-SA"
          ? "Speak naturally in clear Modern Standard Arabic while keeping technical terms clear."
          : parsed.data.language === "en-US" || parsed.data.language === "en-GB"
            ? "Speak naturally and concisely in English."
            : "Match the user's spoken language automatically (Egyptian Arabic, Modern Standard Arabic, or English).";

    const dataContext = [
      `Company industry: ${user.company.industry}`,
      `Company location: ${user.company.location}`,
      records.length
        ? `Stored monthly records (up to 24 latest):\n${records
            .reverse()
            .map(
              (r) =>
                `${r.month}: fuel ${r.fuel}, process ${r.process}, electricity ${r.electricity}, transport ${r.transport}, raw materials ${r.rawMaterials}, waste ${r.waste}, energy ${r.energy} MWh, output ${r.output} t`,
            )
            .join("\n")}`
        : "No monthly activity records have been uploaded for this company.",
    ].join("\n");

    const historyContext = history.length
      ? `\n\nRecent conversation context:\n${history
          .reverse()
          .map((m) => `${m.role === "assistant" ? "Assistant" : "User"}: ${m.content.slice(0, 400)}`)
          .join("\n")}`
      : "";

    const systemInstruction = [
      "You are CARBONA's real-time voice carbon accounting assistant.",
      "Keep spoken replies concise, natural, warm, and conversational (avoid raw Markdown symbols, code blocks, or JSON).",
      languageInstruction,
      "Use the authorized company data context below only for company-specific facts.",
      "Never invent or infer company measurements, records, or regulatory obligations.",
      "If the context does not contain the requested information, say so clearly.",
      buildCarbonaIdentityContext({ mode: "voice" }),
      `Authorized company data context:\n${dataContext}${historyContext}`,
    ].join("\n\n");

    const now = Date.now();
    const expireTime = new Date(now + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(now + 2 * 60 * 1000).toISOString();

    try {
      // Ephemeral tokens for Live API WebSockets require apiVersion: "v1beta"
      const client = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1beta" },
      });

      const authToken = await client.authTokens.create({
        config: {
          uses: 1,
          expireTime,
          newSessionExpireTime,
          liveConnectConstraints: {
            model: `models/${model}`,
            config: {
              responseModalities: [Modality.AUDIO],
              systemInstruction: {
                parts: [{ text: systemInstruction }],
              },
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
          },
        },
      });

      if (!authToken?.name) {
        return Response.json({ error: "AI_UNAVAILABLE" }, { status: 502 });
      }

      return Response.json({
        token: authToken.name,
        model: `models/${model}`,
        apiVersion: "v1beta",
        conversationId: conversation.id,
        title: conversation.title,
        expireTime,
      });
    } catch (error) {
      console.error("[ai/live-token] failed to mint ephemeral token", error);
      return Response.json({ error: "AI_UNAVAILABLE" }, { status: 502 });
    }
  });
}
