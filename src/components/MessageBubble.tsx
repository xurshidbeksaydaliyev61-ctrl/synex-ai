import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import type {
  ChatMessage,
  LanguageCode,
  ServerQuotaSnapshot,
  VoiceEngine,
  VoiceStyle,
} from "../types/chat";
import type { UIStrings } from "../i18n/translations";
import {
  applyVoiceStyleToUtterance,
  detectTextLanguageBcp47,
  hasBrowserVoiceForLanguage,
  isSpeechSynthesisSupported,
  pickBrowserVoice,
  stripMarkdownForSpeech,
} from "../utils/voice";
import { SynexLogo } from "./SynexLogo";
import { MarkdownRenderer } from "./MarkdownRenderer";

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
  isLastAssistant?: boolean;
  customLogoUrl: string | null;
  language?: LanguageCode;
  voiceName?: string;
  voiceEngine?: VoiceEngine;
  voiceStyle?: VoiceStyle;
  strings: UIStrings;
  onRegenerate?: () => void;
  onPreviewImage?: (src: string, alt?: string) => void;
  onVoiceAction?: () => Promise<boolean> | boolean;
  onQuotaUpdated?: (quota: ServerQuotaSnapshot) => void;
  onErrorNotice?: (msg: string, showPlan?: boolean) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = React.memo(({
  message,
  isStreaming = false,
  isLastAssistant = false,
  customLogoUrl,
  language = "auto",
  voiceName = "Zephyr",
  voiceEngine = "auto",
  voiceStyle = "natural",
  strings,
  onRegenerate,
  onPreviewImage,
  onVoiceAction,
  onQuotaUpdated,
  onErrorNotice,
}) => {
  const [copied, setCopied] = useState(false);
  const [ttsState, setTtsState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [ttsMode, setTtsMode] = useState<"browser" | "neural" | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isUser = message.role === "user";

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleStopAudio = () => {
    if (ttsMode === "browser" && isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setTtsState("idle");
    setTtsMode(null);
  };

  const handlePauseOrResume = async () => {
    if (ttsState === "playing") {
      if (ttsMode === "browser" && isSpeechSynthesisSupported()) {
        window.speechSynthesis.pause();
      } else {
        audioRef.current?.pause();
      }
      setTtsState("paused");
    } else if (ttsState === "paused") {
      if (ttsMode === "browser" && isSpeechSynthesisSupported()) {
        window.speechSynthesis.resume();
      } else {
        await audioRef.current?.play().catch(() => undefined);
      }
      setTtsState("playing");
    }
  };

  const handleListen = async () => {
    if (ttsState === "playing" || ttsState === "paused") {
      handlePauseOrResume();
      return;
    }

    if (ttsState === "loading" || !message.content.trim()) return;

    const cleanSpeech = stripMarkdownForSpeech(message.content);
    if (!cleanSpeech) return;

    const bcp47 = detectTextLanguageBcp47(message.content, language);
    const browserAvailable = isSpeechSynthesisSupported();
    const hasNativeVoice = browserAvailable && hasBrowserVoiceForLanguage(bcp47);

    const shouldUseBrowser =
      voiceEngine === "browser"
        ? browserAvailable
        : voiceEngine === "auto"
        ? browserAvailable && (hasNativeVoice || !bcp47.startsWith("uz"))
        : false;

    if (shouldUseBrowser) {
      if (onVoiceAction) {
        const ok = await onVoiceAction();
        if (!ok) return;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanSpeech);
      utterance.lang = bcp47;
      const matchedVoice = pickBrowserVoice(bcp47);
      if (matchedVoice) utterance.voice = matchedVoice;
      applyVoiceStyleToUtterance(utterance, voiceStyle);

      utterance.onend = () => {
        setTtsState("idle");
        setTtsMode(null);
      };
      utterance.onerror = () => {
        setTtsState("idle");
        setTtsMode(null);
      };

      setTtsMode("browser");
      setTtsState("playing");
      window.speechSynthesis.speak(utterance);
      return;
    }

    setTtsState("loading");
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          text: cleanSpeech,
          voiceName,
          voiceStyle,
        }),
      });
      const data = (await res.json()) as {
        audioDataUrl?: string;
        error?: string;
        resetAt?: string;
        quota?: ServerQuotaSnapshot;
      };
      if (data.quota) {
        onQuotaUpdated?.(data.quota);
      }
      if (!res.ok || !data.audioDataUrl) {
        const resetNote = data.resetAt
          ? ` ${strings.resetsAt}: ${new Date(data.resetAt).toLocaleString()}`
          : "";
        onErrorNotice?.((data.error || "Unable to synthesize speech.") + resetNote, res.status === 429);
        throw new Error(data.error || "Unable to synthesize speech");
      }

      const audio = new Audio(data.audioDataUrl);
      audioRef.current = audio;
      audio.onended = () => {
        setTtsState("idle");
        setTtsMode(null);
      };
      audio.onerror = () => {
        setTtsState("idle");
        setTtsMode(null);
      };
      await audio.play();
      setTtsMode("neural");
      setTtsState("playing");
    } catch {
      setTtsState("idle");
      setTtsMode(null);
    }
  };

  if (isUser) {
    return (
      <div className="flex w-full justify-end">
        <div className="max-w-[88%] sm:max-w-[74%] space-y-2.5">
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.attachments.map((att) => (
                <button
                  key={att.id}
                  type="button"
                  onClick={() => onPreviewImage?.(att.dataUrl, att.name)}
                  className="overflow-hidden rounded-xl border border-white/10 bg-[#0F121D] hover:border-blue-500/50 transition-colors cursor-zoom-in"
                >
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="max-h-56 max-w-[260px] object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {message.content && (
            <div className="rounded-2xl rounded-br-md border border-blue-500/20 bg-gradient-to-br from-[#13182B] to-[#17132B] px-4 py-3 text-[15px] leading-relaxed text-slate-100 whitespace-pre-wrap">
              {message.content}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="group flex w-full items-start gap-3 sm:gap-4">
      <div className="mt-0.5 shrink-0">
        <SynexLogo customLogoUrl={customLogoUrl} size={30} />
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="font-display font-semibold text-slate-200">SYNEX AI</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500">
            {new Date(message.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>

        {message.error ? (
          <div className="flex flex-col gap-3 rounded-xl border border-red-500/25 bg-red-950/20 p-4 text-sm text-red-200">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <p className="leading-relaxed">{message.content}</p>
            </div>
            {onRegenerate && (
              <div>
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/30 bg-red-500/15 px-3 py-1.5 text-xs font-medium text-red-200 hover:bg-red-500/25 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{strings.retry}</span>
                </button>
              </div>
            )}
          </div>
        ) : message.content ? (
          <div className="relative">
            <MarkdownRenderer content={message.content} />
            {isStreaming && (
              <span
                aria-hidden="true"
                className="ml-1 inline-block h-4 w-1.5 align-middle rounded-sm bg-gradient-to-b from-blue-400 to-purple-500 animate-pulse"
              />
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2 py-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
            <span>SYNEX AI...</span>
          </div>
        )}

        {/* Action toolbar */}
        {!isStreaming && !message.error && message.content && (
          <div className="flex flex-wrap items-center gap-1 pt-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-blue-400" />
                  <span className="text-blue-300">{strings.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{strings.copy}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleListen}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                ttsState === "playing" || ttsState === "paused"
                  ? "bg-purple-500/15 text-purple-200 border border-purple-500/30"
                  : "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100"
              }`}
            >
              {ttsState === "loading" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-400" />
              ) : ttsState === "playing" ? (
                <Pause className="h-3.5 w-3.5 text-purple-300" />
              ) : ttsState === "paused" ? (
                <Play className="h-3.5 w-3.5 text-purple-300" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span>
                {ttsState === "playing"
                  ? strings.pauseAudio
                  : ttsState === "paused"
                  ? strings.resumeAudio
                  : strings.listen}
              </span>
            </button>

            {(ttsState === "playing" || ttsState === "paused") && (
              <button
                type="button"
                onClick={handleStopAudio}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{strings.stopListening}</span>
              </button>
            )}

            {isLastAssistant && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{strings.regenerate}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

MessageBubble.displayName = "MessageBubble";
