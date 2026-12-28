import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { db } from "@/lib/db";
import { withSession } from "@/lib/auth/session";
import { canUseAiAssistant, forbidden } from "@/lib/auth/rbac";
import { consumeRateLimit } from "@/lib/server/rate-limit";
import { readGeminiConfig } from "@/lib/server/gemini";
import {
  buildEffectiveSearchQuery,
  computeSourceDiff,
  extractDomain,
} from "@/lib/ai/search-intent";
import type { SearchSource } from "@/lib/ai/search-types";

const requestSchema = z.object({
  conversationId: z.string().min(1).max(128).optional(),
  query: z.string().trim().min(1).max(1000),
  mode: z.enum(["new_search", "re_search", "refine", "expand_sources"]).default("new_search"),
  constraints: z
    .object({
      region: z.string().max(80).optional(),
      timeframe: z.string().max(80).optional(),
      sourceType: z.enum(["general", "official", "academic"]).optional(),
      excludeOld: z.boolean().optional(),
      compare: z.boolean().optional(),
    })
    .optional(),
  isArabic: z.boolean().optional(),
  previousSnapshotId: z.string().max(128).optional(),
  previousSources: z
    .array(
      z.object({
        id: z.string(),
        index: z.number(),
        title: z.string(),
        url: z.string(),
        domain: z.string(),
      }),
    )
    .max(30)
    .optional(),
  previousSummary: z.string().max(4000).optional(),
});

