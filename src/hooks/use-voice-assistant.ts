"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { aiService } from "@/lib/ai/client";
import {
  detectTextLanguage,
  extractSpeakableChunks,
  pickBestVoice,
  resolveRecognitionLang,
  sanitizeForSpeech,
} from "@/lib/ai/voice-text";
import type {
  VoiceError,
  VoiceLanguage,
  VoicePermissionState,
  VoiceState,
} from "@/lib/ai/voice-types";

const WAVEFORM_BARS = 24;
const SPEECH_RMS_THRESHOLD = 0.045;
const SILENCE_AUTO_STOP_MS = 1500;
const MIN_RECORDING_MS = 500;
const MAX_RECORDING_MS = 60_000;

const noopSubscribe = () => () => {};
const getSttSupportClient = () =>
  typeof navigator !== "undefined" &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  typeof MediaRecorder !== "undefined";
const getTtsSupportClient = () =>
  typeof window !== "undefined" && "speechSynthesis" in window;
const getFalseServer = () => false;

function pickSupportedRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "audio/webm";
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("AUDIO_READ_FAILED"));
        return;
      }
      const comma = reader.result.indexOf(",");
      resolve(comma >= 0 ? reader.result.slice(comma + 1) : reader.result);
    };
    reader.onerror = () => reject(new Error("AUDIO_READ_FAILED"));
    reader.readAsDataURL(blob);
  });
}

export interface UseVoiceAssistantOptions {
  appLocale: "ar" | "en";
  /** Sends a finalized Gemini transcript to the existing CARBONA AI chat backend. */
  onSubmitTranscript: (text: string) => Promise<void>;
  /** Cancels any in-flight AI streaming request. */
  onCancelAi: () => void;
}

