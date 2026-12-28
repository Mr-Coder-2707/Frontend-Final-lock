"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Globe,
  History,
  MessageSquareText,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AiMessageContent } from "@/components/app/ai-message-content";
import { VoiceOrb } from "@/components/app/voice-orb";
import { formatVoiceLangLabel } from "@/lib/ai/voice-text";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import type { VoiceAudioBands } from "@/hooks/use-gemini-live";
import type { AiMessage } from "@/lib/api/types";
import type {
  VoiceError,
  VoiceLanguage,
  VoicePermissionState,
  VoiceState,
} from "@/lib/ai/voice-types";

type ChatUiMessage = AiMessage & { streamingStatus?: "preparing" | "streaming" | "completed" | "error" | "cancelled" };

export interface VoiceChatViewProps {
  messages: ChatUiMessage[];
  state: VoiceState;
  error: VoiceError | null;
  permission: VoicePermissionState;
  language: VoiceLanguage;
  interimTranscript: string;
  lastUserTranscript: string;
  isPaused: boolean;
  muted: boolean;
  rate: number;
  volume: number;
  continuousMode: boolean;
  voices: SpeechSynthesisVoice[];
  preferredVoiceURI: string | null;
  audioLevel: number;
  audioBands?: VoiceAudioBands;
  waveform: number[];
  sttSupported: boolean;
  ttsSupported: boolean;
  isAiPending: boolean;
  onLanguageChange: (lang: VoiceLanguage) => void;
  onRateChange: (rate: number) => void;
  onVolumeChange: (volume: number) => void;
  onContinuousModeChange: (value: boolean) => void;
  onPreferredVoiceChange: (uri: string | null) => void;
  onStartListening: () => void;
  onStopAndSubmit: () => void;
  onTogglePause: () => void;
  onInterrupt: () => void;
  onEndConversation: () => void;
  onReplayLast: (fallbackText?: string) => void;
  onToggleMute: () => void;
  onSwitchToText: () => void;
  onOpenHistory: () => void;
}

const STATE_LABEL_KEYS: Record<VoiceState, string> = {
  idle: "ai.voice.states.idle",
  listening: "ai.voice.states.listening",
  processing: "ai.voice.states.processing",
  thinking: "ai.voice.states.thinking",
  speaking: "ai.voice.states.speaking",
  interrupted: "ai.voice.states.interrupted",
  error: "ai.voice.states.error",
};

