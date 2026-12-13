import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  RefreshCw,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import type { LanguageCode, ServerQuotaSnapshot, VoiceStyle } from "../types/chat";
import { LANGUAGE_OPTIONS, type UIStrings } from "../i18n/translations";
import {
  applyVoiceStyleToUtterance,
  detectTextLanguageBcp47,
  formatMicrophoneError,
  getSpeechRecognitionConstructor,
  hasBrowserVoiceForLanguage,
  isSpeechSynthesisSupported,
  mapLanguageToBcp47,
  pickBrowserVoice,
  stripMarkdownForSpeech,
  type SpeechRecognitionLike,
} from "../utils/voice";
import { getLiveWebSocketUrl } from "../utils/mobileBridge";

interface VoiceTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
}

interface VoiceChatModalProps {
  isOpen: boolean;
  language: LanguageCode;
  aiLanguage?: LanguageCode;
  initialVoiceName?: string;
  initialVoiceStyle?: VoiceStyle;
  isAuthenticated?: boolean;
  strings: UIStrings;
  onChangeLanguage: (lang: LanguageCode) => void;
  onQuotaUpdated?: (quota: ServerQuotaSnapshot) => void;
  onClose: () => void;
  onSaveTranscript: (turns: Array<{ role: "user" | "assistant"; content: string }>) => void;
}

const VOICE_CHOICES = ["Zephyr", "Kore", "Puck", "Charon", "Fenrir"];
const STYLE_CHOICES: VoiceStyle[] = ["natural", "clear", "calm", "energetic"];