export async function POST(req: Request) {
  return withSession(async (user) => {
    if (!canUseAiAssistant(user.role)) return forbidden();

    const payload = await req.json().catch(() => null);
    const parsed = requestSchema.safeParse(payload);
    if (!parsed.success) {
      return Response.json({ error: "INVALID_REQUEST" }, { status: 400 });
    }

    const allowed = await consumeRateLimit(`ai-search:${user.id}`, {
      limit: 12,
      windowMs: 60_000,
    });
    if (!allowed) {
      return Response.json({ error: "AI_RATE_LIMITED" }, { status: 429 });
    }

    let config;
    try {
      config = readGeminiConfig();
    } catch {
      return Response.json({ error: "AI_NOT_CONFIGURED" }, { status: 503 });
    }

    const {
      query,
      mode,
      constraints = {},
      isArabic = false,
      previousSnapshotId,
      previousSources = [],
      previousSummary,
    } = parsed.data;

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
        data: { userId: user.id, title: query.slice(0, 60) },
      });
    }

    const effectiveQuery = buildEffectiveSearchQuery(query, constraints);

    const modeGuidance =
      mode === "re_search"
        ? "This is a FRESH re-search on the same topic. Perform a new Google Search, prioritize fresh or additional perspectives/sources not already listed, and include a brief section explaining what is new or changed compared to the previous search."
        : mode === "expand_sources"
          ? "Expand the search to gather deeper evidence and additional distinct authoritative sources beyond the previous results."
          : mode === "refine"
            ? "Apply the updated search constraints strictly while preserving the core topic."
            : "Perform a fresh, thorough Google Search and synthesize verified findings.";

    const constraintsLines: string[] = [];
    if (constraints.region) constraintsLines.push(`- Region focus: ${constraints.region} only.`);
    if (constraints.timeframe) constraintsLines.push(`- Timeframe focus: ${constraints.timeframe}.`);
    if (constraints.sourceType === "official") {
      constraintsLines.push("- Prioritize official government, UN, IEA, IPCC, or regulatory sources.");
    } else if (constraints.sourceType === "academic") {
      constraintsLines.push("- Prioritize peer-reviewed academic journals, research papers, and universities.");
    }
    if (constraints.excludeOld) constraintsLines.push("- Exclude outdated/old sources where newer data exists.");
    if (constraints.compare) constraintsLines.push("- Include a concise Markdown comparison table.");

    const previousContext =
      previousSources.length && (mode === "re_search" || mode === "expand_sources")
        ? `\nPrevious search sources already shown:\n${previousSources
            .map((s) => `[${s.index}] ${s.title} (${s.url})`)
            .join("\n")}${previousSummary ? `\nPrevious summary excerpt:\n${previousSummary.slice(0, 1200)}` : ""}`
        : "";

    const prompt = [
      `Search topic: ${query}`,
      `Effective search query: ${effectiveQuery}`,
      modeGuidance,
      constraintsLines.length ? `Active constraints:\n${constraintsLines.join("\n")}` : "",
      isArabic
        ? "Write the entire response in clear, natural Arabic (RTL friendly) while keeping technical terms (Scope 1/2/3, CO2e, ESG) crisp."
        : "Write the response in clear, concise English.",
      "Format the response cleanly using Markdown:",
      "1. A clear title (### heading).",
      "2. A short 2-3 sentence executive summary.",
      "3. Key findings as concise bullet points with inline numbered citations like [1], [2] matching the grounded search sources.",
      "4. Important facts & figures (or a compact Markdown comparison table if comparing options/standards/regions).",
      "5. Explicitly distinguish verified facts from analysis, and note if sources disagree.",
      "Never invent sources, URLs, publication dates, or figures.",
      previousContext,
    ]
      .filter(Boolean)
      .join("\n\n");

    try {
      const client = new GoogleGenAI({
        apiKey: config.apiKey,
        httpOptions: { timeout: 45_000 },
      });

      const response = await client.models.generateContent({
        model: config.model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          temperature: 0.2,
          maxOutputTokens: Math.max(1024, config.maxOutputTokens),
          tools: [{ googleSearch: {} }],
        },
      });

      const summaryMarkdown = response.text?.trim() ?? "";
      const groundingMeta = response.candidates?.[0]?.groundingMetadata;
      const chunks = groundingMeta?.groundingChunks ?? [];
      const searchQueriesUsed = groundingMeta?.webSearchQueries ?? [];

      // Deduplicate real verified URLs returned by Google Search Grounding
      const seenUrls = new Set<string>();
      const rawSources: SearchSource[] = [];
      for (const chunk of chunks) {
        const uri = chunk.web?.uri?.trim();
        if (!uri || !/^https?:\/\//i.test(uri)) continue;
        const normalizedUrl = uri.toLowerCase();
        if (seenUrls.has(normalizedUrl)) continue;
        seenUrls.add(normalizedUrl);
        const title = chunk.web?.title?.trim() || extractDomain(uri);
        rawSources.push({
          id: `src-${rawSources.length + 1}`,
          index: rawSources.length + 1,
          title,
          url: uri,
          domain: extractDomain(uri),
        });
      }

      const { sources, newSourceCount } = computeSourceDiff(
        mode === "re_search" || mode === "expand_sources" ? previousSources : undefined,
        rawSources,
      );

      if (!summaryMarkdown) {
        return Response.json({ error: "SEARCH_EMPTY" }, { status: 502 });
      }

      const executedAt = new Date().toISOString();
      const snapshotId = `srch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      // Persist both turns in existing Prisma conversation without deleting history
      const userLabel =
        mode === "re_search"
          ? isArabic ? `ابحث مرة تانية: ${query}` : `Search again: ${query}`
          : mode === "expand_sources"
            ? isArabic ? `هات مصادر أكتر: ${query}` : `More sources: ${query}`
            : mode === "refine"
              ? isArabic ? `تحديث البحث: ${query}` : `Refined search: ${query}`
              : query;

      const persistedSourcesFooter = sources.length
        ? `\n\n**${isArabic ? "المصادر" : "Sources"}:**\n${sources.map((s) => `- [${s.index}] [${s.title}](${s.url})`).join("\n")}`
        : "";

      const [savedUser, savedAssistant] = await db.$transaction(async (tx) => {
        const u = await tx.message.create({
          data: {
            conversationId: conversation.id,
            role: "user",
            content: userLabel,
            status: "complete",
          },
        });
        const a = await tx.message.create({
          data: {
            conversationId: conversation.id,
            role: "assistant",
            content: `${summaryMarkdown}${persistedSourcesFooter}`,
            model: config.model,
            status: "complete",
          },
        });
        await tx.conversation.update({
          where: { id: conversation.id },
          data: { updatedAt: new Date() },
        });
        return [u, a];
      });

      return Response.json({
        conversationId: conversation.id,
        title: conversation.title,
        userMessageId: savedUser.id,
        assistantMessageId: savedAssistant.id,
        snapshot: {
          id: snapshotId,
          query,
          effectiveQuery,
          constraints,
          summaryMarkdown,
          sources,
          executedAt,
          mode,
          previousSnapshotId,
          newSourceCount,
          isArabic,
          searchQueriesUsed,
        },
      });
    } catch (error) {
      console.error("[ai/search] Google Search grounding failed", error);
      return Response.json({ error: "SEARCH_FAILED" }, { status: 502 });
    }
  });
}
