"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent as ReactDragEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  BarChart3,
  Camera,
  ClipboardList,
  Ellipsis,
  FileText,
  History,
  Images,
  LayoutDashboard,
  Loader2,
  MessageSquare,
  Paperclip,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  SendHorizonal,
  Share2,
  Trash2,
  UploadCloud,
  X,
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
import { aiService } from "@/lib/ai/client";
import { ApiError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Link } from "@/lib/router";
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

const APP_SHORTCUTS = [
  { key: "dashboard", href: "/dashboard", icon: LayoutDashboard },
  { key: "records", href: "/records", icon: Database },
  { key: "production", href: "/production", icon: BarChart3 },
  { key: "reports", href: "/reports", icon: ClipboardList },
  { key: "ai", href: "/ai-assistant", icon: MessageSquare },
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

  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historySidebarVisible, setHistorySidebarVisible] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);

  function setSidebarVisible(visible: boolean) {
    setHistorySidebarVisible(visible);
    window.dispatchEvent(new CustomEvent("ai-sidebar-visibility", { detail: { visible } }));
  }

  const conversationsQ = useQuery({
    queryKey: ["ai-conversations"],
    queryFn: aiService.conversations,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const conversations = conversationsQ.data?.conversations ?? [];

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
    mutationFn: aiService.chat,
    onSuccess: (data) => {
      setActiveId(data.conversationId);
      setAttachments([]);
      setMessages((prev) => [
        ...prev,
        { id: `assistant-${Date.now()}`, role: "assistant", content: data.reply, createdAt: new Date().toISOString() },
      ]);
      upsertConversation(data.conversationId, data.title);
      void queryClient.invalidateQueries({ queryKey: ["ai-conversations"] });
    },
    onError: (error, variables) => {
      setMessages((prev) => prev.filter((m) => !m.id.startsWith("optimistic-")));
      setInput(variables.message);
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
      toast({ title: t("common.error"), variant: "destructive" });
    },
  });

  useEffect(() => {
    const element = scrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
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
    if ((!message && attachments.length === 0) || chatMut.isPending) return;
    const selectedFiles = attachments;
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
    setMessages((prev) => [
      ...prev,
      {
        id: `optimistic-${Date.now()}`,
        role: "user",
        content: [message, ...selectedFiles.map((file) => `📎 ${file.name}`)].filter(Boolean).join("\n"),
        createdAt: new Date().toISOString(),
      },
    ]);
    setInput("");
    if (taRef.current) taRef.current.style.height = "auto";
    chatMut.mutate({
      conversationId: activeId ?? undefined,
      message: message || `Please review the attached file(s): ${selectedFiles.map((file) => file.name).join(", ")}`,
      attachments: encodedFiles,
    });
  }

  async function openConversation(id: string) {
    try {
      const response = await aiService.conversation(id);
      setActiveId(id);
      setMessages(response.conversation.messages);
      setAttachments([]);
      setHistoryOpen(false);
    } catch {
      toast({ title: t("common.error"), variant: "destructive" });
    }
  }

  function newChat() {
    setActiveId(null);
    setMessages([]);
    setAttachments([]);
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

  const historyList = (
    <div className="min-h-0 flex-1 overflow-y-auto scroll-slim">
      {conversationsQ.isPending ? (
        <p role="status" className="px-2 py-4 text-xs text-primary-foreground/65">
          {t("common.loading")}
        </p>
      ) : conversationsQ.isError ? (
        <p role="alert" className="px-2 py-4 text-xs text-primary-foreground/65">
          {t("common.serviceUnavailable")}
        </p>
      ) : conversations.length === 0 ? (
        <p className="px-2 py-4 text-xs text-primary-foreground/65">{t("ai.history.empty")}</p>
      ) : (
        <ul className="space-y-1">
          {conversations.map((conversation) => (
            <li key={conversation.id} className="group/item flex items-start gap-1">
              <button
                type="button"
                onClick={() => void openConversation(conversation.id)}
                aria-current={activeId === conversation.id ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 items-start gap-2.5 rounded-xl px-3 py-2.5 text-start text-primary-foreground/80 transition-colors group-hover/item:bg-white/10",
                  activeId === conversation.id && "bg-emerald-600/70 text-white hover:bg-emerald-600/80",
                )}
              >
                <MessageSquare className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{conversation.title}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-primary-foreground/60">
                    {formatDate(conversation.updatedAt)}
                  </span>
                </span>
                {activeId === conversation.id && (
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-300" aria-label={t("ai.history.active")} />
                )}
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t("ai.history.actions", { title: conversation.title })}
                    className={cn(
                      "mt-1 size-8 shrink-0 text-primary-foreground/75 hover:bg-white/10 hover:text-white",
                      "opacity-100 lg:opacity-0 lg:group-hover/item:opacity-100 lg:group-focus-within/item:opacity-100",
                    )}
                  >
                    <Ellipsis aria-hidden="true" />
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
          ))}
        </ul>
      )}
    </div>
  );

  const historySidebar = (
    <>
      <div className="flex h-14 shrink-0 items-center justify-between px-2">
        <Link href="/dashboard" aria-label="CARBONA"><Logo tone="light" size="sm" /></Link>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-primary-foreground/75 hover:bg-white/10 hover:text-white"
          aria-label={t("ai.history.hideSidebar")}
          title={t("ai.history.hideSidebar")}
          onClick={() => setSidebarVisible(false)}
        >
          <PanelLeftClose className="size-[18px]" aria-hidden="true" />
        </Button>
      </div>
      <nav aria-label={t("app.nav.dashboard")} className="mt-2 flex h-12 shrink-0 items-center justify-around rounded-xl bg-white/10 p-1">
        {APP_SHORTCUTS.map(({ key, href, icon: Icon }) => (
          <Link
            key={key}
            href={href}
            title={t(`app.nav.${key}`)}
            aria-label={t(`app.nav.${key}`)}
            aria-current={key === "ai" ? "page" : undefined}
            className={cn(
              "grid size-9 place-items-center rounded-lg text-primary-foreground/75 transition-colors hover:bg-white/10 hover:text-white",
              key === "ai" && "bg-forest-500 text-white shadow-sm",
            )}
          >
            <Icon className="size-[18px]" aria-hidden="true" />
          </Link>
        ))}
      </nav>
      <Button className="mt-4 h-11 w-full rounded-xl bg-emerald-600 text-white hover:bg-emerald-500" onClick={newChat}>
        <Plus aria-hidden="true" />
        {t("ai.history.newChat")}
      </Button>
      <div className="mt-5 flex items-center justify-between px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-foreground/65">
        <span>{t("ai.history.title")}</span>
        <div className="flex items-center gap-1.5">
          <span>{conversations.length}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 text-primary-foreground/70 hover:bg-white/10 hover:text-white"
            aria-label={t("ai.history.deleteAll")}
            title={t("ai.history.deleteAll")}
            disabled={!conversations.length || chatMut.isPending || deleteConversationMut.isPending || deleteAllConversationsMut.isPending}
            onClick={() => setDeleteAllOpen(true)}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
      <div className="mt-2 flex min-h-0 flex-1 flex-col">{historyList}</div>
    </>
  );

  return (
    <main className="flex min-h-0 min-w-0 flex-1">
      <div className={cn(
        "grid min-h-0 flex-1",
        historySidebarVisible
          ? "md:grid-cols-[260px_minmax(0,1fr)] lg:grid-cols-[clamp(260px,20vw,320px)_minmax(0,1fr)]"
          : "md:grid-cols-1",
      )}>
        <aside className={cn(
          "brand-rail relative hidden min-h-0 flex-col overflow-hidden p-3",
          historySidebarVisible ? "md:flex" : "md:hidden",
        )} aria-label={t("ai.history.title")}>
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <Image src="/nile-scene.png" alt="" fill sizes="296px" className="object-cover object-bottom opacity-60" />
            <div className="absolute inset-0 bg-[linear-gradient(to_top,#052315_0%,rgba(5,35,21,0.3)_20%,rgba(5,35,21,0.1)_42%,#052315_100%)]" />
          </div>
          <div className="relative z-10 flex min-h-0 flex-1 flex-col">{historySidebar}</div>
        </aside>

        <section
          className="relative flex min-h-0 min-w-0 flex-col overflow-hidden bg-background pt-16"
          aria-label={t("ai.title")}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className={cn(
            "h-11 shrink-0 items-center px-3",
            historySidebarVisible ? "flex justify-end md:hidden" : "flex justify-between md:flex",
          )}>
            <Button variant="outline" size="sm" className="gap-2 rounded-full bg-card/90 md:hidden" aria-label={t("ai.history.title")} onClick={() => setHistoryOpen(true)}>
              <History aria-hidden="true" />
              <span>{t("ai.history.title")}</span>
            </Button>
            {!historySidebarVisible && (
              <Button type="button" variant="outline" size="sm" className="hidden gap-2 rounded-full bg-card/90 md:inline-flex" aria-label={t("ai.history.showSidebar")} title={t("ai.history.showSidebar")} onClick={() => setSidebarVisible(true)}>
                <PanelLeftOpen aria-hidden="true" />
                <span>{t("ai.history.title")}</span>
              </Button>
            )}
          </div>

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto scroll-slim px-4 py-3 sm:px-8">
            {conversationsQ.isError && (
              <p role="alert" className="mx-auto mb-4 max-w-3xl rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                {t("common.serviceUnavailable")}
              </p>
            )}
            {messages.length === 0 && !chatMut.isPending ? (
              <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center gap-4 py-8 text-center">
                <div>
                  <h1 className="display text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl">
                    {t("ai.chat.welcomeTitle")}
                  </h1>
                  <p className="mt-2 text-sm text-muted-foreground sm:text-base">{t("ai.chat.welcomeText")}</p>
                </div>
                <div className="mt-4 grid w-full gap-2 sm:grid-cols-2">
                  {[0, 1, 2, 3, 4, 5].map((index) => (
                    <Button
                      key={index}
                      variant="outline"
                      className="h-12 justify-center rounded-full border-transparent bg-cream-deep/70 px-4 text-sm text-forest-950 shadow-none hover:border-forest-700/10 hover:bg-cream-deep"
                      onClick={() => sendMessage(t(`ai.chat.tasks.${index}`))}
                    >
                      {t(`ai.chat.tasks.${index}`)}
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5 py-4">
                {messages.map((message) => message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-ee-sm bg-forest-800 px-4 py-3 text-sm text-cream">
                      {message.content}
                    </div>
                  </div>
                ) : (
                  <div key={message.id} className="flex items-start gap-2.5">
                    <Image src="/mascot-avatar.png" alt="" width={32} height={32} className="mt-0.5 size-8 shrink-0 rounded-full bg-accent p-0.5" />
                    <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-es-sm border bg-card px-4 py-3 text-sm">
                      {message.content}
                    </div>
                  </div>
                ))}
                {chatMut.isPending && (
                  <div className="flex items-start gap-2.5">
                    <Image src="/mascot-avatar.png" alt="" width={32} height={32} className="mt-0.5 size-8 shrink-0 rounded-full bg-accent p-0.5" />
                    <div className="flex items-center gap-2 rounded-2xl rounded-es-sm border bg-card px-4 py-2.5 text-sm text-muted-foreground">
                      <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                      {t("ai.chat.thinking")}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {chatError && <p role="alert" className="border-t border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">{chatError}</p>}
          <form
            className="shrink-0 px-4 pb-3 pt-2 sm:px-8 sm:pb-5"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage(input);
            }}
          >
            <div className="mx-auto max-w-5xl rounded-3xl border border-border/80 bg-card px-2.5 py-2.5 shadow-[0_8px_30px_rgba(22,36,27,0.08)] focus-within:border-forest-700/35 focus-within:ring-2 focus-within:ring-forest-700/10">
              {attachments.length > 0 && (
                <div className="mb-2 flex flex-wrap items-center gap-2 px-1 pt-1">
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
              <div className="flex items-end gap-1.5">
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
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon" className="size-10 shrink-0 rounded-full text-muted-foreground hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950" aria-label={t("ai.chat.attach")} title={t("ai.chat.attach")} disabled={chatMut.isPending}>
                    <Paperclip className="size-[18px]" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align={dir === "rtl" ? "end" : "start"} side="top" sideOffset={10} className="w-72 rounded-2xl border-emerald-900/10 p-2 shadow-xl">
                  <DropdownMenuLabel className="px-2 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                    {t("ai.chat.attachHint")}
                  </DropdownMenuLabel>
                  <DropdownMenuItem className="items-start gap-3 rounded-xl px-2 py-2" onSelect={() => documentInputRef.current?.click()}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"><FileText className="size-[18px]" aria-hidden="true" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{t("ai.chat.attachDocument")}</span>
                      <span className="text-[11px] text-muted-foreground">{t("ai.chat.attachDocumentHint")}</span>
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="items-start gap-3 rounded-xl px-2 py-2" onSelect={() => imageInputRef.current?.click()}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300"><Images className="size-[18px]" aria-hidden="true" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{t("ai.chat.attachPhotos")}</span>
                      <span className="text-[11px] text-muted-foreground">{t("ai.chat.attachPhotosHint")}</span>
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="my-1" />
                  <DropdownMenuItem className="items-start gap-3 rounded-xl px-2 py-2" onSelect={() => cameraInputRef.current?.click()}>
                    <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"><Camera className="size-[18px]" aria-hidden="true" /></span>
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium">{t("ai.chat.attachCamera")}</span>
                      <span className="text-[11px] text-muted-foreground">{t("ai.chat.attachCameraHint")}</span>
                    </span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Textarea
                ref={taRef}
                value={input}
                onChange={(event) => {
                  setInput(event.target.value);
                  autoGrow();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    sendMessage(input);
                  }
                }}
                placeholder={t("ai.chat.placeholder")}
                aria-label={t("ai.chat.placeholder")}
                rows={1}
                className="max-h-32 min-h-10 flex-1 resize-none overflow-y-auto border-0 bg-transparent px-2 py-2.5 shadow-none focus-visible:ring-0"
              />
              <Button type="submit" size="icon" className="size-10 shrink-0 rounded-full bg-emerald-600 text-white shadow-sm hover:bg-emerald-500" aria-label={t("ai.chat.send")} disabled={(input.trim() === "" && attachments.length === 0) || chatMut.isPending}>
                <SendHorizonal aria-hidden="true" className="rtl-flip" />
              </Button>
              </div>
            </div>
            <p className="mx-auto mt-2 max-w-5xl text-center text-[11px] text-muted-foreground">
              {t("ai.chat.composerHint")}
            </p>
          </form>

          {dragActive && (
            <div
              className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-background/80 p-6 backdrop-blur-[2px]"
              aria-hidden="true"
            >
              <div className="w-full max-w-sm rounded-3xl border-2 border-dashed border-emerald-600/60 bg-card/95 px-6 py-8 text-center shadow-xl">
                <span className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                  <UploadCloud className="size-6" aria-hidden="true" />
                </span>
                <p className="mt-3 text-base font-semibold text-forest-950">{t("ai.chat.dropTitle")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("ai.chat.dropHint", { count: MAX_ATTACHMENT_COUNT })}</p>
              </div>
            </div>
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
