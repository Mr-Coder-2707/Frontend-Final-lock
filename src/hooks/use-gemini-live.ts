"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { GoogleGenAI, Modality, type LiveServerMessage, type Session } from "@google/genai";
import { aiService } from "@/lib/ai/client";
import {
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  float32ToPcm16Base64,
  pcm16Base64ToFloat32,
} from "@/lib/ai/live-audio";
import { isVoiceExitCommand } from "@/lib/ai/voice-exit";
import type {
  VoiceError,
  VoiceLanguage,
  VoicePermissionState,
  VoiceState,
} from "@/lib/ai/voice-types";

const WAVEFORM_BARS = 24;
const ANALYSER_FFT_SIZE = 256;
const noopSubscribe = () => () => {};
const getMicSupportClient = () =>
  typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
const getFalseServer = () => false;

export interface VoiceAudioBands {
  bass: number;
  mid: number;
  treble: number;
}

const ZERO_BANDS: VoiceAudioBands = { bass: 0, mid: 0, treble: 0 };

function computeRmsFromTimeDomain(samples: Float32Array<ArrayBuffer>): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  return Math.min(1, rms * 3.2);
}

function sampleFrequencyBands(bins: Uint8Array<ArrayBuffer>): {
  bars: number[];
  bands: VoiceAudioBands;
} {
  const usable = Math.min(bins.length, 64);
  const bars: number[] = [];
  for (let i = 0; i < WAVEFORM_BARS; i++) {
    const start = Math.floor((i * usable) / WAVEFORM_BARS);
    const end = Math.max(start + 1, Math.floor(((i + 1) * usable) / WAVEFORM_BARS));
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += bins[j];
    }
    bars.push(Math.min(1, Math.max(0.08, sum / ((end - start) * 255))));
  }

  const avg = (from: number, to: number) => {
    const clampedTo = Math.min(bins.length, to);
    if (clampedTo <= from) return 0;
    let sum = 0;
    for (let i = from; i < clampedTo; i++) sum += bins[i];
    return Math.min(1, sum / ((clampedTo - from) * 255));
  };

  return {
    bars,
    bands: {
      bass: avg(0, 6),
      mid: avg(6, 22),
      treble: avg(22, 48),
    },
  };
}

export interface UseGeminiLiveOptions {
  conversationId: string | null;
  onConversationReady: (id: string, title: string) => void;
  onMessageCommitted: (message: {
    id: string;
    role: "user" | "assistant";
    content: string;
    createdAt: string;
  }) => void;
  onAssistantStreaming?: (text: string) => void;
  onExitCommand?: () => void;
}

