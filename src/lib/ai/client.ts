import { ApiError, normalizeApiBaseUrl, requestAt } from "../api/client.ts";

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
  provider: string;
  sources: Array<Record<string, unknown>>;
};

type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

type ConversationDetail = {
  id: string;
  title: string;
  updatedAt: string;
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    createdAt: string;
  }>;
};

export const aiService = {
  conversations: () =>
    requestAt<{ conversations: ConversationSummary[] }>(
      AI_API_BASE_URL,
      "/api/chat/conversations",
      { method: "GET" },
      "AI_SERVICE_NOT_CONNECTED",
    ).then((response) => ({
      conversations: (response as unknown as Array<{ id: string; title: string; created_at: string }>).map((row) => ({
        id: row.id,
        title: row.title,
        updatedAt: row.created_at,
      })),
    })),
  deleteAllConversations: async () => {
    throw new ApiError(501, "NOT_IMPLEMENTED", "Conversation deletion is not supported by the backend");
  },
  conversation: async (_id: string): Promise<{ conversation: ConversationDetail }> => {
    throw new ApiError(501, "NOT_IMPLEMENTED", "Conversation history retrieval is not supported by the backend");
  },
  deleteConversation: async (_id: string): Promise<void> => {
    throw new ApiError(501, "NOT_IMPLEMENTED", "Conversation deletion is not supported by the backend");
  },
  chat: (body: AiChatRequest) =>
    requestAt<{
      conversation_id: string;
      answer: string;
      provider: string;
      sources: Array<Record<string, unknown>>;
    }>(
      AI_API_BASE_URL,
      "/api/chat",
      {
        method: "POST",
        body: {
          question: body.message,
          ...(body.conversationId ? { conversation_id: body.conversationId } : {}),
          source_mode: body.sourceMode ?? "mixed",
        },
        timeoutMs: 120_000,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ).then((data) => ({
      conversationId: data.conversation_id,
      title: body.message.slice(0, 60),
      reply: data.answer,
      provider: data.provider,
      sources: data.sources,
    })),
  agent: (body: { question: string; assessmentId?: string; sourceMode?: "company" | "regulatory" | "mixed" }) =>
    requestAt<{
      answer: string;
      provider: string;
      steps: Array<Record<string, unknown>>;
      sources: Array<Record<string, unknown>>;
    }>(
      AI_API_BASE_URL,
      "/api/agent/run",
      {
        method: "POST",
        body: {
          question: body.question,
          ...(body.assessmentId ? { assessment_id: body.assessmentId } : {}),
          source_mode: body.sourceMode ?? "mixed",
        },
        timeoutMs: 120_000,
      },
      "AI_SERVICE_NOT_CONNECTED",
    ),
};