export function useVoiceAssistant({
  appLocale,
  onSubmitTranscript,
  onCancelAi,
}: UseVoiceAssistantOptions) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState<VoiceError | null>(null);
  const [permission, setPermission] = useState<VoicePermissionState>("unknown");
  const [language, setLanguage] = useState<VoiceLanguage>("auto");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [lastUserTranscript, setLastUserTranscript] = useState("");
  const [isPaused, setIsPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [continuousMode, setContinuousMode] = useState(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [preferredVoiceURI, setPreferredVoiceURI] = useState<string | null>(null);
  const [lastAssistantText, setLastAssistantText] = useState("");
  const [audioLevel, setAudioLevel] = useState(0);
  const [waveform, setWaveform] = useState<number[]>(() => Array(WAVEFORM_BARS).fill(0.08));

  const sttSupported = useSyncExternalStore(noopSubscribe, getSttSupportClient, getFalseServer);
  const ttsSupported = useSyncExternalStore(noopSubscribe, getTtsSupportClient, getFalseServer);

  const stateRef = useRef<VoiceState>("idle");
  const languageRef = useRef<VoiceLanguage>(language);
  const appLocaleRef = useRef<"ar" | "en">(appLocale);
  const mutedRef = useRef(muted);
  const rateRef = useRef(rate);
  const volumeRef = useRef(volume);
  const preferredVoiceRef = useRef(preferredVoiceURI);
  const continuousModeRef = useRef(continuousMode);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const onSubmitRef = useRef(onSubmitTranscript);
  const onCancelAiRef = useRef(onCancelAi);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recorderMimeRef = useRef<string>("audio/webm");
  const recordingStartedAtRef = useRef(0);
  const speechDetectedRef = useRef(false);
  const silenceSinceRef = useRef<number | null>(null);
  const shouldDiscardRecordingRef = useRef(false);
  const transcribeAbortRef = useRef<AbortController | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);
  const interruptedTimerRef = useRef<number | null>(null);
  const processingTimerRef = useRef<number | null>(null);

  const isSubmittingRef = useRef(false);
  const isEndingRef = useRef(false);
  const sessionActiveRef = useRef(false);

  // Progressive TTS queue
  const ttsBufferRef = useRef("");
  const ttsInCodeFenceRef = useRef(false);
  const ttsQueueRef = useRef<string[]>([]);
  const ttsSpeakingRef = useRef(false);
  const ttsStreamEndedRef = useRef(false);
  const ttsGenerationIdRef = useRef(0);
  const fullAssistantReplyRef = useRef("");

  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    languageRef.current = language;
  }, [language]);
  useEffect(() => {
    appLocaleRef.current = appLocale;
  }, [appLocale]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    rateRef.current = rate;
  }, [rate]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);
  useEffect(() => {
    preferredVoiceRef.current = preferredVoiceURI;
  }, [preferredVoiceURI]);
  useEffect(() => {
    continuousModeRef.current = continuousMode;
  }, [continuousMode]);
  useEffect(() => {
    voicesRef.current = voices;
  }, [voices]);
  useEffect(() => {
    onSubmitRef.current = onSubmitTranscript;
  }, [onSubmitTranscript]);
  useEffect(() => {
    onCancelAiRef.current = onCancelAi;
  }, [onCancelAi]);

  // Query microphone permissions and subscribe to available TTS voices
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "microphone" as PermissionName })
        .then((status) => {
          setPermission(status.state as VoicePermissionState);
          status.onchange = () => {
            setPermission(status.state as VoicePermissionState);
          };
        })
        .catch(() => {
          // Permissions API not supported for microphone on some browsers (e.g. Safari)
        });
    }

    if ("speechSynthesis" in window) {
      const updateVoices = () => {
        const list = window.speechSynthesis.getVoices();
        if (list.length > 0) setVoices(list);
      };
      updateVoices();
      window.speechSynthesis.addEventListener("voiceschanged", updateVoices);
      return () => {
        window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
      };
    }
  }, []);

  const clearMaxDurationTimer = useCallback(() => {
    if (maxDurationTimerRef.current !== null) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
  }, []);

  const clearInterruptedTimer = useCallback(() => {
    if (interruptedTimerRef.current !== null) {
      window.clearTimeout(interruptedTimerRef.current);
      interruptedTimerRef.current = null;
    }
  }, []);

  const clearProcessingTimer = useCallback(() => {
    if (processingTimerRef.current !== null) {
      window.clearTimeout(processingTimerRef.current);
      processingTimerRef.current = null;
    }
  }, []);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    analyserRef.current = null;
    setAudioLevel(0);
    setWaveform(Array(WAVEFORM_BARS).fill(0.08));
  }, []);

  const stopRecorder = useCallback(
    (discard: boolean) => {
      clearMaxDurationTimer();
      shouldDiscardRecordingRef.current = discard;
      const recorder = mediaRecorderRef.current;
      if (!recorder) return;
      if (recorder.state === "recording" || recorder.state === "paused") {
        try {
          recorder.stop();
        } catch {
          // Ignore already-stopped recorder
        }
      }
      if (discard) {
        mediaRecorderRef.current = null;
        recordedChunksRef.current = [];
      }
    },
    [clearMaxDurationTimer],
  );

  const abortTranscription = useCallback(() => {
    if (transcribeAbortRef.current) {
      transcribeAbortRef.current.abort();
      transcribeAbortRef.current = null;
    }
  }, []);

  const startSpeakingVisualizer = useCallback(() => {
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    let tick = 0;
    const animate = () => {
      if (stateRef.current !== "speaking") {
        setAudioLevel(0);
        setWaveform(Array(WAVEFORM_BARS).fill(0.08));
        rafRef.current = null;
        return;
      }
      tick += 0.14;
      const bars: number[] = [];
      let sum = 0;
      for (let i = 0; i < WAVEFORM_BARS; i++) {
        const centerDist = Math.abs(i - (WAVEFORM_BARS - 1) / 2) / ((WAVEFORM_BARS - 1) / 2);
        const envelope = 1 - centerDist * 0.55;
        const wave =
          0.32 +
          0.34 * Math.sin(tick + i * 0.55) +
          0.22 * Math.sin(tick * 1.7 + i * 0.9);
        const level = Math.max(0.1, Math.min(0.95, wave * envelope));
        bars.push(level);
        sum += level;
      }
      setWaveform(bars);
      setAudioLevel(sum / WAVEFORM_BARS);
      rafRef.current = window.requestAnimationFrame(animate);
    };
    rafRef.current = window.requestAnimationFrame(animate);
  }, []);

  const cancelSpeech = useCallback(() => {
    ttsGenerationIdRef.current += 1;
    ttsBufferRef.current = "";
    ttsInCodeFenceRef.current = false;
    ttsQueueRef.current = [];
    ttsSpeakingRef.current = false;
    ttsStreamEndedRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
  }, []);

  // Forward-declared refs so callbacks avoid recursive closure issues
  const startListeningRef = useRef<() => Promise<void>>(async () => {});
  const pumpTtsQueueRef = useRef<() => void>(() => {});

  const pumpTtsQueue = useCallback(() => {
    if (ttsSpeakingRef.current) return;
    if (typeof window === "undefined" || !("speechSynthesis" in window) || mutedRef.current) {
      ttsQueueRef.current = [];
      if (ttsStreamEndedRef.current && stateRef.current === "speaking") {
        setState("idle");
        stopAudioMeter();
        if (continuousModeRef.current && sessionActiveRef.current && !isEndingRef.current) {
          window.setTimeout(() => void startListeningRef.current(), 300);
        }
      }
      return;
    }

    const nextText = ttsQueueRef.current.shift();
    if (!nextText) {
      if (ttsStreamEndedRef.current) {
        if (stateRef.current === "speaking" || stateRef.current === "thinking") {
          setState("idle");
          stopAudioMeter();
          if (continuousModeRef.current && sessionActiveRef.current && !isEndingRef.current) {
            window.setTimeout(() => void startListeningRef.current(), 350);
          }
        }
      }
      return;
    }

    const genId = ttsGenerationIdRef.current;
    const utterance = new SpeechSynthesisUtterance(nextText);
    const detectedLang = detectTextLanguage(nextText);
    const targetBcp47 =
      detectedLang === "ar"
        ? languageRef.current.startsWith("ar")
          ? languageRef.current
          : "ar-EG"
        : languageRef.current.startsWith("en")
          ? languageRef.current
          : "en-US";

    utterance.lang = targetBcp47;
    const voice = pickBestVoice(voicesRef.current, detectedLang, preferredVoiceRef.current);
    if (voice) utterance.voice = voice;
    utterance.rate = Math.max(0.5, Math.min(2, rateRef.current));
    utterance.volume = Math.max(0, Math.min(1, volumeRef.current));

    utterance.onstart = () => {
      if (genId !== ttsGenerationIdRef.current) return;
      ttsSpeakingRef.current = true;
      if (stateRef.current !== "speaking") {
        setState("speaking");
        startSpeakingVisualizer();
      }
    };

    utterance.onend = () => {
      if (genId !== ttsGenerationIdRef.current) return;
      ttsSpeakingRef.current = false;
      pumpTtsQueueRef.current();
    };

    utterance.onerror = (ev) => {
      if (genId !== ttsGenerationIdRef.current) return;
      ttsSpeakingRef.current = false;
      if (ev.error === "canceled" || ev.error === "interrupted") return;
      pumpTtsQueueRef.current();
    };

    try {
      ttsSpeakingRef.current = true;
      if (stateRef.current !== "speaking") {
        setState("speaking");
        startSpeakingVisualizer();
      }
      window.speechSynthesis.speak(utterance);
    } catch {
      ttsSpeakingRef.current = false;
      setError({ code: "TTS_ERROR", messageKey: "ai.voice.errors.ttsError" });
    }
  }, [startSpeakingVisualizer, stopAudioMeter]);

  useEffect(() => {
    pumpTtsQueueRef.current = pumpTtsQueue;
  }, [pumpTtsQueue]);

  const submitTranscript = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text || isSubmittingRef.current) return;

      isSubmittingRef.current = true;
      setInterimTranscript("");
      setLastUserTranscript(text);
      setError(null);
      setState("thinking");

      cancelSpeech();
      fullAssistantReplyRef.current = "";
      ttsStreamEndedRef.current = false;

      try {
        await onSubmitRef.current(text);
      } catch (err) {
        isSubmittingRef.current = false;
        clearProcessingTimer();
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
        setState("error");
        setError({
          code: "AI_ERROR",
          messageKey: "ai.voice.errors.aiError",
        });
      }
    },
    [cancelSpeech, clearProcessingTimer],
  );

  const transcribeRecordedBlob = useCallback(
    async (blob: Blob) => {
      if (shouldDiscardRecordingRef.current || isEndingRef.current) return;

      const durationMs = Date.now() - recordingStartedAtRef.current;
      if (blob.size < 200 || durationMs < MIN_RECORDING_MS) {
        setState("idle");
        setInterimTranscript("");
        return;
      }

      setState("processing");
      setError(null);
      setInterimTranscript("");

      const controller = new AbortController();
      transcribeAbortRef.current = controller;

      try {
        const audioBase64 = await blobToBase64(blob);
        if (controller.signal.aborted || isEndingRef.current) return;

        const langTag =
          languageRef.current === "auto"
            ? resolveRecognitionLang("auto", appLocaleRef.current)
            : languageRef.current;

        const { text } = await aiService.transcribe(
          {
            audio: audioBase64,
            mimeType: blob.type || recorderMimeRef.current || "audio/webm",
            language: languageRef.current === "auto" ? "auto" : langTag,
          },
          controller.signal,
        );

        transcribeAbortRef.current = null;
        if (controller.signal.aborted || isEndingRef.current) return;

        const clean = text.trim();
        if (!clean) {
          setState("idle");
          return;
        }
        await submitTranscript(clean);
      } catch (err) {
        transcribeAbortRef.current = null;
        if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setState("error");
        setError({ code: "AI_ERROR", messageKey: "ai.voice.errors.aiError" });
      }
    },
    [submitTranscript],
  );

  const startListening = useCallback(async () => {
    clearInterruptedTimer();
    clearProcessingTimer();
    abortTranscription();
    setError(null);
    setIsPaused(false);
    isEndingRef.current = false;
    sessionActiveRef.current = true;
    shouldDiscardRecordingRef.current = false;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setPermission("unsupported");
      setError({ code: "STT_UNSUPPORTED", messageKey: "ai.voice.errors.sttUnsupported" });
      setState("error");
      return;
    }

    if (
      stateRef.current === "speaking" ||
      stateRef.current === "thinking" ||
      stateRef.current === "processing"
    ) {
      cancelSpeech();
      onCancelAiRef.current();
    }

    stopRecorder(true);
    stopAudioMeter();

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

    mediaStreamRef.current = stream;

    // Setup MediaRecorder
    const mimeType = pickSupportedRecorderMimeType();
    recorderMimeRef.current = mimeType || "audio/webm";
    recordedChunksRef.current = [];
    recordingStartedAtRef.current = Date.now();
    speechDetectedRef.current = false;
    silenceSinceRef.current = null;

    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      recorder = new MediaRecorder(stream);
    }

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordedChunksRef.current.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const chunks = recordedChunksRef.current;
      recordedChunksRef.current = [];
      mediaRecorderRef.current = null;
      stopAudioMeter();

      if (shouldDiscardRecordingRef.current || isEndingRef.current) return;
      const blob = new Blob(chunks, { type: recorderMimeRef.current || "audio/webm" });
      void transcribeRecordedBlob(blob);
    };

    recorder.onerror = () => {
      stopAudioMeter();
      setState("error");
      setError({ code: "STT_ERROR", messageKey: "ai.voice.errors.micGeneric" });
    };

    mediaRecorderRef.current = recorder;
    recorder.start(250);
    setInterimTranscript("");
    setState("listening");

    // Hard safety cap so recording can never run forever
    clearMaxDurationTimer();
    maxDurationTimerRef.current = window.setTimeout(() => {
      if (stateRef.current === "listening") {
        stopRecorder(false);
      }
    }, MAX_RECORDING_MS);

    // Live audio-level waveform + silence auto-stop
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const context = new AudioCtx();
    audioContextRef.current = context;
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 64;
    analyser.smoothingTimeConstant = 0.78;
    source.connect(analyser);
    analyserRef.current = analyser;

    const dataArray = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (!analyserRef.current) return;
      analyserRef.current.getByteFrequencyData(dataArray);
      const bars: number[] = [];
      let sum = 0;
      const step = Math.max(1, Math.floor(dataArray.length / WAVEFORM_BARS));
      for (let i = 0; i < WAVEFORM_BARS; i++) {
        const val = (dataArray[Math.min(i * step, dataArray.length - 1)] ?? 0) / 255;
        bars.push(Math.max(0.08, Math.min(1, val * 1.15)));
        sum += val;
      }
      const level = Math.min(1, (sum / WAVEFORM_BARS) * 1.6);
      setWaveform(bars);
      setAudioLevel(level);

      // Voice activity detection for hands-free auto-submit on silence
      if (stateRef.current === "listening" && mediaRecorderRef.current?.state === "recording") {
        if (level >= SPEECH_RMS_THRESHOLD) {
          speechDetectedRef.current = true;
          silenceSinceRef.current = null;
        } else if (speechDetectedRef.current) {
          if (silenceSinceRef.current === null) {
            silenceSinceRef.current = Date.now();
          } else if (Date.now() - silenceSinceRef.current >= SILENCE_AUTO_STOP_MS) {
            stopRecorder(false);
            return;
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [
    abortTranscription,
    cancelSpeech,
    clearInterruptedTimer,
    clearMaxDurationTimer,
    clearProcessingTimer,
    stopAudioMeter,
    stopRecorder,
    transcribeRecordedBlob,
  ]);

  useEffect(() => {
    startListeningRef.current = startListening;
  }, [startListening]);

  const stopListeningAndSubmit = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      stopRecorder(false);
      return;
    }
    stopAudioMeter();
    setState("idle");
  }, [stopAudioMeter, stopRecorder]);

  const togglePause = useCallback(() => {
    if (stateRef.current === "speaking" && typeof window !== "undefined" && "speechSynthesis" in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
        setIsPaused(false);
      } else {
        window.speechSynthesis.pause();
        setIsPaused(true);
      }
      return;
    }
    if (stateRef.current === "listening" && mediaRecorderRef.current) {
      if (mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.pause();
        setIsPaused(true);
      } else if (mediaRecorderRef.current.state === "paused") {
        mediaRecorderRef.current.resume();
        setIsPaused(false);
      }
    }
  }, []);

  const interrupt = useCallback(() => {
    clearProcessingTimer();
    clearInterruptedTimer();
    abortTranscription();
    cancelSpeech();
    onCancelAiRef.current();
    stopRecorder(true);
    stopAudioMeter();
    isSubmittingRef.current = false;
    setIsPaused(false);
    setState("interrupted");
    interruptedTimerRef.current = window.setTimeout(() => {
      if (stateRef.current === "interrupted") {
        setState("idle");
      }
    }, 900);
  }, [abortTranscription, cancelSpeech, clearInterruptedTimer, clearProcessingTimer, stopAudioMeter, stopRecorder]);

  const endConversation = useCallback(() => {
    isEndingRef.current = true;
    sessionActiveRef.current = false;
    isSubmittingRef.current = false;
    clearProcessingTimer();
    clearInterruptedTimer();
    abortTranscription();
    cancelSpeech();
    onCancelAiRef.current();
    stopRecorder(true);
    stopAudioMeter();
    setInterimTranscript("");
    setIsPaused(false);
    setError(null);
    setState("idle");
  }, [abortTranscription, cancelSpeech, clearInterruptedTimer, clearProcessingTimer, stopAudioMeter, stopRecorder]);

  const pushAssistantDelta = useCallback(
    (delta: string) => {
      if (!delta) return;
      fullAssistantReplyRef.current += delta;
      if (mutedRef.current || !ttsSupported) return;
      ttsBufferRef.current += delta;
      const { chunks, remainder, inCodeFence } = extractSpeakableChunks(
        ttsBufferRef.current,
        ttsInCodeFenceRef.current,
      );
      ttsBufferRef.current = remainder;
      ttsInCodeFenceRef.current = inCodeFence;
      if (chunks.length > 0) {
        ttsQueueRef.current.push(...chunks);
        pumpTtsQueue();
      }
    },
    [pumpTtsQueue, ttsSupported],
  );

  const finishAssistantStream = useCallback(() => {
    clearProcessingTimer();
    isSubmittingRef.current = false;
    const full = fullAssistantReplyRef.current.trim();
    if (full) setLastAssistantText(full);

    ttsStreamEndedRef.current = true;
    const leftover = ttsInCodeFenceRef.current ? "" : sanitizeForSpeech(ttsBufferRef.current);
    ttsBufferRef.current = "";
    ttsInCodeFenceRef.current = false;
    if (leftover && !mutedRef.current && ttsSupported) {
      ttsQueueRef.current.push(leftover);
      pumpTtsQueue();
      return;
    }

    if (!ttsSpeakingRef.current && ttsQueueRef.current.length === 0) {
      setState("idle");
      stopAudioMeter();
      if (continuousModeRef.current && sessionActiveRef.current && !isEndingRef.current) {
        window.setTimeout(() => void startListeningRef.current(), 350);
      }
    }
  }, [clearProcessingTimer, pumpTtsQueue, stopAudioMeter, ttsSupported]);

  const reportAiError = useCallback(
    (messageKey = "ai.voice.errors.aiError") => {
      clearProcessingTimer();
      isSubmittingRef.current = false;
      cancelSpeech();
      stopAudioMeter();
      setState("error");
      setError({ code: "AI_ERROR", messageKey });
    },
    [cancelSpeech, clearProcessingTimer, stopAudioMeter],
  );

  const replayLast = useCallback(
    (fallbackText?: string) => {
      const text = (fallbackText ?? lastAssistantText).trim();
      if (!text || !ttsSupported) return;
      abortTranscription();
      cancelSpeech();
      stopRecorder(true);
      setMuted(false);
      mutedRef.current = false;
      setIsPaused(false);
      ttsStreamEndedRef.current = true;
      const clean = sanitizeForSpeech(text);
      if (!clean) return;
      const { chunks, remainder } = extractSpeakableChunks(clean);
      ttsQueueRef.current = [...chunks, ...(remainder.trim() ? [remainder.trim()] : [])];
      if (ttsQueueRef.current.length === 0) ttsQueueRef.current = [clean];
      pumpTtsQueue();
    },
    [abortTranscription, cancelSpeech, lastAssistantText, pumpTtsQueue, stopRecorder, ttsSupported],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      if (next && stateRef.current === "speaking") {
        cancelSpeech();
        stopAudioMeter();
        setState("idle");
      }
      return next;
    });
  }, [cancelSpeech, stopAudioMeter]);

  useEffect(() => {
    return () => {
      isEndingRef.current = true;
      sessionActiveRef.current = false;
      clearMaxDurationTimer();
      clearProcessingTimer();
      clearInterruptedTimer();
      abortTranscription();
      stopRecorder(true);
      stopAudioMeter();
      cancelSpeech();
    };
  }, [
    abortTranscription,
    cancelSpeech,
    clearInterruptedTimer,
    clearMaxDurationTimer,
    clearProcessingTimer,
    stopAudioMeter,
    stopRecorder,
  ]);

  return {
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
    lastAssistantText,
    audioLevel,
    waveform,
    sttSupported,
    ttsSupported,
    setLanguage,
    setRate,
    setVolume,
    setContinuousMode,
    setPreferredVoiceURI,
    startListening,
    stopListeningAndSubmit,
    togglePause,
    interrupt,
    endConversation,
    replayLast,
    toggleMute,
    pushAssistantDelta,
    finishAssistantStream,
    reportAiError,
  };
}
