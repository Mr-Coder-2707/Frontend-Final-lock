import { normalizeApiBaseUrl, requestAt } from "../api/client.ts";

export const AI_API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_AI_API_BASE_URL);

export type AiChatRequest = {
  conversationId?: string;
  message: string;
  attachments?: { name: string; mimeType: string; data: string }[];
  sourceMode?: "company" | "regulatory" | "mixed";
};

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
        },
        timeoutMs: 120_000,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
};
