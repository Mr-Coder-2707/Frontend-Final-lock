import { z } from "zod";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";
import { GeminiServiceError, transcribeAudioWithGemini } from "@/lib/server/gemini";
import { consumeRateLimit } from "@/lib/server/rate-limit";

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/aac",
]);

const requestSchema = z.object({
  audio: z.string().min(1).max(14_000_000),
  mimeType: z.string().min(1).max(128),
  language: z.enum(["auto", "ar-EG", "ar-SA", "en-US", "en-GB"]).optional(),
});

function normalizeAudioMimeType(raw: string): string | null {
  const base = raw.split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_AUDIO_MIME_TYPES.has(base)) return null;
  return base === "audio/mp3" ? "audio/mpeg" : base === "audio/x-wav" ? "audio/wav" : base;
}

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();

    const payload = await req.json().catch(() => null);
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) {
      return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    const allowed = await consumeRateLimit(`ai-transcribe:${user.id}`, {
      limit: 20,
      windowMs: 60_000,
    });
    if (!allowed) {
      return Response.json({ error: "AI_RATE_LIMITED" }, { status: 429 });
    }

    const mimeType = normalizeAudioMimeType(parsed.data.mimeType);
    if (!mimeType) {
      return Response.json({ error: "INVALID_AUDIO_FORMAT" }, { status: 400 });
    }

    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(parsed.data.audio)) {
      return Response.json({ error: "INVALID_AUDIO_DATA" }, { status: 400 });
    }

    try {
      const result = await transcribeAudioWithGemini({
        audioBase64: parsed.data.audio,
        mimeType,
        language: parsed.data.language,
      });
      return Response.json({ text: result.text });
    } catch (error) {
      const code = error instanceof GeminiServiceError ? error.code : "AI_UNAVAILABLE";
      console.error("[ai/transcribe] Gemini transcription failed", {
        code,
        providerStatus: error instanceof GeminiServiceError ? error.providerStatus : undefined,
      });
      const status =
        code === "AI_NOT_CONFIGURED"
          ? 503
          : code === "AI_RATE_LIMITED" || code === "AI_QUOTA_EXCEEDED"
            ? 429
            : 502;
      return Response.json({ error: code }, { status });
    }
  });
}