export function useGeminiLive({
  conversationId,
  onConversationReady,
  onMessageCommitted,
  onAssistantStreaming,
  onExitCommand,
}: UseGeminiLiveOptions) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState<VoiceError | null>(null);
  const [permission, setPermission] = useState<VoicePermissionState>("unknown");
  const [language, setLanguage] = useState<VoiceLanguage>("auto");
  const [voiceName, setVoiceName] = useState<string>("Aoede");
  const [muted, setMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [volume, setVolume] = useState(1.0);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [lastUserTranscript, setLastUserTranscript] = useState("");
  const [liveAssistantText, setLiveAssistantText] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [audioBands, setAudioBands] = useState<VoiceAudioBands>(ZERO_BANDS);
  const [waveform, setWaveform] = useState<number[]>(() => Array(WAVEFORM_BARS).fill(0.08));
  const [connected, setConnected] = useState(false);

  const micSupported = useSyncExternalStore(noopSubscribe, getMicSupportClient, getFalseServer);

  const sessionRef = useRef<Session | null>(null);
  const activeConversationIdRef = useRef<string | null>(conversationId);
  const activeModelRef = useRef<string>("gemini-4-live");
  const tokenAbortRef = useRef<AbortController | null>(null);
  const isClosingRef = useRef(false);
  const isStartingRef = useRef(false);

  // Mic capture refs (16 kHz PCM -> Gemini)
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Native audio playback refs (Gemini 24 kHz PCM -> Speaker via AnalyserNode)
  const outputCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const scheduledSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlaybackTimeRef = useRef(0);

  // Real-time AnalyserNode animation loop refs
  const meterRafRef = useRef<number | null>(null);
  const smoothedLevelRef = useRef(0);
  const smoothedBandsRef = useRef<VoiceAudioBands>(ZERO_BANDS);
  const smoothedBarsRef = useRef<number[]>(Array(WAVEFORM_BARS).fill(0.08));
  const freqBufferRef = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const timeBufferRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const lastMeterUpdateRef = useRef(0);

  // Live transcript accumulation per turn
  const currentUserTurnRef = useRef("");
  const currentAssistantTurnRef = useRef("");
  const mutedRef = useRef(muted);
  const isPausedRef = useRef(isPaused);
  const volumeRef = useRef(volume);
  const stateRef = useRef<VoiceState>("idle");
  const interruptedTimerRef = useRef<number | null>(null);

  const onConversationReadyRef = useRef(onConversationReady);
  const onMessageCommittedRef = useRef(onMessageCommitted);
  const onAssistantStreamingRef = useRef(onAssistantStreaming);
  const onExitCommandRef = useRef(onExitCommand);
  const exitTriggeredRef = useRef(false);
  const disconnectRef = useRef<() => void>(() => {});

  useEffect(() => {
    activeConversationIdRef.current = conversationId;
  }, [conversationId]);
  useEffect(() => {
    mutedRef.current = muted;
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = muted ? 0 : volumeRef.current;
    }
  }, [muted]);
  useEffect(() => {
    volumeRef.current = volume;
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = mutedRef.current ? 0 : volume;
    }
  }, [volume]);
  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    onConversationReadyRef.current = onConversationReady;
  }, [onConversationReady]);
  useEffect(() => {
    onMessageCommittedRef.current = onMessageCommitted;
  }, [onMessageCommitted]);
  useEffect(() => {
    onAssistantStreamingRef.current = onAssistantStreaming;
  }, [onAssistantStreaming]);
  useEffect(() => {
    onExitCommandRef.current = onExitCommand;
  }, [onExitCommand]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((status) => {
        setPermission(status.state as VoicePermissionState);
        status.onchange = () => setPermission(status.state as VoicePermissionState);
      })
      .catch(() => {});
  }, []);

  const clearInterruptedTimer = useCallback(() => {
    if (interruptedTimerRef.current !== null) {
      window.clearTimeout(interruptedTimerRef.current);
      interruptedTimerRef.current = null;
    }
  }, []);

  const stopMeterLoop = useCallback(() => {
    if (meterRafRef.current !== null) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    smoothedLevelRef.current = 0;
    smoothedBandsRef.current = ZERO_BANDS;
    smoothedBarsRef.current = Array(WAVEFORM_BARS).fill(0.08);
    setAudioLevel(0);
    setAudioBands(ZERO_BANDS);
    setWaveform(Array(WAVEFORM_BARS).fill(0.08));
  }, []);

  const startMeterLoop = useCallback(() => {
    if (meterRafRef.current !== null) return;

    const tick = (now: number) => {
      if (isClosingRef.current) {
        meterRafRef.current = null;
        return;
      }

      const isPlayingGemini = scheduledSourcesRef.current.size > 0;
      const analyser = isPlayingGemini
        ? outputAnalyserRef.current
        : isPausedRef.current
          ? null
          : inputAnalyserRef.current;

      // Throttle React state updates to ~30 fps while keeping RAF smoothing silky
      if (now - lastMeterUpdateRef.current >= 32) {
        lastMeterUpdateRef.current = now;

        if (analyser) {
          const binCount = analyser.frequencyBinCount;
          if (!freqBufferRef.current || freqBufferRef.current.length !== binCount) {
            freqBufferRef.current = new Uint8Array(new ArrayBuffer(binCount));
          }
          if (!timeBufferRef.current || timeBufferRef.current.length !== analyser.fftSize) {
            timeBufferRef.current = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
          }

          analyser.getByteFrequencyData(freqBufferRef.current);
          analyser.getFloatTimeDomainData(timeBufferRef.current);

          const rawLevel = computeRmsFromTimeDomain(timeBufferRef.current);
          const { bars: rawBars, bands: rawBands } = sampleFrequencyBands(freqBufferRef.current);

          // Exponential smoothing for organic geometric motion
          const alpha = isPlayingGemini ? 0.38 : 0.32;
          const nextLevel = smoothedLevelRef.current * (1 - alpha) + rawLevel * alpha;
          smoothedLevelRef.current = nextLevel < 0.004 ? 0 : nextLevel;

          const prevBands = smoothedBandsRef.current;
          const nextBands: VoiceAudioBands = {
            bass: prevBands.bass * (1 - alpha) + rawBands.bass * alpha,
            mid: prevBands.mid * (1 - alpha) + rawBands.mid * alpha,
            treble: prevBands.treble * (1 - alpha) + rawBands.treble * alpha,
          };
          smoothedBandsRef.current = nextBands;

          const nextBars = smoothedBarsRef.current.map(
            (prev, idx) => prev * (1 - alpha) + rawBars[idx] * alpha,
          );
          smoothedBarsRef.current = nextBars;

          setAudioLevel(smoothedLevelRef.current);
          setAudioBands(nextBands);
          setWaveform(nextBars);
        } else {
          // Smooth decay to rest when paused or between sources
          const decayed = smoothedLevelRef.current * 0.82;
          if (decayed > 0.004) {
            smoothedLevelRef.current = decayed;
            smoothedBandsRef.current = {
              bass: smoothedBandsRef.current.bass * 0.82,
              mid: smoothedBandsRef.current.mid * 0.82,
              treble: smoothedBandsRef.current.treble * 0.82,
            };
            smoothedBarsRef.current = smoothedBarsRef.current.map(
              (v) => 0.08 + (v - 0.08) * 0.8,
            );
            setAudioLevel(smoothedLevelRef.current);
            setAudioBands(smoothedBandsRef.current);
            setWaveform(smoothedBarsRef.current);
          } else if (smoothedLevelRef.current !== 0) {
            smoothedLevelRef.current = 0;
            smoothedBandsRef.current = ZERO_BANDS;
            smoothedBarsRef.current = Array(WAVEFORM_BARS).fill(0.08);
            setAudioLevel(0);
            setAudioBands(ZERO_BANDS);
            setWaveform(smoothedBarsRef.current);
          }
        }
      }

      meterRafRef.current = window.requestAnimationFrame(tick);
    };

    lastMeterUpdateRef.current = 0;
    meterRafRef.current = window.requestAnimationFrame(tick);
  }, []);

  const stopAllPlayback = useCallback(() => {
    for (const source of scheduledSourcesRef.current) {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Ignore already-ended nodes
      }
    }
    scheduledSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextPlaybackTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextPlaybackTimeRef.current = 0;
    }
    smoothedLevelRef.current = 0;
    smoothedBandsRef.current = ZERO_BANDS;
    setAudioLevel(0);
    setAudioBands(ZERO_BANDS);
  }, []);

  const stopMicCapture = useCallback(() => {
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {}
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (inputAnalyserRef.current) {
      try {
        inputAnalyserRef.current.disconnect();
      } catch {}
      inputAnalyserRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {}
      sourceNodeRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((track) => track.stop());
      micStreamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
  }, []);

  const ensureOutputContext = useCallback(() => {
    if (outputCtxRef.current && outputCtxRef.current.state !== "closed") {
      if (outputCtxRef.current.state === "suspended") {
        void outputCtxRef.current.resume().catch(() => {});
      }
      return outputCtxRef.current;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
    const gain = ctx.createGain();
    gain.gain.value = mutedRef.current ? 0 : volumeRef.current;

    // Route the single playback stream through AnalyserNode -> destination
    const analyser = ctx.createAnalyser();
    analyser.fftSize = ANALYSER_FFT_SIZE;
    analyser.smoothingTimeConstant = 0.72;
    gain.connect(analyser);
    analyser.connect(ctx.destination);

    outputCtxRef.current = ctx;
    gainNodeRef.current = gain;
    outputAnalyserRef.current = analyser;
    nextPlaybackTimeRef.current = ctx.currentTime;
    return ctx;
  }, []);

  const scheduleAudioChunk = useCallback(
    (base64Pcm: string) => {
      try {
        const samples = pcm16Base64ToFloat32(base64Pcm);
        if (samples.length === 0) return;

        const ctx = ensureOutputContext();
        const buffer = ctx.createBuffer(1, samples.length, LIVE_OUTPUT_SAMPLE_RATE);
        buffer.getChannelData(0).set(samples);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gainNodeRef.current ?? ctx.destination);

        const startAt = Math.max(ctx.currentTime + 0.015, nextPlaybackTimeRef.current);
        source.start(startAt);
        nextPlaybackTimeRef.current = startAt + buffer.duration;
        scheduledSourcesRef.current.add(source);

        setState("speaking");
        startMeterLoop();

        source.onended = () => {
          scheduledSourcesRef.current.delete(source);
          if (scheduledSourcesRef.current.size === 0 && !isClosingRef.current) {
            setState((prev) => (prev === "speaking" ? "listening" : prev));
          }
        };
      } catch {
        // Ignore malformed individual audio packet
      }
    },
    [ensureOutputContext, startMeterLoop],
  );

  const persistTurnTranscripts = useCallback(async () => {
    const convId = activeConversationIdRef.current;
    const userText = currentUserTurnRef.current.trim();
    const assistantText = currentAssistantTurnRef.current.trim();
    currentUserTurnRef.current = "";
    currentAssistantTurnRef.current = "";

    if (!convId) return;

    if (userText) {
      setLastUserTranscript(userText);
      setInterimTranscript("");
      try {
        const saved = await aiService.saveLiveMessage({
          conversationId: convId,
          role: "user",
          content: userText,
        });
        onMessageCommittedRef.current({
          id: saved.id,
          role: "user",
          content: userText,
          createdAt: new Date().toISOString(),
        });
        onConversationReadyRef.current(saved.conversationId, saved.title);
      } catch {
        // Non-fatal persistence error; keep live session alive
      }
    }

    if (assistantText) {
      try {
        const saved = await aiService.saveLiveMessage({
          conversationId: convId,
          role: "assistant",
          content: assistantText,
          model: activeModelRef.current,
        });
        onMessageCommittedRef.current({
          id: saved.id,
          role: "assistant",
          content: assistantText,
          createdAt: new Date().toISOString(),
        });
      } catch {
        // Non-fatal persistence error
      }
    }
  }, []);

  const handleServerMessage = useCallback(
    (msg: LiveServerMessage) => {
      const serverContent = msg.serverContent;
      if (!serverContent) return;

      // Immediate barge-in interruption from Gemini VAD
      if (serverContent.interrupted) {
        stopAllPlayback();
        clearInterruptedTimer();
        setState("interrupted");
        interruptedTimerRef.current = window.setTimeout(() => {
          if (!isClosingRef.current && sessionRef.current) {
            setState("listening");
          }
        }, 700);
        return;
      }

      // Live user input transcription
      const inText = serverContent.inputTranscription?.text;
      if (inText) {
        currentUserTurnRef.current = `${currentUserTurnRef.current}${inText}`;
        const trimmedUser = currentUserTurnRef.current.trim();
        setInterimTranscript(trimmedUser);

        if (!exitTriggeredRef.current && isVoiceExitCommand(trimmedUser)) {
          exitTriggeredRef.current = true;
          disconnectRef.current();
          onExitCommandRef.current?.();
          return;
        }
      }

      // Live assistant output transcription
      const outText = serverContent.outputTranscription?.text;
      if (outText) {
        currentAssistantTurnRef.current = `${currentAssistantTurnRef.current}${outText}`;
        const trimmed = currentAssistantTurnRef.current.trim();
        setLiveAssistantText(trimmed);
        onAssistantStreamingRef.current?.(trimmed);
      }

      // Native 24 kHz PCM audio output
      const parts = serverContent.modelTurn?.parts ?? [];
      for (const part of parts) {
        const data = part.inlineData?.data;
        const mime = part.inlineData?.mimeType ?? "";
        if (data && mime.startsWith("audio/pcm")) {
          scheduleAudioChunk(data);
        }
      }

      // Commit finalized turn transcripts when Gemini finishes its turn
      if (serverContent.turnComplete) {
        void persistTurnTranscripts();
        if (scheduledSourcesRef.current.size === 0 && !isClosingRef.current) {
          setState("listening");
        }
      }
    },
    [clearInterruptedTimer, persistTurnTranscripts, scheduleAudioChunk, stopAllPlayback],
  );

  const disconnect = useCallback(() => {
    isClosingRef.current = true;
    isStartingRef.current = false;
    clearInterruptedTimer();
    stopMeterLoop();
    if (tokenAbortRef.current) {
      tokenAbortRef.current.abort();
      tokenAbortRef.current = null;
    }
    stopAllPlayback();
    stopMicCapture();
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {}
      sessionRef.current = null;
    }
    if (outputAnalyserRef.current) {
      try {
        outputAnalyserRef.current.disconnect();
      } catch {}
      outputAnalyserRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
      gainNodeRef.current = null;
    }
    currentUserTurnRef.current = "";
    currentAssistantTurnRef.current = "";
    setConnected(false);
    setInterimTranscript("");
    setIsPaused(false);
    setError(null);
    setState("idle");
  }, [clearInterruptedTimer, stopAllPlayback, stopMeterLoop, stopMicCapture]);

  useEffect(() => {
    disconnectRef.current = disconnect;
  }, [disconnect]);

  const togglePause = useCallback(() => {
    const next = !isPausedRef.current;
    isPausedRef.current = next;
    setIsPaused(next);

    // Immediately disable or re-enable physical microphone tracks
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !next;
      });
    }

    if (next) {
      // Tell Gemini Live the user stopped streaming audio
      try {
        sessionRef.current?.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // Ignore if session is closing
      }
      // Actually pause Gemini audio playback if it is currently speaking
      if (outputCtxRef.current && outputCtxRef.current.state === "running") {
        void outputCtxRef.current.suspend().catch(() => {});
      }
    } else {
      // Resume Gemini audio playback if it was paused mid-speech
      if (outputCtxRef.current && outputCtxRef.current.state === "suspended") {
        void outputCtxRef.current.resume().catch(() => {});
      }
      if (sessionRef.current && !isClosingRef.current) {
        setState(scheduledSourcesRef.current.size > 0 ? "speaking" : "listening");
      }
    }
  }, []);

  const stopAndSubmit = useCallback(() => {
    if (!sessionRef.current || isClosingRef.current) return;
    isPausedRef.current = true;
    setIsPaused(true);
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = false;
      });
    }
    try {
      sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
    } catch {
      // Ignore if socket closed
    }
    setState("thinking");
  }, []);

  const startSession = useCallback(async () => {
    if (sessionRef.current) {
      // If session is open and paused, resume cleanly
      if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsPaused(false);
        if (micStreamRef.current) {
          micStreamRef.current.getAudioTracks().forEach((track) => {
            track.enabled = true;
          });
        }
        if (outputCtxRef.current && outputCtxRef.current.state === "suspended") {
          void outputCtxRef.current.resume().catch(() => {});
        }
        setState(scheduledSourcesRef.current.size > 0 ? "speaking" : "listening");
      }
      return;
    }
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    isClosingRef.current = false;
    exitTriggeredRef.current = false;
    clearInterruptedTimer();
    setError(null);
    isPausedRef.current = false;
    setIsPaused(false);
    setState("processing");

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setPermission("unsupported");
      setError({ code: "STT_UNSUPPORTED", messageKey: "ai.voice.errors.sttUnsupported" });
      setState("error");
      return;
    }

    // 1. Request microphone access strictly on user interaction
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      setPermission("granted");
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setPermission("denied");
        setError({ code: "MIC_PERMISSION_DENIED", messageKey: "ai.voice.errors.micDenied" });
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        setError({ code: "MIC_NOT_FOUND", messageKey: "ai.voice.errors.micNotFound" });
      } else {
        setError({ code: "STT_ERROR", messageKey: "ai.voice.errors.micGeneric" });
      }
      setState("error");
      return;
    }

    micStreamRef.current = stream;

    // 2. Mint a single-use ephemeral token from the authenticated CARBONA backend
    const abortController = new AbortController();
    tokenAbortRef.current = abortController;
    let tokenData: Awaited<ReturnType<typeof aiService.createLiveToken>>;
    try {
      tokenData = await aiService.createLiveToken(
        {
          conversationId: activeConversationIdRef.current ?? undefined,
          language,
          voiceName,
        },
        abortController.signal,
      );
    } catch (err) {
      stopMicCapture();
      if (abortController.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
        return;
      }
      setError({ code: "AI_ERROR", messageKey: "ai.voice.errors.aiError" });
      setState("error");
      return;
    } finally {
      tokenAbortRef.current = null;
    }

    if (isClosingRef.current) {
      stopMicCapture();
      return;
    }

    activeConversationIdRef.current = tokenData.conversationId;
    activeModelRef.current = tokenData.model.replace(/^models\//, "");
    onConversationReadyRef.current(tokenData.conversationId, tokenData.title);

    // 3. Connect directly to Gemini Live API WebSocket with the ephemeral token
    try {
      ensureOutputContext();
      const ai = new GoogleGenAI({
        apiKey: tokenData.token,
        httpOptions: { apiVersion: "v1beta" },
      });

      const session = await ai.live.connect({
        model: tokenData.model,
        config: {
          responseModalities: [Modality.AUDIO],
        },
        callbacks: {
          onopen: () => {
            if (isClosingRef.current) return;
            setConnected(true);
            setState("listening");
          },
          onmessage: (msg) => {
            if (isClosingRef.current) return;
            handleServerMessage(msg);
          },
          onerror: () => {
            if (isClosingRef.current) return;
            setError({ code: "NETWORK_ERROR", messageKey: "ai.voice.errors.networkError" });
            setState("error");
          },
          onclose: () => {
            if (isClosingRef.current) return;
            setConnected(false);
            stopMeterLoop();
            stopAllPlayback();
            stopMicCapture();
            sessionRef.current = null;
            setState((prev) => (prev === "error" ? prev : "idle"));
          },
        },
      });

      if (isClosingRef.current) {
        session.close();
        stopMicCapture();
        return;
      }

      sessionRef.current = session;

      // 4. Stream 16 kHz PCM mic audio continuously to Gemini Live API
      // and tap the same stream with an AnalyserNode for real-time listening visuals
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: LIVE_INPUT_SAMPLE_RATE });
      inputCtxRef.current = inputCtx;

      const source = inputCtx.createMediaStreamSource(stream);
      sourceNodeRef.current = source;

      const inputAnalyser = inputCtx.createAnalyser();
      inputAnalyser.fftSize = ANALYSER_FFT_SIZE;
      inputAnalyser.smoothingTimeConstant = 0.72;
      inputAnalyserRef.current = inputAnalyser;

      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      processor.onaudioprocess = (event) => {
        if (isClosingRef.current || isPausedRef.current || !sessionRef.current) return;
        const input = event.inputBuffer.getChannelData(0);

        try {
          const base64 = float32ToPcm16Base64(input, inputCtx.sampleRate);
          sessionRef.current.sendRealtimeInput({
            audio: {
              data: base64,
              mimeType: `audio/pcm;rate=${LIVE_INPUT_SAMPLE_RATE}`,
            },
          });
        } catch {
          // Ignore send errors on closing socket
        }
      };

      source.connect(inputAnalyser);
      inputAnalyser.connect(processor);
      processor.connect(inputCtx.destination);
      isStartingRef.current = false;
      startMeterLoop();
      setConnected(true);
      setState("listening");
    } catch {
      isStartingRef.current = false;
      stopMeterLoop();
      stopAllPlayback();
      stopMicCapture();
      setError({ code: "AI_ERROR", messageKey: "ai.voice.errors.aiError" });
      setState("error");
    }
  }, [
    clearInterruptedTimer,
    ensureOutputContext,
    handleServerMessage,
    language,
    startMeterLoop,
    stopAllPlayback,
    stopMeterLoop,
    stopMicCapture,
    voiceName,
  ]);

  const interrupt = useCallback(() => {
    stopAllPlayback();
    clearInterruptedTimer();
    setState("interrupted");
    interruptedTimerRef.current = window.setTimeout(() => {
      if (!isClosingRef.current && sessionRef.current) {
        setState("listening");
      } else {
        setState("idle");
      }
    }, 650);
  }, [clearInterruptedTimer, stopAllPlayback]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => !prev);
  }, []);

  // Guaranteed cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    state,
    error,
    permission,
    language,
    voiceName,
    muted,
    isPaused,
    volume,
    interimTranscript,
    lastUserTranscript,
    liveAssistantText,
    audioLevel,
    audioBands,
    waveform,
    connected,
    micSupported,
    setLanguage,
    setVoiceName,
    setVolume,
    startSession,
    disconnect,
    interrupt,
    stopAndSubmit,
    togglePause,
    toggleMute,
  };
}