export function VoiceChatView({
  messages,
  state,
  error,
  permission,
  language,
  interimTranscript,
  lastUserTranscript,
  isPaused,
  muted,
  rate,
  volume,
  continuousMode,
  voices,
  preferredVoiceURI,
  audioLevel,
  audioBands,
  waveform,
  sttSupported,
  ttsSupported,
  isAiPending,
  onLanguageChange,
  onRateChange,
  onVolumeChange,
  onContinuousModeChange,
  onPreferredVoiceChange,
  onStartListening,
  onStopAndSubmit,
  onTogglePause,
  onInterrupt,
  onEndConversation,
  onReplayLast,
  onToggleMute,
  onSwitchToText,
  onOpenHistory,
}: VoiceChatViewProps) {
  const { t, dir } = useI18n();
  const [showTranscript, setShowTranscript] = useState(false);

  const lastAssistant = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.role === "assistant") return messages[i];
    }
    return undefined;
  }, [messages]);

  const sortedVoices = useMemo(() => {
    return [...voices]
      .filter((v) => /^(ar|en)/i.test(v.lang))
      .sort((a, b) => {
        const aAr = a.lang.toLowerCase().startsWith("ar") ? 0 : 1;
        const bAr = b.lang.toLowerCase().startsWith("ar") ? 0 : 1;
        if (aAr !== bAr) return aAr - bAr;
        return a.name.localeCompare(b.name);
      });
  }, [voices]);

  const isBusySpeakingOrThinking =
    state === "speaking" || state === "thinking" || state === "processing" || isAiPending;

  function handleOrbClick() {
    if (isPaused) {
      onTogglePause();
    } else if (state === "listening") {
      onStopAndSubmit();
    } else if (isBusySpeakingOrThinking) {
      onInterrupt();
    } else {
      onStartListening();
    }
  }

  const orbAriaLabel =
    state === "listening"
      ? t("ai.voice.controls.stopListening")
      : isBusySpeakingOrThinking
        ? t("ai.voice.controls.interrupt")
        : t("ai.voice.controls.startListening");

  const activeUserLine = interimTranscript || lastUserTranscript;

  return (
    <div dir={dir} className="relative flex min-h-0 flex-1 flex-col bg-background">
      {/* Minimal floating corner controls — no redundant second navbar */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute start-3 top-3 z-10 size-8 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
        onClick={onOpenHistory}
        aria-label={t("ai.history.title")}
      >
        <History className="size-4" aria-hidden="true" />
      </Button>

      <div className="absolute end-3 top-3 z-10 flex items-center gap-0.5 sm:end-5">
        {/* Language selector */}
        <Select value={language} onValueChange={(v) => onLanguageChange(v as VoiceLanguage)}>
          <SelectTrigger
            aria-label={t("ai.voice.language.label")}
            className="h-8 w-auto gap-1.5 rounded-lg border-transparent bg-transparent px-2 text-xs text-muted-foreground shadow-none hover:bg-accent/80 hover:text-foreground focus:ring-0"
          >
            <Globe className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline"><SelectValue /></span>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="auto">{t("ai.voice.language.auto")}</SelectItem>
            <SelectItem value="ar-EG">{t("ai.voice.language.arEg")}</SelectItem>
            <SelectItem value="ar-SA">{t("ai.voice.language.arSa")}</SelectItem>
            <SelectItem value="en-US">{t("ai.voice.language.enUs")}</SelectItem>
            <SelectItem value="en-GB">{t("ai.voice.language.enGb")}</SelectItem>
          </SelectContent>
        </Select>

        {/* Voice settings popover */}
        <Popover>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 rounded-lg text-muted-foreground hover:bg-accent/80 hover:text-foreground"
                  aria-label={t("ai.voice.settings.title")}
                >
                  <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="bottom">{t("ai.voice.settings.title")}</TooltipContent>
          </Tooltip>
            <PopoverContent align="end" className="w-72 space-y-4 rounded-2xl p-4">
              <div className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {t("ai.voice.settings.title")}
              </div>

              {/* Voice picker */}
              {ttsSupported && sortedVoices.length > 0 && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-foreground">
                    {t("ai.voice.settings.voice")}
                  </label>
                  <Select
                    value={preferredVoiceURI ?? "auto"}
                    onValueChange={(val) => onPreferredVoiceChange(val === "auto" ? null : val)}
                  >
                    <SelectTrigger className="h-9 w-full text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-60">
                      <SelectItem value="auto">{t("ai.voice.settings.autoVoice")}</SelectItem>
                      {sortedVoices.map((voice) => (
                        <SelectItem key={voice.voiceURI} value={voice.voiceURI} className="text-xs">
                          <span className="truncate">
                            {voice.name} · {formatVoiceLangLabel(voice.lang)}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Speaking speed */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="carbona-voice-rate" className="font-medium text-foreground">
                    {t("ai.voice.settings.speed")}
                  </label>
                  <span className="tabular-nums text-muted-foreground">{rate.toFixed(2)}×</span>
                </div>
                <input
                  id="carbona-voice-rate"
                  type="range"
                  min={0.75}
                  max={1.5}
                  step={0.05}
                  value={rate}
                  onChange={(e) => onRateChange(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-muted accent-[var(--forest-800)]"
                />
              </div>

              {/* Volume */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="carbona-voice-volume" className="font-medium text-foreground">
                    {t("ai.voice.settings.volume")}
                  </label>
                  <span className="tabular-nums text-muted-foreground">
                    {Math.round(volume * 100)}%
                  </span>
                </div>
                <input
                  id="carbona-voice-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={volume}
                  onChange={(e) => onVolumeChange(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-muted accent-[var(--forest-800)]"
                />
              </div>

              {/* Hands-free continuous conversation */}
              <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">
                    {t("ai.voice.settings.continuous")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {t("ai.voice.settings.continuousHint")}
                  </p>
                </div>
                <Switch
                  checked={continuousMode}
                  onCheckedChange={onContinuousModeChange}
                  aria-label={t("ai.voice.settings.continuous")}
                />
              </div>
            </PopoverContent>
          </Popover>

        {/* Toggle transcript drawer */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                "size-8 rounded-lg text-muted-foreground hover:bg-accent/80 hover:text-foreground",
                showTranscript && "bg-accent text-foreground",
              )}
              onClick={() => setShowTranscript((prev) => !prev)}
              aria-pressed={showTranscript}
              aria-label={t("ai.voice.transcript.toggle")}
            >
              <History className="size-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("ai.voice.transcript.toggle")}</TooltipContent>
        </Tooltip>

        {/* Switch to text mode */}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 rounded-lg text-muted-foreground hover:bg-accent/80 hover:text-foreground"
              onClick={onSwitchToText}
              aria-label={t("ai.voice.switchToText")}
            >
              <MessageSquareText className="size-3.5" aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t("ai.voice.switchToText")}</TooltipContent>
        </Tooltip>
      </div>

      {/* Main content area */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Central Voice Stage */}
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-hidden px-4 pb-4 pt-10 sm:px-8 sm:pb-5 sm:pt-4">
          {/* Permission / Unsupported / Error banners */}
          <div className="w-full max-w-2xl shrink-0 space-y-2">
            {!sttSupported && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-amber-500/35 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-medium">{t("ai.voice.errors.sttUnsupported")}</p>
                </div>
                <Button size="sm" variant="outline" className="h-7 rounded-full text-xs" onClick={onSwitchToText}>
                  {t("ai.voice.switchToText")}
                </Button>
              </div>
            )}

            {permission === "denied" && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-xs text-destructive"
              >
                <MicOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p className="flex-1">{t("ai.voice.errors.micDenied")}</p>
              </div>
            )}

            {error && permission !== "denied" && sttSupported && (
              <div
                role="alert"
                className="flex items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 px-4 py-2.5 text-xs text-destructive"
              >
                <span className="flex items-center gap-2">
                  <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
                  {t(error.messageKey)}
                </span>
                <Button size="sm" variant="outline" className="h-7 rounded-full text-xs" onClick={onStartListening}>
                  {t("ai.voice.controls.retry")}
                </Button>
              </div>
            )}
          </div>

          {/* Center Orb + Live Readouts (internally scrollable so bottom dock never clips) */}
          <div className="flex min-h-0 w-full flex-1 flex-col items-center overflow-y-auto scroll-slim py-2 text-center">
            <div className="my-auto flex w-full max-w-2xl flex-col items-center gap-3 sm:gap-4">
              <VoiceOrb
                state={state}
                audioLevel={audioLevel}
                audioBands={audioBands}
                waveform={waveform}
                isPaused={isPaused}
                onClick={handleOrbClick}
                ariaLabel={orbAriaLabel}
              />

              {/* Status headline */}
              <div className="space-y-1">
                <p className="text-base font-semibold tracking-tight text-foreground sm:text-lg" aria-live="polite">
                  {isPaused ? t("ai.voice.states.paused") : t(STATE_LABEL_KEYS[state])}
                </p>
                <p className="text-xs text-muted-foreground">
                  {state === "idle"
                    ? t("ai.voice.hints.idle")
                    : state === "listening"
                      ? t("ai.voice.hints.listening")
                      : state === "speaking" || state === "thinking"
                        ? t("ai.voice.hints.speaking")
                        : t("ai.voice.hints.ready")}
                </p>
              </div>

              {/* Clean Live Caption Readouts */}
              {(activeUserLine || lastAssistant) && (
                <div className="mt-1 w-full max-w-xl divide-y divide-border/50 border-t border-border/50 pt-2.5">
                  {activeUserLine && (
                    <div className="pb-2.5 text-center">
                      <p className="mb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                        {interimTranscript ? t("ai.voice.transcript.liveYou") : t("ai.chat.you")}
                      </p>
                      <p
                        dir="auto"
                        className={cn(
                          "text-sm font-medium leading-relaxed text-foreground",
                          interimTranscript && "text-foreground/75",
                        )}
                      >
                        {activeUserLine}
                      </p>
                    </div>
                  )}

                  {lastAssistant && (
                    <div className={cn("text-start", activeUserLine && "pt-2.5")}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
                          {t("ai.title")}
                        </span>
                        {lastAssistant.streamingStatus !== "preparing" &&
                          lastAssistant.streamingStatus !== "streaming" &&
                          lastAssistant.content && (
                            <button
                              type="button"
                              onClick={() => onReplayLast(lastAssistant.content)}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                              aria-label={t("ai.voice.controls.replay")}
                            >
                              <RotateCcw className="size-3" aria-hidden="true" />
                              {t("ai.voice.controls.replay")}
                            </button>
                          )}
                      </div>
                      <div className="max-h-24 overflow-y-auto scroll-slim text-sm leading-relaxed text-foreground/90 sm:max-h-32" aria-live="polite">
                        {lastAssistant.content ? (
                          <AiMessageContent content={lastAssistant.content} />
                        ) : (
                          <span className="text-muted-foreground">{t("ai.chat.preparing")}</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Primary Controls Dock (always visible at bottom of viewport) */}
          <div className="flex shrink-0 items-center justify-center pt-2 sm:pt-3">
            <div className="inline-flex items-center gap-1 rounded-2xl border border-border/80 bg-card/95 p-1.5 shadow-[0_4px_20px_rgba(15,61,46,0.06)] backdrop-blur-sm">
              {/* Mute / Unmute speaker */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onToggleMute}
                    disabled={!ttsSupported}
                    aria-label={muted ? t("ai.voice.controls.unmute") : t("ai.voice.controls.mute")}
                    aria-pressed={muted}
                    className={cn(
                      "size-10 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground",
                      muted && "bg-amber-500/10 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300",
                    )}
                  >
                    {muted ? <VolumeX className="size-[18px]" aria-hidden="true" /> : <Volume2 className="size-[18px]" aria-hidden="true" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{muted ? t("ai.voice.controls.unmute") : t("ai.voice.controls.mute")}</TooltipContent>
              </Tooltip>

              {/* Pause / Resume when listening or speaking */}
              {(state === "listening" || state === "speaking") && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={onTogglePause}
                      aria-label={isPaused ? t("ai.voice.controls.resume") : t("ai.voice.controls.pause")}
                      className="size-10 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      {isPaused ? <Play className="size-[18px]" aria-hidden="true" /> : <Pause className="size-[18px]" aria-hidden="true" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{isPaused ? t("ai.voice.controls.resume") : t("ai.voice.controls.pause")}</TooltipContent>
                </Tooltip>
              )}

              {/* Replay last response */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => onReplayLast(lastAssistant?.content)}
                    disabled={!ttsSupported || !lastAssistant?.content}
                    aria-label={t("ai.voice.controls.replay")}
                    className="size-10 rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <RotateCcw className="size-[17px]" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("ai.voice.controls.replay")}</TooltipContent>
              </Tooltip>

              <span className="mx-1 h-6 w-px bg-border" aria-hidden="true" />

              {/* Main action button */}
              {isPaused ? (
                <Button
                  type="button"
                  onClick={onTogglePause}
                  className="h-10 gap-2 rounded-xl bg-forest-900 px-5 text-sm font-semibold text-[#f9f5ec] shadow-none hover:bg-forest-800"
                >
                  <Mic className="size-4" aria-hidden="true" />
                  {t("ai.voice.controls.resume")}
                </Button>
              ) : state === "listening" ? (
                <Button
                  type="button"
                  onClick={onStopAndSubmit}
                  className="h-10 gap-2 rounded-xl bg-[#b99a62] px-5 text-sm font-semibold text-[#0b2923] shadow-none hover:bg-[#b99a62]/90"
                >
                  <Square className="size-3.5 fill-current" aria-hidden="true" />
                  {t("ai.voice.controls.stopAndSend")}
                </Button>
              ) : isBusySpeakingOrThinking ? (
                <Button
                  type="button"
                  onClick={onInterrupt}
                  className="h-10 gap-2 rounded-xl bg-forest-900 px-5 text-sm font-semibold text-[#f9f5ec] shadow-none hover:bg-forest-800"
                >
                  <Square className="size-3.5 fill-current" aria-hidden="true" />
                  {t("ai.voice.controls.interrupt")}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={onStartListening}
                  disabled={!sttSupported}
                  className="h-10 gap-2 rounded-xl bg-forest-900 px-5 text-sm font-semibold text-[#f9f5ec] shadow-none hover:bg-forest-800"
                >
                  <Mic className="size-4" aria-hidden="true" />
                  {t("ai.voice.controls.startListening")}
                </Button>
              )}

              {/* End conversation */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={onEndConversation}
                    aria-label={t("ai.voice.controls.end")}
                    className="ms-1 size-10 rounded-xl bg-destructive/10 text-destructive hover:bg-destructive hover:text-white"
                  >
                    <PhoneOff className="size-[17px]" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{t("ai.voice.controls.end")}</TooltipContent>
              </Tooltip>
            </div>
          </div>
        </div>

        {/* Optional Transcript Side Panel */}
        {showTranscript && (
          <aside
            aria-label={t("ai.voice.transcript.title")}
            className="flex max-h-64 shrink-0 flex-col border-t border-border/70 bg-card/60 lg:max-h-none lg:w-80 lg:border-s lg:border-t-0 xl:w-96"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-border/60 px-4 py-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {t("ai.voice.transcript.title")}
              </h2>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {messages.length}
              </span>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto scroll-slim p-4">
              {messages.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  {t("ai.voice.transcript.empty")}
                </p>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed",
                      msg.role === "user"
                        ? "ms-6 bg-forest-800 text-[#f9f5ec]"
                        : "me-4 border border-border/70 bg-card text-foreground",
                    )}
                  >
                    <p
                      className={cn(
                        "mb-1 text-[10px] font-semibold uppercase tracking-[0.08em]",
                        msg.role === "user" ? "text-[#f9f5ec]/70" : "text-muted-foreground",
                      )}
                    >
                      {msg.role === "user" ? t("ai.chat.you") : t("ai.title")}
                    </p>
                    {msg.role === "assistant" ? (
                      <AiMessageContent content={msg.content || t("ai.chat.preparing")} />
                    ) : (
                      <p dir="auto" className="whitespace-pre-wrap">
                        {msg.content}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
