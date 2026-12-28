"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent as ReactDragEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  AtSign,
  AudioLines,
  Calculator,
  Database,
  BarChart3,
  Camera,
  ClipboardList,
  Copy,
  Cpu,
  CreditCard,
  Ellipsis,
  Factory,
  FileText,
  History,
  Images,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  MessageSquare,
  Paperclip,
  Search,
  Settings,
  ShieldCheck,
  Square,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  SendHorizonal,
  Share2,
  Trash2,
  ThumbsDown,
  ThumbsUp,
  RotateCcw,
  UploadCloud,
  X,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { useGeminiLive } from "@/hooks/use-gemini-live";
import { aiService, type AiChatRequest, type AiReference } from "@/lib/ai/client";
import { AiMessageContent } from "@/components/app/ai-message-content";
import { SearchResultsCard } from "@/components/app/search-results-card";
import { VoiceChatView } from "@/components/app/voice-chat-view";
import { detectSearchIntent } from "@/lib/ai/search-intent";
import type { SearchConstraints, SearchResultSnapshot } from "@/lib/ai/search-types";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Link, navigate } from "@/lib/router";
import { useSession } from "@/store/session";
import { Logo } from "@/components/shared/logo";
import {
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENT_COUNT,
  attachmentKey,
  formatAttachmentSize,
  inspectAttachmentFile,
  normalizeAttachmentMimeType,
  type AttachmentKind,
} from "@/lib/ai/attachments";
import type { AiMessage } from "@/lib/api/types";

type StreamStatus = "preparing" | "streaming" | "completed" | "error" | "cancelled";
type ChatUiMessage = AiMessage & { streamingStatus?: StreamStatus };

const APP_SHORTCUTS = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { key: "records", href: "/records", icon: Database },
  { key: "production", href: "/production", icon: BarChart3 },
  { key: "reports", href: "/reports", icon: ClipboardList },
  { key: "ai", href: "/ai-assistant", icon: MessageSquare },
] as const;

const MORE_SHORTCUTS = [
  { key: "admin", href: "/admin/employees", icon: ShieldCheck, adminOnly: true },
  { key: "hardware", href: "/hardware-connect", icon: Cpu, adminOnly: false },
  { key: "subscription", href: "/subscription", icon: CreditCard, adminOnly: false },
  { key: "settings", href: "/settings", icon: Settings, adminOnly: false },
] as const;

const TASK_ICONS = [
  Calculator,
  BarChart3,
  FileText,
  Zap,
  ShieldCheck,
  Factory,
] as const;

/** One attachment pill: image files get a real thumbnail so the attached
 *  files are distinguishable at a glance, documents get a file glyph. */