function downsampleBuffer(
  buffer: Float32Array,
  inputRate: number,
  targetRate = 16000
): Float32Array {
  if (inputRate === targetRate || inputRate < targetRate) {
    return buffer;
  }
  const ratio = inputRate / targetRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function floatTo16BitPcmBase64(float32Array: Float32Array): string {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const numSamples = Math.floor(len / 2);
  const float32 = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const VoiceChatModal: React.FC<VoiceChatModalProps> = ({
  isOpen,
  language,
  aiLanguage = "auto",
  initialVoiceName = "Zephyr",
  initialVoiceStyle = "natural",
  isAuthenticated = true,
  strings,
  onChangeLanguage,
  onQuotaUpdated,
  onClose,
  onSaveTranscript,
}) => {
  const [mode, setMode] = useState<"live" | "browser">("live");
  const [status, setStatus] = useState<
    "idle" | "connecting" | "listening" | "speaking" | "paused" | "error"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPermissionError, setIsPermissionError] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState(initialVoiceName);
  const [selectedStyle, setSelectedStyle] = useState<VoiceStyle>(initialVoiceStyle);
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [audioLevel, setAudioLevel] = useState(0);
  const [sessionSeed, setSessionSeed] = useState(0);

  const isMutedRef = useRef(false);
  const isPausedRef = useRef(false);
  const wsReadyRef = useRef(false);
  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const browserAudioRef = useRef<HTMLAudioElement | null>(null);
  const transcriptScrollRef = useRef<HTMLDivElement>(null);
  const turnsRef = useRef<VoiceTurn[]>([]);

  const browserSttAvailable = getSpeechRecognitionConstructor() !== null;

  useEffect(() => {
    setSelectedVoice(initialVoiceName);
  }, [initialVoiceName]);

  useEffect(() => {
    setSelectedStyle(initialVoiceStyle);
  }, [initialVoiceStyle]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    turnsRef.current = turns;
    if (transcriptScrollRef.current) {
      transcriptScrollRef.current.scrollTop = transcriptScrollRef.current.scrollHeight;
    }
  }, [turns]);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    if (isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
    if (browserAudioRef.current) {
      browserAudioRef.current.pause();
      browserAudioRef.current = null;
    }
  }, []);

  const cleanupAllMedia = useCallback(() => {
    wsReadyRef.current = false;
    stopPlaybackQueue();
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    streamRef.current = null;
    try {
      inputCtxRef.current?.close();
    } catch {
      // ignore
    }
    inputCtxRef.current = null;
    try {
      outputCtxRef.current?.close();
    } catch {
      // ignore
    }
    outputCtxRef.current = null;
    try {
      wsRef.current?.close();
    } catch {
      // ignore
    }
    wsRef.current = null;
  }, [stopPlaybackQueue]);

  const appendTurnText = useCallback((role: "user" | "assistant", text: string, replaceLast = false) => {
    if (!text) return;
    setTurns((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.role === role) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: replaceLast ? text : last.text + text },
        ];
      }
      return [...prev, { id: `${Date.now()}-${Math.random()}`, role, text }];
    });
  }, []);

  // Browser Turn-by-Turn Voice Mode (SpeechRecognition -> /api/chat/stream -> Browser TTS or /api/tts)
  const startBrowserVoiceLoop = useCallback(() => {
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (!RecognitionCtor) {
      setStatus("error");
      setErrorMsg(strings.voiceUnsupported);
      setIsPermissionError(false);
      return;
    }

    let cancelled = false;
    setStatus("listening");
    setErrorMsg(null);
    setIsPermissionError(false);

    const listenOnce = () => {
      if (cancelled || isPausedRef.current) return;
      const rec = new RecognitionCtor();
      recognitionRef.current = rec;
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = mapLanguageToBcp47(language);
      rec.maxAlternatives = 1;

      rec.onstart = () => {
        if (!cancelled && !isPausedRef.current) {
          setStatus("listening");
          setAudioLevel(0.25);
        }
      };

      rec.onresult = async (event) => {
        setAudioLevel(0);
        const transcript = event.results[0]?.[0]?.transcript?.trim();
        if (!transcript || cancelled || isPausedRef.current) return;

        const userTurn: VoiceTurn = {
          id: `${Date.now()}-u`,
          role: "user",
          text: transcript,
        };
        const updatedTurns = [...turnsRef.current, userTurn];
        setTurns(updatedTurns);
        setStatus("connecting");

        try {
          const authHeaders: Record<string, string> = {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          };
          const res = await fetch("/api/chat/stream", {
            method: "POST",
            credentials: "include",
            headers: authHeaders,
            body: JSON.stringify({
              language: aiLanguage,
              responseLanguageMode: aiLanguage === "auto" ? "auto" : "fixed",
              responseStyle: "concise",
              messages: updatedTurns.map((t) => ({
                role: t.role,
                content: t.text,
              })),
            }),
          });

          if (!res.ok || !res.body) {
            let errText = "Unable to connect to SYNEX AI.";
            try {
              const errJson = (await res.json()) as {
                error?: string;
                resetAt?: string;
                quota?: ServerQuotaSnapshot;
              };
              if (errJson.quota) onQuotaUpdated?.(errJson.quota);
              if (errJson.error) {
                errText = errJson.resetAt
                  ? `${errJson.error} ${strings.resetsAt}: ${new Date(errJson.resetAt).toLocaleString()}`
                  : errJson.error;
              }
            } catch {
              // ignore
            }
            throw new Error(errText);
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          let reply = "";

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += decoder.decode(value, { stream: true });
            const lines = buf.split("\n\n");
            buf = lines.pop() ?? "";
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              try {
                const payload = JSON.parse(trimmed.slice(5).trim()) as {
                  text?: string;
                  error?: string;
                  quota?: ServerQuotaSnapshot;
                };
                if (payload.quota) onQuotaUpdated?.(payload.quota);
                if (payload.error) throw new Error(payload.error);
                if (payload.text) reply += payload.text;
              } catch (e) {
                if (e instanceof Error && e.message !== "Unexpected end of JSON input") {
                  // ignore partial json
                }
              }
            }
          }

          if (!reply.trim() || cancelled) return;
          setTurns((prev) => [
            ...prev,
            { id: `${Date.now()}-a`, role: "assistant", text: reply.trim() },
          ]);

          if (isPausedRef.current) return;
          setStatus("speaking");

          const bcp47 = detectTextLanguageBcp47(reply, aiLanguage);
          const cleanSpeech = stripMarkdownForSpeech(reply);

          if (isSpeechSynthesisSupported() && hasBrowserVoiceForLanguage(bcp47)) {
            if (isAuthenticated) {
              const qRes = await fetch("/api/quota/voice", {
                method: "POST",
                credentials: "include",
                headers: authHeaders,
              });
              const qData = (await qRes.json()) as {
                error?: string;
                resetAt?: string;
                quota?: ServerQuotaSnapshot;
              };
              if (qData.quota) onQuotaUpdated?.(qData.quota);
              if (!qRes.ok) {
                throw new Error(
                  (qData.error || "Voice usage limit reached.") +
                    (qData.resetAt
                      ? ` ${strings.resetsAt}: ${new Date(qData.resetAt).toLocaleString()}`
                      : "")
                );
              }
            }
            await new Promise<void>((resolve) => {
              window.speechSynthesis.cancel();
              const utter = new SpeechSynthesisUtterance(cleanSpeech);
              utter.lang = bcp47;
              const voice = pickBrowserVoice(bcp47);
              if (voice) utter.voice = voice;
              applyVoiceStyleToUtterance(utter, selectedStyle);
              utter.onend = () => resolve();
              utter.onerror = () => resolve();
              window.speechSynthesis.speak(utter);
            });
          } else {
            const ttsRes = await fetch("/api/tts", {
              method: "POST",
              credentials: "include",
              headers: authHeaders,
              body: JSON.stringify({
                text: cleanSpeech,
                voiceName: selectedVoice,
                voiceStyle: selectedStyle,
              }),
            });
            const ttsData = (await ttsRes.json()) as {
              audioDataUrl?: string;
              error?: string;
              resetAt?: string;
              quota?: ServerQuotaSnapshot;
            };
            if (ttsData.quota) onQuotaUpdated?.(ttsData.quota);
            if (!ttsRes.ok) {
              throw new Error(
                (ttsData.error || "Voice synthesis unavailable.") +
                  (ttsData.resetAt
                    ? ` ${strings.resetsAt}: ${new Date(ttsData.resetAt).toLocaleString()}`
                    : "")
              );
            }
            if (ttsData.audioDataUrl && !cancelled) {
              await new Promise<void>((resolve) => {
                const audio = new Audio(ttsData.audioDataUrl);
                browserAudioRef.current = audio;
                audio.onended = () => resolve();
                audio.onerror = () => resolve();
                audio.play().catch(() => resolve());
              });
            }
          }

          if (!cancelled && !isPausedRef.current) {
            listenOnce();
          }
        } catch (err) {
          if (!cancelled) {
            setStatus("error");
            setErrorMsg(err instanceof Error ? err.message : "Voice turn failed.");
          }
        }
      };

      rec.onerror = (ev) => {
        setAudioLevel(0);
        if (cancelled || isPausedRef.current) return;
        if (ev.error === "no-speech") {
          listenOnce();
          return;
        }
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed" || ev.error === "audio-capture") {
          setStatus("error");
          setIsPermissionError(true);
          setErrorMsg(formatMicrophoneError(ev.error, language));
          return;
        }
        setStatus("error");
        setErrorMsg(formatMicrophoneError(ev.error, language));
      };

      try {
        rec.start();
      } catch (err) {
        setStatus("error");
        setErrorMsg(formatMicrophoneError(err, language));
      }
    };

    listenOnce();

    return () => {
      cancelled = true;
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
    };
  }, [aiLanguage, isAuthenticated, language, onQuotaUpdated, selectedStyle, selectedVoice, strings.resetsAt, strings.voiceUnsupported]);

  useEffect(() => {
    if (!isOpen) {
      cleanupAllMedia();
      setStatus("idle");
      return;
    }

    isPausedRef.current = false;
    setErrorMsg(null);
    setIsPermissionError(false);
    setIsMuted(false);

    if (mode === "browser") {
      const stopLoop = startBrowserVoiceLoop();
      return () => {
        stopLoop?.();
        cleanupAllMedia();
      };
    }

    let cancelled = false;
    setStatus("connecting");

    const startLiveSession = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Microphone API is unavailable in this browser.");
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        let inputCtx: AudioContext;
        try {
          inputCtx = new AudioCtx({ sampleRate: 16000 });
        } catch {
          inputCtx = new AudioCtx();
        }
        let outputCtx: AudioContext;
        try {
          outputCtx = new AudioCtx({ sampleRate: 24000 });
        } catch {
          outputCtx = new AudioCtx();
        }
        if (inputCtx.state === "suspended") await inputCtx.resume();
        if (outputCtx.state === "suspended") await outputCtx.resume();

        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const wsUrl = getLiveWebSocketUrl(aiLanguage, selectedVoice);

        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          if (
            cancelled ||
            !wsReadyRef.current ||
            isPausedRef.current ||
            isMutedRef.current ||
            ws.readyState !== WebSocket.OPEN
          ) {
            setAudioLevel(0);
            return;
          }
          const samples = event.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < samples.length; i++) {
            sum += samples[i] * samples[i];
          }
          const rms = Math.sqrt(sum / samples.length);
          setAudioLevel(Math.min(1, rms * 6));

          const downsampled = downsampleBuffer(samples, inputCtx.sampleRate, 16000);
          const base64 = floatTo16BitPcmBase64(downsampled);
          ws.send(JSON.stringify({ audio: base64 }));
        };

        const silentGain = inputCtx.createGain();
        silentGain.gain.value = 0;
        source.connect(processor);
        processor.connect(silentGain);
        silentGain.connect(inputCtx.destination);

        ws.onmessage = (event) => {
          if (cancelled) return;
          const payload = JSON.parse(event.data as string) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            turnComplete?: boolean;
            error?: string;
            resetAt?: string;
            quota?: ServerQuotaSnapshot;
          };

          if (payload.quota) {
            onQuotaUpdated?.(payload.quota);
          }

          if (payload.ready) {
            wsReadyRef.current = true;
            if (!isPausedRef.current) {
              setStatus("listening");
            }
          }

          if (payload.error) {
            wsReadyRef.current = false;
            setStatus("error");
            const resetNote = payload.resetAt
              ? ` ${strings.resetsAt}: ${new Date(payload.resetAt).toLocaleString()}`
              : "";
            setErrorMsg(`${payload.error}${resetNote}`);
          }

          if (payload.inputTranscript) {
            appendTurnText("user", payload.inputTranscript);
          }

          if (payload.outputTranscript) {
            appendTurnText("assistant", payload.outputTranscript);
          }

          if (payload.interrupted) {
            stopPlaybackQueue();
            if (!isPausedRef.current) setStatus("listening");
          }

          if (payload.audio && outputCtxRef.current && !isPausedRef.current) {
            setStatus("speaking");
            const ctx = outputCtxRef.current;
            if (ctx.state === "suspended") {
              void ctx.resume();
            }
            const float32 = base64PcmToFloat32(payload.audio);
            const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
            audioBuffer.getChannelData(0).set(float32);

            const bufferSource = ctx.createBufferSource();
            bufferSource.buffer = audioBuffer;
            bufferSource.connect(ctx.destination);

            const startAt = Math.max(ctx.currentTime, nextStartTimeRef.current);
            bufferSource.start(startAt);
            nextStartTimeRef.current = startAt + audioBuffer.duration;
            activeSourcesRef.current.push(bufferSource);

            bufferSource.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== bufferSource);
              if (activeSourcesRef.current.length === 0 && !cancelled && !isPausedRef.current) {
                setStatus((prev) => (prev === "error" || prev === "paused" ? prev : "listening"));
              }
            };
          }

          if (payload.turnComplete && activeSourcesRef.current.length === 0 && !isPausedRef.current) {
            setStatus((prev) => (prev === "error" || prev === "paused" ? prev : "listening"));
          }
        };

        ws.onerror = () => {
          if (!cancelled) {
            setStatus("error");
            setErrorMsg("Unable to connect to live voice server.");
          }
        };
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          const msg = formatMicrophoneError(err, language);
          setErrorMsg(msg);
          const lower = (err instanceof Error ? err.name + err.message : String(err)).toLowerCase();
          setIsPermissionError(
            lower.includes("notallowed") ||
              lower.includes("permission") ||
              lower.includes("denied") ||
              lower.includes("notfound")
          );
        }
      }
    };

    startLiveSession();

    return () => {
      cancelled = true;
      cleanupAllMedia();
    };
  }, [
    isOpen,
    mode,
    language,
    aiLanguage,
    selectedVoice,
    sessionSeed,
    strings.resetsAt,
    appendTurnText,
    cleanupAllMedia,
    onQuotaUpdated,
    startBrowserVoiceLoop,
    stopPlaybackQueue,
  ]);

  if (!isOpen) return null;

  const handlePauseResume = async () => {
    if (status === "paused") {
      isPausedRef.current = false;
      if (mode === "browser") {
        setSessionSeed((s) => s + 1);
      } else {
        if (inputCtxRef.current?.state === "suspended") await inputCtxRef.current.resume();
        if (outputCtxRef.current?.state === "suspended") await outputCtxRef.current.resume();
        setStatus("listening");
      }
    } else {
      isPausedRef.current = true;
      stopPlaybackQueue();
      if (mode === "browser") {
        try {
          recognitionRef.current?.abort();
        } catch {
          // ignore
        }
      } else {
        if (inputCtxRef.current?.state === "running") await inputCtxRef.current.suspend();
      }
      setAudioLevel(0);
      setStatus("paused");
    }
  };

  const handleEndAndClose = () => {
    if (turns.length > 0) {
      onSaveTranscript(
        turns.map((t) => ({ role: t.role, content: t.text.trim() })).filter((t) => t.content)
      );
    }
    cleanupAllMedia();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#070910] shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-white">
              {strings.voiceModal.title}
            </h2>
            <p className="text-xs text-slate-400 truncate">{strings.voiceModal.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={() => {
              cleanupAllMedia();
              onClose();
            }}
            aria-label="Close voice modal"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition-colors shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode, Language, Voice & Style Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#0A0D18] px-5 py-2.5">
          {browserSttAvailable && (
            <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#06070C] p-0.5">
              <button
                type="button"
                onClick={() => {
                  cleanupAllMedia();
                  setMode("live");
                  setSessionSeed((s) => s + 1);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  mode === "live"
                    ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {strings.voiceModal.modeLive}
              </button>
              <button
                type="button"
                onClick={() => {
                  cleanupAllMedia();
                  setMode("browser");
                  setSessionSeed((s) => s + 1);
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  mode === "browser"
                    ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {strings.voiceModal.modeBrowser}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
              aria-label={strings.languageLabel}
              className="rounded-lg border border-white/10 bg-[#0D101B] px-2 py-1 text-[11px] font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#0D101B]">
                  {opt.nativeName}
                </option>
              ))}
            </select>

            <select
              value={selectedVoice}
              onChange={(e) => setSelectedVoice(e.target.value)}
              aria-label={strings.voiceModal.voiceSelect}
              className="rounded-lg border border-white/10 bg-[#0D101B] px-2 py-1 text-[11px] font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              {VOICE_CHOICES.map((voice) => (
                <option key={voice} value={voice} className="bg-[#0D101B]">
                  {voice}
                </option>
              ))}
            </select>

            {mode === "browser" && (
              <select
                value={selectedStyle}
                onChange={(e) => setSelectedStyle(e.target.value as VoiceStyle)}
                aria-label={strings.voiceModal.styleSelect}
                className="rounded-lg border border-white/10 bg-[#0D101B] px-2 py-1 text-[11px] font-medium text-slate-200 focus:border-blue-500 focus:outline-none"
              >
                {STYLE_CHOICES.map((st) => (
                  <option key={st} value={st} className="bg-[#0D101B]">
                    {strings.settingsModal.voiceStyles[st]}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Center Acoustic Orb & Error Card */}
        <div className="flex flex-col items-center justify-center px-6 py-6">
          <div className="relative flex h-32 w-32 items-center justify-center">
            <div
              className="absolute inset-0 rounded-full bg-gradient-to-tr from-blue-600/35 to-purple-600/35 blur-xl transition-transform duration-150"
              style={{
                transform: `scale(${status === "speaking" ? 1.2 : 1 + audioLevel * 0.35})`,
              }}
            />
            <div
              className={`relative flex h-24 w-24 items-center justify-center rounded-full border transition-all duration-150 ${
                status === "error"
                  ? "border-red-500/40 bg-red-950/30"
                  : status === "paused"
                  ? "border-slate-500/40 bg-slate-900/60"
                  : status === "speaking"
                  ? "border-purple-400/50 bg-gradient-to-br from-blue-600/40 to-purple-600/50 shadow-[0_0_40px_rgba(139,92,246,0.35)]"
                  : "border-blue-400/40 bg-gradient-to-br from-blue-600/25 to-purple-600/25"
              }`}
              style={{
                transform: `scale(${1 + audioLevel * 0.12})`,
              }}
            >
              {status === "error" ? (
                <AlertCircle className="h-8 w-8 text-red-400" />
              ) : status === "paused" ? (
                <Pause className="h-8 w-8 text-slate-300" />
              ) : status === "speaking" ? (
                <Volume2 className="h-8 w-8 text-purple-200" />
              ) : (
                <Sparkles className="h-8 w-8 text-blue-200" />
              )}
            </div>
          </div>

          {status === "error" ? (
            <div className="mt-4 w-full rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-center space-y-3">
              {isPermissionError && (
                <div className="text-xs font-semibold text-red-200">
                  {strings.voiceModal.permissionTitle}
                </div>
              )}
              <p className="text-xs text-red-200/90 leading-relaxed">{errorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setSessionSeed((s) => s + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{strings.voiceModal.retryMic}</span>
                </button>
                {mode === "live" && browserSttAvailable && (
                  <button
                    type="button"
                    onClick={() => {
                      cleanupAllMedia();
                      setMode("browser");
                      setSessionSeed((s) => s + 1);
                    }}
                    className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    {strings.voiceModal.modeBrowser}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm font-medium text-slate-200 text-center">
              {status === "connecting"
                ? strings.voiceModal.connecting
                : status === "paused"
                ? strings.voiceModal.paused
                : isMuted
                ? strings.voiceModal.muted
                : status === "speaking"
                ? strings.voiceModal.speaking
                : status === "listening"
                ? strings.voiceModal.listening
                : strings.voiceModal.readyToStart}
            </p>
          )}
        </div>

        {/* Live Transcript Log */}
        <div
          ref={transcriptScrollRef}
          className="mx-5 mb-4 max-h-40 min-h-[84px] overflow-y-auto rounded-2xl border border-white/[0.07] bg-[#0B0E18] p-4 space-y-2.5 text-xs"
        >
          {turns.length === 0 ? (
            <p className="text-center text-slate-500 py-3">
              {strings.voiceModal.emptyTranscript}
            </p>
          ) : (
            turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${
                  turn.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <span className="mb-0.5 text-[10px] font-medium text-slate-500">
                  {turn.role === "user" ? "You" : "SYNEX AI"}
                </span>
                <div
                  className={`max-w-[85%] rounded-xl px-3 py-2 leading-relaxed ${
                    turn.role === "user"
                      ? "bg-blue-600/20 text-blue-100 border border-blue-500/20"
                      : "bg-white/[0.05] text-slate-200 border border-white/[0.06]"
                  }`}
                >
                  {turn.text}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Start / Pause / Resume / Mute / End Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-white/[0.08] bg-[#090B14] px-5 py-4">
          {status === "error" ? (
            <button
              type="button"
              onClick={() => setSessionSeed((s) => s + 1)}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <Play className="h-4 w-4" />
              <span>{strings.voiceModal.startCall}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePauseResume}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                status === "paused"
                  ? "border-blue-500/40 bg-blue-600/25 text-blue-100 hover:bg-blue-600/35"
                  : "border-white/10 bg-white/[0.06] text-slate-200 hover:bg-white/10"
              }`}
            >
              {status === "paused" ? (
                <>
                  <Play className="h-4 w-4" />
                  <span>{strings.voiceModal.resumeCall}</span>
                </>
              ) : (
                <>
                  <Pause className="h-4 w-4" />
                  <span>{strings.voiceModal.pauseCall}</span>
                </>
              )}
            </button>
          )}

          {mode === "live" && status !== "error" && (
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[44px] ${
                isMuted
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                  : "border-white/10 bg-white/[0.06] text-slate-200 hover:bg-white/10"
              }`}
            >
              {isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span>{isMuted ? strings.voiceModal.unmute : strings.voiceModal.mute}</span>
            </button>
          )}

          {turns.length > 0 && (
            <button
              type="button"
              onClick={handleEndAndClose}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 transition-all whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <span>{strings.voiceModal.saveTranscript}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              cleanupAllMedia();
              onClose();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-red-500/35 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-200 hover:bg-red-500/25 transition-colors whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <PhoneOff className="h-4 w-4" />
            <span>{strings.voiceModal.endCall}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
