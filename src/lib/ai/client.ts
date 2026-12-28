import { ApiError, clearDevAuth, encodeDevAuth, getDevAuth, normalizeApiBaseUrl, requestAt } from "../api/client.ts";
import { isShowcaseMode } from "../showcase.ts";

export const AI_API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_AI_API_BASE_URL);

export type AiChatRequest = {
  conversationId?: string;
  message: string;
  attachments?: { name: string; mimeType: string; data: string }[];
  sourceMode?: "company" | "regulatory" | "mixed";
  references?: { id: string; type: "company" | "records" | "report" | "device" }[];
};

export type AiReference = { id: string; type: "company" | "records" | "report" | "device"; name: string; detail: string };

export type AiChatResponse = {
  conversationId: string;
  title: string;
  reply: string;
};

type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

type ConversationDetail = {
  id: string;
  title: string;
  updatedAt?: string;
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    status?: string;
    model?: string | null;
    errorCode?: string | null;
    createdAt: string;
  }>;
};

export const aiService = {
  references: () => requestAt<{ items: AiReference[] }>(AI_API_BASE_URL, "/api/ai/references", { method: "GET" }, "AI_SERVICE_NOT_CONNECTED"),
  conversations: () =>
    requestAt<{ conversations: ConversationSummary[] }>(
      AI_API_BASE_URL,
      "/api/ai/conversations",
      { method: "GET" },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  deleteAllConversations: () =>
    requestAt<{ deletedCount: number }>(
      AI_API_BASE_URL,
      "/api/ai/conversations",
      { method: "DELETE" },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  conversation: (id: string) =>
    requestAt<{ conversation: ConversationDetail }>(
      AI_API_BASE_URL,
      `/api/ai/conversations/${encodeURIComponent(id)}`,
      { method: "GET" },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  deleteConversation: (id: string) =>
    requestAt<void>(
      AI_API_BASE_URL,
      `/api/ai/conversations/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  transcribe: (body: { audio: string; mimeType: string; language?: string }, signal?: AbortSignal) =>
    requestAt<{ text: string }>(
      AI_API_BASE_URL,
      "/api/ai/transcribe",
      {
        method: "POST",
        body,
        timeoutMs: 35_000,
        signal,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  createLiveToken: (
    body: { conversationId?: string; language?: string; voiceName?: string },
    signal?: AbortSignal,
  ) =>
    requestAt<{
      token: string;
      model: string;
      apiVersion: string;
      conversationId: string;
      title: string;
      expireTime: string;
    }>(
      AI_API_BASE_URL,
      "/api/ai/live-token",
      {
        method: "POST",
        body,
        timeoutMs: 20_000,
        signal,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  saveLiveMessage: (
    body: {
      conversationId: string;
      role: "user" | "assistant";
      content: string;
      model?: string;
    },
    signal?: AbortSignal,
  ) =>
    requestAt<{ id: string; conversationId: string; title: string }>(
      AI_API_BASE_URL,
      "/api/ai/live-messages",
      {
        method: "POST",
        body,
        timeoutMs: 15_000,
        signal,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  search: (
    body: {
      conversationId?: string;
      query: string;
      mode: "new_search" | "re_search" | "refine" | "expand_sources";
      constraints?: {
        region?: string;
        timeframe?: string;
        sourceType?: "general" | "official" | "academic";
        excludeOld?: boolean;
        compare?: boolean;
      };
      isArabic?: boolean;
      previousSnapshotId?: string;
      previousSources?: Array<{
        id: string;
        index: number;
        title: string;
        url: string;
        domain: string;
      }>;
      previousSummary?: string;
    },
    signal?: AbortSignal,
  ) =>
    requestAt<{
      conversationId: string;
      title: string;
      userMessageId: string;
      assistantMessageId: string;
      snapshot: import("./search-types.ts").SearchResultSnapshot;
    }>(
      AI_API_BASE_URL,
      "/api/ai/search",
      {
        method: "POST",
        body,
        timeoutMs: 60_000,
        signal,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  chat: (body: AiChatRequest) =>
    requestAt<AiChatResponse>(
      AI_API_BASE_URL,
      "/api/ai/chat",
      {
        method: "POST",
        body: {
          ...(body.conversationId ? { conversationId: body.conversationId } : {}),
          message: body.message,
          ...(body.attachments?.length ? { attachments: body.attachments } : {}),
          ...(body.references?.length ? { references: body.references } : {}),
        },
        timeoutMs: 120_000,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
  chatStream: async (
    body: AiChatRequest,
    signal: AbortSignal,
    onMeta: (data: { conversationId: string; title: string }) => void,
    onDelta: (text: string) => void,
    onDone: () => void,
  ): Promise<AiChatResponse> => {
    if (isShowcaseMode()) throw new ApiError(503, "SHOWCASE_READ_ONLY", "Chat requires a connected backend.");
    const headers = new Headers({ "Content-Type": "application/json", Accept: "text/event-stream" });
    if (process.env.NODE_ENV !== "production") {
      const auth = getDevAuth();
      if (auth) {
        headers.set("Authorization", `Bearer ${encodeDevAuth(auth)}`);
        headers.set("X-Company-ID", auth.companyId);
      }
    }
    let response: Response;
    try {
      response = await fetch(`${AI_API_BASE_URL}/api/ai/chat`, {
        method: "POST",
        headers,
        credentials: "include",
        cache: "no-store",
        signal,
        body: JSON.stringify({
          ...(body.conversationId ? { conversationId: body.conversationId } : {}),
          message: body.message,
          ...(body.attachments?.length ? { attachments: body.attachments } : {}),
          ...(body.references?.length ? { references: body.references } : {}),
        }),
      });
    } catch (error) {
      if (signal.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
      throw new ApiError(0, "NETWORK_ERROR", "Network request failed.");
    }
    if (!response.ok) {
      const data = await response.json().catch(() => null) as { error?: string } | null;
      const code = data?.error ?? "REQUEST_FAILED";
      if (response.status === 401 && typeof window !== "undefined") {
        clearDevAuth();
        window.dispatchEvent(new Event("carbona:session-expired"));
      }
      throw new ApiError(response.status, code, code, data);
    }
    if (!response.body) throw new ApiError(502, "INVALID_RESPONSE", "The service did not return a response stream.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let metadata: { conversationId: string; title: string } | null = null;
    let completed = false;
    const handleFrame = (frame: string) => {
      let event = "message";
      const dataLines: string[] = [];
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith("event:")) event = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
      }
      if (!dataLines.length) return;
      const data = JSON.parse(dataLines.join("\n")) as Record<string, unknown>;
      if (event === "meta" && typeof data.conversationId === "string" && typeof data.title === "string") {
        metadata = { conversationId: data.conversationId, title: data.title };
        onMeta(metadata);
      } else if (event === "delta" && typeof data.text === "string") onDelta(data.text);
      else if (event === "done") { completed = true; onDone(); }
      else if (event === "error") {
        const code = typeof data.error === "string" ? data.error : "AI_UNAVAILABLE";
        throw new ApiError(502, code, code, data);
      }
    };
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.search(/\r?\n\r?\n/);
        while (boundary >= 0) {
          const frame = buffer.slice(0, boundary);
          const delimiterLength = buffer.slice(boundary).startsWith("\r\n") ? 4 : 2;
          buffer = buffer.slice(boundary + delimiterLength);
          handleFrame(frame);
          boundary = buffer.search(/\r?\n\r?\n/);
        }
      }
      buffer += decoder.decode();
      if (buffer.trim()) handleFrame(buffer);
    } finally {
      reader.releaseLock();
    }
    if (signal.aborted) throw new DOMException("Generation cancelled", "AbortError");
    if (!completed || !metadata) throw new ApiError(502, "AI_STREAM_INTERRUPTED", "The AI response stream ended unexpectedly.");
    const finalMetadata = metadata as { conversationId: string; title: string };
    return { conversationId: finalMetadata.conversationId, title: finalMetadata.title, reply: "" };
  },
};