function AttachmentChip({
  file,
  removeLabel,
  kindLabel,
  onRemove,
}: {
  file: File;
  removeLabel: string;
  kindLabel: string;
  onRemove: () => void;
}) {
  const kind: AttachmentKind = (normalizeAttachmentMimeType(file.name, file.type) ?? "text/plain").startsWith("image/")
    ? "image"
    : "document";
  const imageRef = useRef<HTMLImageElement>(null);

  // The preview is assigned through the DOM so the blob URL is created and
  // revoked around the actual element, without extra render passes.
  useEffect(() => {
    if (kind !== "image" || !imageRef.current) return;
    const url = URL.createObjectURL(file);
    imageRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, kind]);

  return (
    <div className="flex max-w-64 items-center gap-2 rounded-xl border bg-background/80 p-1.5 text-xs text-foreground shadow-sm">
      <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
        {kind === "image" ? (
          <img ref={imageRef} alt="" className="size-full object-cover" />
        ) : (
          <FileText className="size-4" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{file.name}</span>
        <span className="block truncate text-[10px] text-muted-foreground">
          {kindLabel} · {formatAttachmentSize(file.size)}
        </span>
      </span>
      <button
        type="button"
        className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        aria-label={`${removeLabel}: ${file.name}`}
        onClick={onRemove}
      >
        <X className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function AiAssistantPage() {
  const { t, lang, dir, formatDate } = useI18n();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const user = useSession((state) => state.user);
  const moreShortcuts = MORE_SHORTCUTS.filter(
    (item) => !item.adminOnly || user?.role === "COMPANY_ADMIN" || user?.role === "MANAGER",
  );

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatUiMessage[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [references, setReferences] = useState<AiReference[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [mentionQuery, setMentionQuery] = useState("");
  const [mentionIndex, setMentionIndex] = useState(0);
  const [messageReactions, setMessageReactions] = useState<Record<string, "up" | "down" | undefined>>({});
  const [chatError, setChatError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySidebarVisible, setHistorySidebarVisible] = useState(true);
  const [historyQuery, setHistoryQuery] = useState("");
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [voiceMode, setVoiceMode] = useState(false);
  const [searchHistory, setSearchHistory] = useState<SearchResultSnapshot[]>([]);
  const [activeSearchIndex, setActiveSearchIndex] = useState(-1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const voiceModeRef = useRef(false);
  const hardwareContextApplied = useRef(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const mentionMenuRef = useRef<HTMLDivElement>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const streamMessageIdRef = useRef<string | null>(null);
  const shouldAutoScrollRef = useRef(true);
  const dragDepthRef = useRef(0);

  function setSidebarVisible(visible: boolean) {
    setHistorySidebarVisible(visible);
    window.dispatchEvent(new CustomEvent("ai-sidebar-visibility", { detail: { visible } }));
  }

  useEffect(() => {
    const onShowSidebar = () => setSidebarVisible(true);
    const onNewChat = () => newChat();
    window.addEventListener("ai-sidebar-request-show", onShowSidebar);
    window.addEventListener("ai-new-chat-request", onNewChat);
    return () => {
      window.removeEventListener("ai-sidebar-request-show", onShowSidebar);
      window.removeEventListener("ai-new-chat-request", onNewChat);
    };
  }, []);

  const conversationsQ = useQuery({
    queryKey: ["ai-conversations"],
    queryFn: aiService.conversations,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const conversations = conversationsQ.data?.conversations ?? [];
  const filteredConversations = historyQuery.trim()
    ? conversations.filter((conversation) =>
        conversation.title.toLocaleLowerCase().includes(historyQuery.trim().toLocaleLowerCase()),
      )
    : conversations;
  const referencesQ = useQuery({ queryKey: ["ai-references"], queryFn: aiService.references, enabled: mentionOpen, staleTime: 30_000 });
  const filteredReferences = (referencesQ.data?.items ?? []).filter((item) => `${item.name} ${item.detail} ${item.type}`.toLocaleLowerCase().includes(mentionQuery.toLocaleLowerCase()));

  useEffect(() => {
    if (hardwareContextApplied.current || !referencesQ.data) return;
    const deviceId = window.sessionStorage.getItem("carbona:hardware-device");
    if (!deviceId) return;
    const device = referencesQ.data.items.find((item) => item.type === "device" && item.id === deviceId);
    if (device) {
      window.setTimeout(() => {
        setReferences((current) => current.some((item) => item.id === device.id && item.type === "device") ? current : [...current, device]);
        setInput(`Analyze the actual readings for ${device.name}. Describe energy patterns, potential anomalies, environmental correlations, missing measurements, and practical efficiency recommendations. Do not estimate carbon emissions without an approved facility emission factor.`);
      }, 0);
    }
    window.sessionStorage.removeItem("carbona:hardware-device");
    hardwareContextApplied.current = true;
  }, [referencesQ.data]);

  useEffect(() => {
    if (!mentionOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!mentionMenuRef.current?.contains(event.target as Node) && !taRef.current?.contains(event.target as Node)) setMentionOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [mentionOpen]);

  function upsertConversation(id: string, title: string) {
    const updatedAt = new Date().toISOString();
    queryClient.setQueryData<Awaited<ReturnType<typeof aiService.conversations>>>(
      ["ai-conversations"],
      (current) => ({
        conversations: [
          { id, title, updatedAt },
          ...(current?.conversations ?? []).filter((conversation) => conversation.id !== id),
        ].slice(0, 50),
      }),
    );
  }

  const deleteConversationMut = useMutation({
    mutationFn: aiService.deleteConversation,
    onSuccess: (_result, id) => {
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
        setChatError(null);
      }
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      toast({ title: t("ai.history.deleted") });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const deleteAllConversationsMut = useMutation({
    mutationFn: aiService.deleteAllConversations,
    onSuccess: ({ deletedCount }) => {
      setActiveId(null);
      setMessages([]);
      setInput("");
      setChatError(null);
      setDeleteAllOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      toast({ title: t("ai.history.deletedAll", { count: deletedCount }) });
    },
    onError: () => toast({ title: t("common.error"), variant: "destructive" }),
  });

  const chatMut = useMutation({
    mutationFn: (body: AiChatRequest) => aiService.chatStream(
      body,
      activeAbortRef.current?.signal ?? new AbortController().signal,
      (meta) => {
        setActiveId(meta.conversationId);
        upsertConversation(meta.conversationId, meta.title);
      },
      (chunk) => {
        const messageId = streamMessageIdRef.current;
        if (!messageId) return;
        if (voiceModeRef.current) voiceDeltaRef.current(chunk);
        setMessages((current) => current.map((item) => item.id === messageId
          ? { ...item, content: item.content + chunk, streamingStatus: "streaming" }
          : item));
      },
      () => {
        const messageId = streamMessageIdRef.current;
        if (!messageId) return;
        if (voiceModeRef.current) voiceFinishRef.current();
        setMessages((current) => current.map((item) => item.id === messageId ? { ...item, streamingStatus: "completed" } : item));
      },
    ),
    onSuccess: (data) => {
      setActiveId(data.conversationId);
      setAttachments([]);
      setReferences([]);
      const messageId = streamMessageIdRef.current;
      if (messageId) setMessages((prev) => prev.map((item) => item.id === messageId ? { ...item, streamingStatus: "completed" } : item));
      upsertConversation(data.conversationId, data.title);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      activeAbortRef.current = null;
      streamMessageIdRef.current = null;
    },
    onError: (error, variables) => {
      const cancelled = error instanceof Error && error.name === "AbortError";
      const messageId = streamMessageIdRef.current;
      if (messageId) setMessages((prev) => prev.map((item) => item.id === messageId ? { ...item, streamingStatus: cancelled ? "cancelled" : "error" } : item));
      if (!cancelled) setInput(variables.message);
      const code = error instanceof ApiError ? error.code : "";
      const errorData = error instanceof ApiError
        ? error.data as { conversationId?: string; title?: string } | null
        : null;
      if (errorData?.conversationId) {
        setActiveId(errorData.conversationId);
        upsertConversation(errorData.conversationId, errorData.title ?? variables.message.slice(0, 60));
      }
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      setChatError(
        code === "AI_SERVICE_NOT_CONNECTED"
          ? t("ai.chat.errorDisconnected")
          : code === "AI_NOT_CONFIGURED"
            ? t("ai.chat.errorNotConfigured")
          : code === "AI_RATE_LIMITED"
            ? t("ai.chat.errorRateLimited")
            : code === "AI_INVALID_API_KEY"
              ? t("ai.chat.errorInvalidApiKey")
              : code === "AI_MODEL_UNAVAILABLE"
                ? t("ai.chat.errorModelUnavailable")
                : code === "AI_QUOTA_EXCEEDED"
                  ? t("ai.chat.errorQuotaExceeded")
            : code === "AI_TIMEOUT"
              ? t("ai.chat.errorTimeout")
              : t("ai.chat.errorUnavailable"),
      );
      if (!cancelled) {
        if (voiceModeRef.current) voiceErrorRef.current();
        toast({ title: t("common.error"), variant: "destructive" });
      }
      activeAbortRef.current = null;
      streamMessageIdRef.current = null;
    },
  });

  const voiceDeltaRef = useRef<(chunk: string) => void>(() => {});
  const voiceFinishRef = useRef<() => void>(() => {});
  const voiceErrorRef = useRef<() => void>(() => {});

  const activeSearchSnapshot =
    activeSearchIndex >= 0 && activeSearchIndex < searchHistory.length
      ? searchHistory[activeSearchIndex]
      : null;

  async function runLiveSearch(params: {
    query: string;
    mode: "new_search" | "re_search" | "refine" | "expand_sources";
    constraints: SearchConstraints;
    isArabic: boolean;
    previous?: SearchResultSnapshot | null;
  }) {
    if (isSearching) return;
    setIsSearching(true);
    setSearchError(null);
    setChatError(null);
    setInput("");
    setMentionOpen(false);
    if (taRef.current) taRef.current.style.height = "auto";
    try {
      const response = await aiService.search({
        conversationId: activeId ?? undefined,
        query: params.query,
        mode: params.mode,
        constraints: params.constraints,
        isArabic: params.isArabic,
        previousSnapshotId: params.previous?.id,
        previousSources: params.previous?.sources.map(({ id, index, title, url, domain }) => ({
          id,
          index,
          title,
          url,
          domain,
        })),
        previousSummary: params.previous?.summaryMarkdown,
      });
      setActiveId(response.conversationId);
      upsertConversation(response.conversationId, response.title);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
      setSearchHistory((prev) => {
        const next = [...prev, response.snapshot];
        setActiveSearchIndex(next.length - 1);
        return next;
      });
      const userText =
        params.mode === "re_search"
          ? params.isArabic
            ? `ابحث مرة تانية: ${params.query}`
            : `Search again: ${params.query}`
          : params.mode === "expand_sources"
            ? params.isArabic
              ? `هات مصادر أكتر: ${params.query}`
              : `More sources: ${params.query}`
            : params.mode === "refine"
              ? params.isArabic
                ? `تحديث البحث: ${params.query}`
                : `Refined search: ${params.query}`
              : params.query;
      const now = new Date().toISOString();
      setMessages((current) => [
        ...current,
        { id: response.userMessageId, role: "user", content: userText, createdAt: now },
        {
          id: response.assistantMessageId,
          role: "assistant",
          content: response.snapshot.summaryMarkdown,
          createdAt: now,
          streamingStatus: "completed",
        },
      ]);
    } catch {
      setSearchError(
        params.isArabic
          ? "تعذّر تنفيذ البحث المباشر الآن. تحقق من الاتصال وحاول مرة أخرى."
          : "Live search failed. Please check your connection and try again.",
      );
    } finally {
      setIsSearching(false);
    }
  }

  const geminiLive = useGeminiLive({
    conversationId: activeId,
    onConversationReady: (id, title) => {
      setActiveId(id);
      upsertConversation(id, title);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
    },
    onMessageCommitted: (msg) => {
      setMessages((current) =>
        current.some((item) => item.id === msg.id)
          ? current
          : [...current, { ...msg, streamingStatus: "completed" }],
      );
      if (msg.role === "user") {
        const intent = detectSearchIntent(msg.content, activeSearchSnapshot);
        if (
          intent.kind === "new_search" ||
          intent.kind === "re_search" ||
          intent.kind === "refine" ||
          intent.kind === "expand_sources"
        ) {
          void runLiveSearch({
            query: intent.query,
            mode: intent.kind,
            constraints: intent.constraints,
            isArabic: intent.isArabic,
            previous: intent.kind === "new_search" ? null : activeSearchSnapshot,
          });
        }
      }
    },
    onExitCommand: () => {
      setVoiceMode(false);
    },
  });

  useEffect(() => {
    voiceModeRef.current = voiceMode;
  }, [voiceMode]);

  useEffect(() => {
    const element = scrollRef.current;
    if (element && shouldAutoScrollRef.current) element.scrollTop = element.scrollHeight;
  }, [messages, chatMut.isPending]);

  useEffect(() => {
    // A file dropped slightly outside the composer must never make the browser
    // navigate away from the chat — swallow those drops at window level.
    function blockFileNavigation(event: DragEvent) {
      if (!event.dataTransfer || !Array.from(event.dataTransfer.types).includes("Files")) return;
      event.preventDefault();
      if (event.type === "drop") event.dataTransfer.dropEffect = "none";
    }
    window.addEventListener("dragover", blockFileNavigation);
    window.addEventListener("drop", blockFileNavigation);
    return () => {
      window.removeEventListener("dragover", blockFileNavigation);
      window.removeEventListener("drop", blockFileNavigation);
    };
  }, []);

  function notifyRejectedAttachments(reason: "type" | "size" | "empty", names: string[]) {
    if (!names.length) return;
    const keys = {
      type: "attachmentUnsupportedFile",
      size: "attachmentTooLarge",
      empty: "attachmentEmpty",
    } as const;
    const pluralKeys = {
      type: "attachmentUnsupportedFiles",
      size: "attachmentTooLargeFiles",
      empty: "attachmentEmptyFiles",
    } as const;
    toast({
      title: names.length === 1
        ? t(`ai.chat.${keys[reason]}`, { name: names[0] })
        : t(`ai.chat.${pluralKeys[reason]}`, { count: names.length }),
      variant: "destructive",
    });
  }

  /** Single entry point for picked, dropped and pasted files. */
  function addAttachmentFiles(incoming: File[]) {
    if (chatMut.isPending) return;

    const files = incoming.filter(Boolean);
    if (!files.length) return;

    const remaining = MAX_ATTACHMENT_COUNT - attachments.length;
    if (remaining <= 0) {
      toast({ title: t("ai.chat.attachmentLimit"), variant: "destructive" });
      return;
    }

    const unsupported: string[] = [];
    const oversized: string[] = [];
    const empty: string[] = [];
    const accepted: File[] = [];
    let overflow = false;

    for (const file of files) {
      const inspection = inspectAttachmentFile(file);
      if (!inspection.ok) {
        if (inspection.reason === "size") oversized.push(file.name);
        else if (inspection.reason === "empty") empty.push(file.name);
        else unsupported.push(file.name);
        continue;
      }
      const key = attachmentKey(file);
      const duplicate =
        attachments.some((item) => attachmentKey(item) === key) ||
        accepted.some((item) => attachmentKey(item) === key);
      if (duplicate) continue;
      if (accepted.length >= remaining) {
        overflow = true;
        continue;
      }
      accepted.push(file);
    }

    notifyRejectedAttachments("type", unsupported);
    notifyRejectedAttachments("size", oversized);
    notifyRejectedAttachments("empty", empty);
    if (overflow) toast({ title: t("ai.chat.attachmentLimit"), variant: "destructive" });

    if (accepted.length) {
      setAttachments((current) => [...current, ...accepted].slice(0, MAX_ATTACHMENT_COUNT));
    }
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    addAttachmentFiles(picked);
  }

  function isFileDrag(event: ReactDragEvent<HTMLElement>) {
    return Array.from(event.dataTransfer?.types ?? []).includes("Files");
  }

  function handleDragEnter(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepthRef.current += 1;
    setDragActive(true);
  }

  function handleDragOver(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function handleDragLeave(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    // relatedTarget is null when the pointer leaves the window entirely.
    if (event.relatedTarget === null) dragDepthRef.current = 0;
    if (dragDepthRef.current === 0) setDragActive(false);
  }

  function handleDrop(event: ReactDragEvent<HTMLElement>) {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    addAttachmentFiles(Array.from(event.dataTransfer.files ?? []));
  }

  async function sendMessage(raw: string) {
    const message = raw.trim();
    if ((!message && attachments.length === 0 && references.length === 0) || chatMut.isPending || isSearching) return;
    if (message && attachments.length === 0 && references.length === 0) {
      const intent = detectSearchIntent(message, activeSearchSnapshot);
      if (
        intent.kind === "new_search" ||
        intent.kind === "re_search" ||
        intent.kind === "refine" ||
        intent.kind === "expand_sources"
      ) {
        await runLiveSearch({
          query: intent.query,
          mode: intent.kind,
          constraints: intent.constraints,
          isArabic: intent.isArabic,
          previous: intent.kind === "new_search" ? null : activeSearchSnapshot,
        });
        return;
      }
    }
    const selectedFiles = attachments;
    const selectedReferences = references;
    let encodedFiles: { name: string; mimeType: string; data: string }[];
    try {
      encodedFiles = await Promise.all(selectedFiles.map(async (file) => {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("FILE_READ_FAILED"));
          reader.onerror = () => reject(new Error("FILE_READ_FAILED"));
          reader.readAsDataURL(file);
        });
        return { name: file.name, mimeType: normalizeAttachmentMimeType(file.name, file.type) ?? "application/octet-stream", data: dataUrl.split(",")[1] ?? "" };
      }));
    } catch {
      toast({ title: t("ai.chat.attachmentReadFailed"), variant: "destructive" });
      return;
    }
    setChatError(null);
    const turnId = `${Date.now()}`;
    const assistantId = `assistant-${turnId}`;
    const requestMessage = message || [selectedFiles.length ? `Please review the attached file(s): ${selectedFiles.map((file) => file.name).join(", ")}` : "", selectedReferences.length ? `Please review the selected sources: ${selectedReferences.map((reference) => reference.name).join(", ")}` : ""].filter(Boolean).join("\n");
    streamMessageIdRef.current = assistantId;
    activeAbortRef.current = new AbortController();
    setMessages((prev) => [
      ...prev,
      {
        id: `optimistic-${turnId}`,
        role: "user",
        content: [message, ...selectedFiles.map((file) => `📎 ${file.name}`), ...references.map((reference) => `@${reference.name}`)].filter(Boolean).join("\n"),
        createdAt: new Date().toISOString(),
      },
      { id: assistantId, role: "assistant", content: "", createdAt: new Date().toISOString(), streamingStatus: "preparing" },
    ]);
    setInput("");
    setMentionOpen(false);
    if (taRef.current) taRef.current.style.height = "auto";
    chatMut.mutate({
      conversationId: activeId ?? undefined,
      message: requestMessage,
      attachments: encodedFiles,
      references: references.map(({ id, type }) => ({ id, type })),
    });
  }

  function stopGeneration() {
    activeAbortRef.current?.abort();
    const messageId = streamMessageIdRef.current;
    if (messageId) setMessages((current) => current.map((item) => item.id === messageId ? { ...item, streamingStatus: "cancelled" } : item));
  }

  async function openConversation(id: string) {
    try {
      const response = await aiService.conversation(id);
      if (voiceModeRef.current) geminiLive.disconnect();
      setActiveId(id);
      setMessages(response.conversation.messages);
      setAttachments([]);
      setReferences([]);
      setHistoryOpen(false);
    } catch {
      toast({ title: t("common.error"), variant: "destructive" });
    }
  }

  function newChat() {
    if (voiceModeRef.current) geminiLive.disconnect();
    setActiveId(null);
    setMessages([]);
    setAttachments([]);
    setReferences([]);
    setChatError(null);
    setHistoryOpen(false);
    taRef.current?.focus();
  }

  function autoGrow() {
    const element = taRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 128)}px`;
  }

  function selectReference(reference: AiReference) {
    setReferences((current) => current.some((item) => item.id === reference.id && item.type === reference.type) ? current : [...current, reference]);
    setInput((current) => current.replace(/(?:^|\s)@[^\s@]*$/, " ").trimStart());
    setMentionOpen(false);
    setMentionQuery("");
    taRef.current?.focus();
  }

  async function shareConversation(id: string) {
    try {
      const { conversation } = await aiService.conversation(id);
      const transcript = [
        conversation.title,
        ...conversation.messages.map((message) =>
          `${message.role === "user" ? t("ai.chat.you") : t("ai.title")}\n${message.content}`,
        ),
      ].join("\n\n");

      if (navigator.share) {
        await navigator.share({ title: conversation.title, text: transcript });
        return;
      }

      await navigator.clipboard.writeText(transcript);
      toast({ title: t("ai.history.shareCopied") });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      toast({ title: t("ai.history.shareFailed"), variant: "destructive" });
    }
  }

  async function copyAssistantMessage(content: string) {
    try {
      await navigator.clipboard.writeText(content);
      toast({ title: t("ai.chat.copied") });
    } catch {
      toast({ title: t("ai.chat.copyFailed"), variant: "destructive" });
    }
  }

  function toggleMessageReaction(id: string, reaction: "up" | "down") {
    setMessageReactions((current) => ({ ...current, [id]: current[id] === reaction ? undefined : reaction }));
  }

  function regenerateMessage(id: string) {
    const index = messages.findIndex((item) => item.id === id);
    const previousUser = index > 0 ? [...messages.slice(0, index)].reverse().find((item) => item.role === "user") : undefined;
    if (previousUser) sendMessage(previousUser.content);
  }

  const historyList = (
    <div className="min-h-0 flex-1 overflow-y-auto scroll-slim-dark pe-0.5">
      {conversationsQ.isPending ? (
        <p role="status" className="px-2 py-4 text-xs text-white/55">
          {t("common.loading")}
        </p>
      ) : conversationsQ.isError ? (
        <p role="alert" className="px-2 py-4 text-xs text-white/60">
          {t("common.serviceUnavailable")}
        </p>
      ) : conversations.length === 0 ? (
        <p className="px-2 py-4 text-xs text-white/55">{t("ai.history.empty")}</p>
      ) : filteredConversations.length === 0 ? (
        <p className="px-2 py-4 text-xs text-white/55">
          {lang === "ar" ? "لا توجد محادثات مطابقة" : "No matching conversations"}
        </p>
      ) : (
        <ul className="space-y-0.5">
          {filteredConversations.map((conversation) => {
            const isActive = activeId === conversation.id;
            return (
              <li key={conversation.id} className="group/item relative flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => void openConversation(conversation.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "relative flex min-w-0 flex-1 items-start gap-2.5 rounded-lg px-2.5 py-2 text-start transition-colors",
                    isActive
                      ? "bg-white/12 text-white"
                      : "text-white/75 hover:bg-white/[0.07] hover:text-white",
                  )}
                >
                  {isActive && (
                    <span
                      className="absolute inset-y-2 start-0 w-[2.5px] rounded-full bg-[#78a98a]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 flex-1 ps-0.5">
                    <span className="block truncate text-[13px] font-medium leading-snug">{conversation.title}</span>
                    <span className="mt-0.5 block truncate text-[10.5px] text-white/45">
                      {formatDate(conversation.updatedAt)}
                    </span>
                  </span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t("ai.history.actions", { title: conversation.title })}
                      className={cn(
                        "size-7 shrink-0 rounded-md text-white/60 hover:bg-white/10 hover:text-white",
                        "opacity-100 lg:opacity-0 lg:group-hover/item:opacity-100 lg:group-focus-within/item:opacity-100",
                      )}
                    >
                      <Ellipsis className="size-3.5" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onSelect={() => void shareConversation(conversation.id)}>
                      <Share2 aria-hidden="true" />
                      {t("ai.history.share")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={chatMut.isPending || deleteConversationMut.isPending || deleteAllConversationsMut.isPending}
                      onSelect={() => setDeleteTarget({ id: conversation.id, title: conversation.title })}
                    >
                      <Trash2 aria-hidden="true" />
                      {t("common.delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );

  const historySidebar = (
    <>
      <div className="flex h-12 shrink-0 items-center justify-between px-1">
        <Link href="/dashboard" aria-label="CARBONA"><Logo tone="light" size="sm" /></Link>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-lg text-white/65 hover:bg-white/10 hover:text-white"
              aria-label={t("ai.history.hideSidebar")}
              onClick={() => setSidebarVisible(false)}
            >
              <PanelLeftClose className="size-[17px]" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("ai.history.hideSidebar")}</TooltipContent>
        </Tooltip>
      </div>
      <nav aria-label={t("app.nav.dashboard")} className="mt-2 flex h-10 shrink-0 items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] p-1">
        {APP_SHORTCUTS.map(({ key, href, icon: Icon }) => (
          <Tooltip key={key}>
            <TooltipTrigger asChild>
              <Link
                href={href}
                aria-label={t(`app.nav.${key}`)}
                aria-current={key === "ai" ? "page" : undefined}
                className={cn(
                  "grid size-8 place-items-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white",
                  key === "ai" && "bg-white/15 text-white shadow-none",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t(`app.nav.${key}`)}</TooltipContent>
          </Tooltip>
        ))}
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label={lang === "ar" ? "باقي الصفحات" : "More pages"}
                  className="grid size-8 place-items-center rounded-md text-white/60 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <LayoutGrid className="size-4" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">{lang === "ar" ? "باقي الصفحات" : "More pages"}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align={dir === "rtl" ? "start" : "end"} side="bottom" sideOffset={8} className="w-52 rounded-xl border-border p-1.5 shadow-lg">
            {moreShortcuts.map(({ key, href, icon: Icon }) => (
              <DropdownMenuItem
                key={key}
                className="gap-2.5 rounded-lg px-2.5 py-2 text-sm"
                onSelect={() => navigate(href)}
              >
                <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                <span>{t(`app.nav.${key}`)}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
      <Button
        className="mt-3 h-10 w-full rounded-lg border border-white/15 bg-white/10 text-[13px] font-medium text-white shadow-none transition-colors hover:bg-white/16"
        onClick={newChat}
      >
        <Plus className="size-4" aria-hidden="true" />
        {t("ai.history.newChat")}
      </Button>
      {conversations.length > 0 && (
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-white/40" aria-hidden="true" />
          <input
            type="search"
            value={historyQuery}
            onChange={(event) => setHistoryQuery(event.target.value)}
            placeholder={lang === "ar" ? "بحث في المحادثات..." : "Search chats..."}
            aria-label={lang === "ar" ? "بحث في المحادثات" : "Search conversations"}
            className="h-8 w-full rounded-lg border border-white/10 bg-white/[0.05] pe-2.5 ps-8 text-xs text-white placeholder:text-white/40 focus:border-white/25 focus:bg-white/[0.08] focus:outline-none"
          />
        </div>
      )}
      <div className="mt-4 flex items-center justify-between px-1 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-white/50">
        <span>{t("ai.history.title")}</span>
        <div className="flex items-center gap-1">
          <span className="tabular-nums">{conversations.length}</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-6 rounded-md text-white/45 hover:bg-white/10 hover:text-white"
                aria-label={t("ai.history.deleteAll")}
                disabled={!conversations.length || chatMut.isPending || deleteConversationMut.isPending || deleteAllConversationsMut.isPending}
                onClick={() => setDeleteAllOpen(true)}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="top">{t("ai.history.deleteAll")}</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div className="mt-1.5 flex min-h-0 flex-1 flex-col">{historyList}</div>
      <nav
        aria-label={lang === "ar" ? "روابط سريعة إضافية" : "More workspace links"}
        className="mt-2 flex shrink-0 items-center justify-around border-t border-white/10 pt-2"
      >
        {moreShortcuts.map(({ key, href, icon: Icon }) => (
          <Tooltip key={key}>
            <TooltipTrigger asChild>
              <Link
                href={href}
                aria-label={t(`app.nav.${key}`)}
                className="grid size-8 place-items-center rounded-md text-white/55 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Icon className="size-4" aria-hidden="true" />
              </Link>
            </TooltipTrigger>
            <TooltipContent side="top">{t(`app.nav.${key}`)}</TooltipContent>
          </Tooltip>
        ))}
      </nav>
    </>
  );

  return (
    <main className="flex min-h-0 min-w-0 flex-1">
      <div className={cn(
        "grid min-h-0 flex-1",
        historySidebarVisible
          ? "md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[clamp(260px,20vw,300px)_minmax(0,1fr)]"
          : "md:grid-cols-1",
      )}>
        <aside className={cn(
          "brand-rail relative hidden min-h-0 flex-col overflow-hidden border-e border-white/10 p-3",
          historySidebarVisible ? "md:flex" : "md:hidden",
        )} aria-label={t("ai.history.title")}>
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <Image src="/nile-scene.png" alt="" fill sizes="300px" className="object-cover object-bottom opacity-30" />
            <div className="absolute inset-0 bg-[linear-gradient(to_top,#041d12_0%,rgba(5,31,20,0.82)_38%,rgba(6,38,24,0.88)_72%,#041d12_100%)]" />
          </div>
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">{historySidebar}</div>
        </aside>

        <section
          className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-background pt-16"
          aria-label={t("ai.title")}
          onDragEnter={voiceMode ? undefined : handleDragEnter}
          onDragOver={voiceMode ? undefined : handleDragOver}
          onDragLeave={voiceMode ? undefined : handleDragLeave}
          onDrop={voiceMode ? undefined : handleDrop}
        >
          {voiceMode ? (
            <VoiceChatView
              messages={messages}
              state={geminiLive.state}
              error={geminiLive.error}
              permission={geminiLive.permission}
              language={geminiLive.language}
              interimTranscript={geminiLive.interimTranscript}
              lastUserTranscript={geminiLive.lastUserTranscript}
              isPaused={geminiLive.isPaused}
              muted={geminiLive.muted}
              rate={1}
              volume={geminiLive.volume}
              continuousMode={true}
              voices={[]}
              preferredVoiceURI={geminiLive.voiceName}
              audioLevel={geminiLive.audioLevel}
              audioBands={geminiLive.audioBands}
              waveform={geminiLive.waveform}
              sttSupported={geminiLive.micSupported}
              ttsSupported={true}
              isAiPending={chatMut.isPending}
              onLanguageChange={geminiLive.setLanguage}
              onRateChange={() => {}}
              onVolumeChange={geminiLive.setVolume}
              onContinuousModeChange={() => {}}
              onPreferredVoiceChange={(val) => geminiLive.setVoiceName(val ?? "Aoede")}
              onStartListening={() => void geminiLive.startSession()}
              onStopAndSubmit={geminiLive.stopAndSubmit}
              onTogglePause={geminiLive.togglePause}
              onInterrupt={geminiLive.interrupt}
              onEndConversation={() => {
                geminiLive.disconnect();
                setVoiceMode(false);
              }}
              onReplayLast={() => {}}
              onToggleMute={geminiLive.toggleMute}
              onSwitchToText={() => {
                geminiLive.disconnect();
                setVoiceMode(false);
              }}
              onOpenHistory={() => setHistoryOpen(true)}
            />
          ) : (
          <>
          <div className="flex h-11 shrink-0 items-center justify-end px-3 md:hidden">
            <Button variant="outline" size="sm" className="gap-2 rounded-full bg-card/90" aria-label={t("ai.history.title")} onClick={() => setHistoryOpen(true)}>
              <History className="size-4" aria-hidden="true" />
              <span>{t("ai.history.title")}</span>
            </Button>
          </div>

          <div
            ref={scrollRef}
            onScroll={(event) => {
              const element = event.currentTarget;
              const nearBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 96;
              shouldAutoScrollRef.current = nearBottom;
              setShowScrollBottom(!nearBottom && messages.length > 0);
            }}
            className="min-h-0 flex-1 overflow-y-auto scroll-slim px-4 py-3 sm:px-8"
          >
            {conversationsQ.isError && (
              <p role="alert" className="mx-auto mb-4 max-w-3xl rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                {t("common.serviceUnavailable")}
              </p>
            )}
            {messages.length === 0 && !chatMut.isPending ? (
              <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center gap-6 py-8">
                <div className="text-center">
                  <div className="mx-auto mb-4 grid size-11 place-items-center rounded-xl border border-border/80 bg-card shadow-[0_2px_8px_rgba(15,61,46,0.05)]">
                    <Image src="/mascot-avatar.png" alt="" width={28} height={28} className="size-7 rounded-lg object-contain" />
                  </div>
                  <h1 className="display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                    {t("ai.chat.welcomeTitle")}
                  </h1>
                  <p className="mt-1.5 text-sm text-muted-foreground">{t("ai.chat.welcomeText")}</p>
                </div>
                <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[0, 1, 2, 3, 4, 5].map((index) => {
                    const TaskIcon = TASK_ICONS[index];
                    return (
                      <button
                        key={index}
                        type="button"
                        onClick={() => sendMessage(t(`ai.chat.tasks.${index}`))}
                        className="group flex items-center gap-3 rounded-xl border border-border/80 bg-card/75 px-3.5 py-3 text-start transition-colors hover:border-primary/35 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary transition-colors group-hover:bg-primary/10">
                          <TaskIcon className="size-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 text-[13.5px] font-medium leading-snug text-foreground">
                          {t(`ai.chat.tasks.${index}`)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-6 py-4">
                {messages.map((message) => message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[82%] whitespace-pre-wrap rounded-2xl rounded-ee-sm bg-forest-800 px-4 py-2.5 text-sm leading-relaxed text-[#f9f5ec]">
                      {message.content}
                    </div>
                  </div>
                ) : (
                  <div key={message.id} className="group flex items-start gap-3">
                    <Image
                      src="/mascot-avatar.png"
                      alt=""
                      width={30}
                      height={30}
                      className="mt-0.5 size-[30px] shrink-0 rounded-full border border-border/80 bg-card p-0.5"
                    />
                    <div className="min-w-0 max-w-[calc(100%-2.75rem)] flex-1">
                      <div className="w-fit max-w-full min-w-0 py-0.5 text-sm text-foreground" aria-live={message.streamingStatus === "streaming" ? "polite" : undefined}>
                        {message.content ? (
                          <AiMessageContent content={message.content} />
                        ) : message.streamingStatus === "preparing" ? (
                          <span className="inline-flex items-center gap-2 text-muted-foreground">
                            <Loader2 className="size-3.5 animate-spin text-primary" />
                            <span>{t("ai.chat.preparing")}</span>
                          </span>
                        ) : null}
                        {(message.streamingStatus === "preparing" || message.streamingStatus === "streaming") && (
                          <span className="ms-1 inline-block h-3.5 w-1 animate-pulse rounded-sm bg-primary align-middle" aria-label={t("ai.chat.streaming")} />
                        )}
                      </div>
                      {message.streamingStatus === "cancelled" && <p className="mt-1.5 text-xs text-muted-foreground">{t("ai.chat.cancelled")}</p>}
                      {message.streamingStatus === "error" && <p className="mt-1.5 text-xs text-destructive">{t("ai.chat.streamFailed")}</p>}
                      {message.streamingStatus !== "preparing" && message.streamingStatus !== "streaming" && (
                        <div className="mt-1.5 flex items-center gap-0.5 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" aria-label={t("ai.chat.messageActions")}>
                          <Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-7 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("ai.chat.copy")} onClick={() => void copyAssistantMessage(message.content)}><Copy className="size-3.5" /></Button></TooltipTrigger><TooltipContent>{t("ai.chat.copy")}</TooltipContent></Tooltip>
                          <Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" className={cn("size-7 rounded-md", messageReactions[message.id] === "up" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "text-muted-foreground hover:bg-muted hover:text-foreground")} aria-label={t("ai.chat.helpful")} aria-pressed={messageReactions[message.id] === "up"} onClick={() => toggleMessageReaction(message.id, "up")}><ThumbsUp className="size-3.5" /></Button></TooltipTrigger><TooltipContent>{t("ai.chat.feedbackLocal")}</TooltipContent></Tooltip>
                          <Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" className={cn("size-7 rounded-md", messageReactions[message.id] === "down" ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200" : "text-muted-foreground hover:bg-muted hover:text-foreground")} aria-label={t("ai.chat.unhelpful")} aria-pressed={messageReactions[message.id] === "down"} onClick={() => toggleMessageReaction(message.id, "down")}><ThumbsDown className="size-3.5" /></Button></TooltipTrigger><TooltipContent>{t("ai.chat.feedbackLocal")}</TooltipContent></Tooltip>
                          <Tooltip><TooltipTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-7 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={lang === "ar" ? "إعادة إنشاء الرد" : "Regenerate response"} disabled={chatMut.isPending} onClick={() => regenerateMessage(message.id)}><RotateCcw className="size-3.5" /></Button></TooltipTrigger><TooltipContent>{lang === "ar" ? "إعادة إنشاء الرد" : "Regenerate response"}</TooltipContent></Tooltip>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {activeSearchSnapshot && (
                  <SearchResultsCard
                    snapshot={activeSearchSnapshot}
                    canGoBack={activeSearchIndex > 0}
                    historyPosition={{
                      current: activeSearchIndex + 1,
                      total: searchHistory.length,
                    }}
                    isSearching={isSearching}
                    error={searchError}
                    onSearchAgain={(snap) => {
                      void runLiveSearch({
                        query: snap.query,
                        mode: "re_search",
                        constraints: snap.constraints,
                        isArabic: snap.isArabic,
                        previous: snap,
                      });
                    }}
                    onRefine={(snap, patch) => {
                      void runLiveSearch({
                        query: snap.query,
                        mode: "refine",
                        constraints: { ...snap.constraints, ...patch },
                        isArabic: snap.isArabic,
                        previous: snap,
                      });
                    }}
                    onExpandSources={(snap) => {
                      void runLiveSearch({
                        query: snap.query,
                        mode: "expand_sources",
                        constraints: snap.constraints,
                        isArabic: snap.isArabic,
                        previous: snap,
                      });
                    }}
                    onPreviousResults={() => {
                      setActiveSearchIndex((idx) => Math.max(0, idx - 1));
                    }}
                    onNewSearch={() => {
                      setActiveSearchIndex(-1);
                      setSearchError(null);
                      taRef.current?.focus();
                    }}
                  />
                )}
              </div>
            )}
          </div>

          {showScrollBottom && (
            <div className="pointer-events-none relative mx-auto flex w-full max-w-3xl justify-center">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={lang === "ar" ? "الانتقال إلى آخر رسالة" : "Scroll to latest message"}
                onClick={() => {
                  const element = scrollRef.current;
                  if (element) {
                    element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
                    shouldAutoScrollRef.current = true;
                    setShowScrollBottom(false);
                  }
                }}
                className="pointer-events-auto absolute -top-11 z-20 size-8 rounded-full border-border bg-card/95 text-foreground shadow-sm backdrop-blur-sm hover:bg-accent"
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </Button>
            </div>
          )}

          {chatError && <p role="alert" className="mx-auto mb-2 w-[calc(100%-2rem)] max-w-3xl rounded-lg border border-destructive/30 bg-destructive/5 px-3.5 py-2 text-xs text-destructive">{chatError}</p>}
          <form
            className="shrink-0 px-4 pb-3 pt-1 sm:px-8 sm:pb-4"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage(input);
            }}
          >
            <div className="relative mx-auto max-w-3xl rounded-2xl border border-border bg-card px-2 py-2 shadow-[0_2px_12px_rgba(15,61,46,0.05)] transition-colors focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
              {references.length > 0 && <div className="mb-2 flex flex-wrap gap-1.5 px-1 pt-0.5">{references.map((reference) => <span key={`${reference.type}:${reference.id}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-primary/15 bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground"><span className="max-w-56 truncate">{reference.name}</span><button type="button" className="rounded p-0.5 hover:bg-black/10 dark:hover:bg-white/10" aria-label={`${t("ai.chat.removeReference")}: ${reference.name}`} onClick={() => setReferences((current) => current.filter((item) => item.id !== reference.id || item.type !== reference.type))}><X className="size-3" /></button></span>)}</div>}
              {mentionOpen && <div ref={mentionMenuRef} dir={dir} className="absolute inset-x-0 bottom-full z-40 mb-2 max-h-80 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-lg" role="listbox" aria-label={t("ai.chat.referencesTitle")}>
                <div className="flex items-center gap-2 border-b border-border px-3 py-2 text-xs font-semibold text-foreground"><Search className="size-3.5 text-muted-foreground" />{t("ai.chat.referencesTitle")}</div>
                {referencesQ.isPending ? <p role="status" className="px-4 py-5 text-center text-sm text-muted-foreground">{t("common.loading")}</p> : referencesQ.isError ? <p role="alert" className="px-4 py-5 text-center text-sm text-destructive">{t("common.serviceUnavailable")}</p> : filteredReferences.length === 0 ? <p className="px-4 py-5 text-center text-sm text-muted-foreground">{t("ai.chat.referencesEmpty")}</p> : <div className="max-h-64 overflow-y-auto p-1">{filteredReferences.map((reference, index) => <button key={`${reference.type}:${reference.id}`} type="button" role="option" aria-selected={index === mentionIndex} onPointerDown={(event) => event.preventDefault()} onClick={() => selectReference(reference)} className={cn("flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start transition-colors hover:bg-muted", index === mentionIndex && "bg-muted")}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary"><FileText className="size-4" /></span><span className="min-w-0"><span className="block truncate text-sm font-medium">{reference.name}</span><span className="block truncate text-[11px] text-muted-foreground">{reference.type === "report" ? t("ai.chat.referenceReport") : reference.type === "records" ? t("ai.chat.referenceRecords") : reference.type === "device" ? "Hardware device" : t("ai.chat.referenceCompany")} · {reference.detail}</span></span></button>)}</div>}
              </div>}
              {attachments.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-2 px-1 pt-0.5">
                  {attachments.map((file, index) => (
                    <AttachmentChip
                      key={`${attachmentKey(file)}-${index}`}
                      file={file}
                      removeLabel={t("ai.chat.removeAttachment")}
                      kindLabel={t(
                        (normalizeAttachmentMimeType(file.name, file.type) ?? "text/plain").startsWith("image/")
                          ? "ai.chat.kindImage"
                          : "ai.chat.kindDocument",
                      )}
                      onRemove={() => setAttachments((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                    />
                  ))}
                  <span className="ms-auto pe-1 text-[11px] font-medium tabular-nums text-muted-foreground">
                    {attachments.length}/{MAX_ATTACHMENT_COUNT}
                  </span>
                </div>
              )}
              <div className="flex items-end gap-1">
              <input
                ref={documentInputRef}
                type="file"
                accept={ATTACHMENT_ACCEPT.document}
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFileInputChange}
              />
              <input
                ref={imageInputRef}
                type="file"
                accept={ATTACHMENT_ACCEPT.image}
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFileInputChange}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept={ATTACHMENT_ACCEPT.image}
                capture="environment"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={handleFileInputChange}
              />
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="icon" className="size-9 shrink-0 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("ai.chat.attach")} disabled={chatMut.isPending}>
                        <Paperclip className="size-[17px]" aria-hidden="true" />
                      </Button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent>{t("ai.chat.attach")}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align={dir === "rtl" ? "end" : "start"} side="top" sideOffset={10} className="w-72 rounded-xl border-border p-1.5 shadow-lg">
                  <DropdownMenuLabel className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    {t("ai.chat.attachHint")}
                  </DropdownMenuLabel>
                  <DropdownMenuItem className="items-start gap-3 rounded-lg px-2 py-2" onSelect={() => documentInputRef.current?.click()}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary"><FileText className="size-[17px]" aria-hidden="true" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{t("ai.chat.attachDocument")}</span>
                      <span className="text-[11px] text-muted-foreground">{t("ai.chat.attachDocumentHint")}</span>
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="items-start gap-3 rounded-lg px-2 py-2" onSelect={() => imageInputRef.current?.click()}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"><Images className="size-[17px]" aria-hidden="true" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{t("ai.chat.attachPhotos")}</span>
                      <span className="text-[11px] text-muted-foreground">{t("ai.chat.attachPhotosHint")}</span>
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem className="items-start gap-3 rounded-lg px-2 py-2" onSelect={() => cameraInputRef.current?.click()}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"><Camera className="size-[17px]" aria-hidden="true" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{t("ai.chat.attachCamera")}</span>
                      <span className="text-[11px] text-muted-foreground">{t("ai.chat.attachCameraHint")}</span>
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 shrink-0 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={t("ai.chat.referencesTitle")}
                    disabled={chatMut.isPending}
                    onClick={() => {
                      setInput((current) => (current && !/\s$/.test(current) ? `${current} @` : `${current}@`));
                      setMentionOpen(true);
                      setMentionQuery("");
                      setMentionIndex(0);
                      taRef.current?.focus();
                    }}
                  >
                    <AtSign className="size-[17px]" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("ai.chat.referencesTitle")}</TooltipContent>
              </Tooltip>
              <Textarea
                ref={taRef}
                value={input}
                onChange={(event) => {
                  const value = event.target.value;
                  setInput(value);
                  const beforeCursor = value.slice(0, event.target.selectionStart);
                  const mention = beforeCursor.match(/(?:^|\s)@([^\s@]*)$/);
                  setMentionOpen(Boolean(mention));
                  setMentionQuery(mention?.[1] ?? "");
                  setMentionIndex(0);
                  autoGrow();
                }}
                onKeyDown={(event) => {
                  if (mentionOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                    event.preventDefault();
                    setMentionIndex((index) => Math.max(0, Math.min(filteredReferences.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))));
                    return;
                  }
                  if (mentionOpen && event.key === "Escape") { event.preventDefault(); setMentionOpen(false); return; }
                  if (mentionOpen && event.key === "Enter" && !event.shiftKey && filteredReferences[mentionIndex]) { event.preventDefault(); selectReference(filteredReferences[mentionIndex]); return; }
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={t("ai.chat.placeholder")}
                aria-label={t("ai.chat.placeholder")}
                rows={1}
                className="max-h-32 min-h-9 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-2 py-2 text-sm shadow-none focus-visible:ring-0"
              />
              {!chatMut.isPending && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0 rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground"
                      aria-label={t("ai.voice.open")}
                      onClick={() => setVoiceMode(true)}
                    >
                      <AudioLines className="size-[17px]" aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("ai.voice.open")}</TooltipContent>
                </Tooltip>
              )}
              {chatMut.isPending ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button type="button" size="icon" className="size-9 shrink-0 rounded-xl bg-rose-600 text-white shadow-none hover:bg-rose-500" aria-label={t("ai.chat.stop")} onClick={stopGeneration}>
                      <Square aria-hidden="true" className="size-3.5 fill-current" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("ai.chat.stop")}</TooltipContent>
                </Tooltip>
              ) : (
                <Button
                  type="submit"
                  size="icon"
                  className="size-9 shrink-0 rounded-xl bg-primary text-primary-foreground shadow-none transition-colors hover:bg-primary/90 disabled:bg-muted disabled:text-muted-foreground/50 disabled:opacity-100"
                  aria-label={t("ai.chat.send")}
                  disabled={input.trim() === "" && attachments.length === 0 && references.length === 0}
                >
                  <SendHorizonal aria-hidden="true" className="size-4 rtl-flip" />
                </Button>
              )}
              </div>
            </div>
            <p className="mx-auto mt-2 max-w-3xl text-center text-[11px] text-muted-foreground/85">
              {t("ai.chat.composerHint")}
            </p>
          </form>

          {dragActive && (
            <div
              className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-background/85 p-6 backdrop-blur-[2px]"
              aria-hidden="true"
            >
              <div className="w-full max-w-sm rounded-2xl border-2 border-dashed border-primary/50 bg-card px-6 py-8 text-center shadow-lg">
                <span className="mx-auto grid size-11 place-items-center rounded-xl bg-accent text-primary">
                  <UploadCloud className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-3 text-base font-semibold text-foreground">{t("ai.chat.dropTitle")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("ai.chat.dropHint", { count: MAX_ATTACHMENT_COUNT })}</p>
              </div>
            </div>
          )}
          </>
          )}
        </section>
      </div>

      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side={dir === "rtl" ? "right" : "left"} className="brand-rail w-80 gap-0 p-3 text-primary-foreground">
          <SheetHeader className="p-1 pe-8">
            <div className="flex items-center justify-between gap-2">
              <SheetTitle className="text-primary-foreground">{t("ai.history.title")}</SheetTitle>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8 text-primary-foreground/75 hover:bg-white/10 hover:text-white"
                aria-label={t("ai.history.deleteAll")}
                title={t("ai.history.deleteAll")}
                disabled={!conversations.length || chatMut.isPending || deleteConversationMut.isPending || deleteAllConversationsMut.isPending}
                onClick={() => setDeleteAllOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </SheetHeader>
          <div className="flex h-[calc(100%-3.5rem)] flex-col">
            <Button className="mt-2 w-full bg-emerald-600 text-white hover:bg-emerald-500" onClick={newChat}>
              <Plus aria-hidden="true" />
              {t("ai.history.newChat")}
            </Button>
            <div className="mt-3 flex min-h-0 flex-1 flex-col">{historyList}</div>
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ai.history.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("ai.history.deleteConfirm", { title: deleteTarget?.title ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteConversationMut.isPending}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!deleteTarget || deleteConversationMut.isPending}
              onClick={(event) => {
                event.preventDefault();
                if (deleteTarget) deleteConversationMut.mutate(deleteTarget.id);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("common.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteAllOpen} onOpenChange={setDeleteAllOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("ai.history.deleteAllTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("ai.history.deleteAllConfirm", { count: conversations.length })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteAllConversationsMut.isPending}>
              {t("common.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!conversations.length || deleteAllConversationsMut.isPending}
              onClick={(event) => {
                event.preventDefault();
                deleteAllConversationsMut.mutate();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t("ai.history.deleteAll")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
