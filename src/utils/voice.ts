import type { LanguageCode, VoiceStyle } from "../types/chat";

export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

export interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((this: SpeechRecognitionLike, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognitionLike, ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((this: SpeechRecognitionLike, ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((this: SpeechRecognitionLike, ev: Event) => void) | null;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function isMicrophoneCaptureSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

export function mapLanguageToBcp47(language: LanguageCode): string {
  switch (language) {
    case "uz":
      return "uz-UZ";
    case "ru":
      return "ru-RU";
    case "en":
      return "en-US";
    case "tr":
      return "tr-TR";
    case "ar":
      return "ar-SA";
    case "kk":
      return "kk-KZ";
    case "auto":
    default:
      if (typeof navigator !== "undefined" && navigator.language) {
        return navigator.language;
      }
      return "en-US";
  }
}

export function detectTextLanguageBcp47(
  text: string,
  preferred: LanguageCode
): string {
  if (preferred !== "auto") {
    return mapLanguageToBcp47(preferred);
  }
  if (/[\u0600-\u06FF\u0750-\u077F]/.test(text)) {
    return "ar-SA";
  }
  if (/[\u0400-\u04FF]/.test(text)) {
    if (/[ўқғҳ]/i.test(text)) return "uz-UZ";
    if (/[әіңүұө]/i.test(text)) return "kk-KZ";
    return "ru-RU";
  }
  if (
    /[ğışçöüİ]/i.test(text) &&
    /\b(merhaba|nasıl|teşekkür|evet|hayır|için|bir|ve|ama|nedir|yardım)\b/i.test(text)
  ) {
    return "tr-TR";
  }
  if (
    /\b(salom|rahmat|qanday|uchun|bilan|kerak|yordam|o'zbek|toshkent|haqida|nima|qilish)\b/i.test(text) ||
    /[oʻgʻ']/.test(text)
  ) {
    return "uz-UZ";
  }
  return "en-US";
}

export function pickBrowserVoice(
  bcp47: string,
  preferredVoiceUri?: string
): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  if (preferredVoiceUri) {
    const exactUri = voices.find((v) => v.voiceURI === preferredVoiceUri);
    if (exactUri) return exactUri;
  }

  const lower = bcp47.toLowerCase();
  const langPrefix = lower.split("-")[0];

  const exact = voices.find((v) => v.lang.toLowerCase() === lower);
  if (exact) return exact;

  const prefixMatch = voices.find((v) =>
    v.lang.toLowerCase().startsWith(langPrefix)
  );
  return prefixMatch ?? null;
}

export function hasBrowserVoiceForLanguage(bcp47: string): boolean {
  if (!isSpeechSynthesisSupported()) return false;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return false;
  const langPrefix = bcp47.toLowerCase().split("-")[0];
  return voices.some((v) => v.lang.toLowerCase().startsWith(langPrefix));
}

export function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " code snippet ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_~>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function applyVoiceStyleToUtterance(
  utterance: SpeechSynthesisUtterance,
  style: VoiceStyle
): void {
  switch (style) {
    case "clear":
      utterance.rate = 0.94;
      utterance.pitch = 1.02;
      break;
    case "calm":
      utterance.rate = 0.88;
      utterance.pitch = 0.94;
      break;
    case "energetic":
      utterance.rate = 1.08;
      utterance.pitch = 1.08;
      break;
    case "natural":
    default:
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      break;
  }
}

export function formatMicrophoneError(
  err: unknown,
  language: LanguageCode
): string {
  const code =
    typeof err === "string"
      ? err
      : err instanceof Error
      ? err.name || err.message
      : "";
  const lower = code.toLowerCase();

  const isPermission =
    lower.includes("notallowed") ||
    lower.includes("not-allowed") ||
    lower.includes("permission") ||
    lower.includes("denied");

  const isMissingMic =
    lower.includes("notfound") ||
    lower.includes("audio-capture") ||
    lower.includes("no microphone") ||
    lower.includes("device not found");

  if (language === "uz") {
    if (isPermission) {
      return "Mikrofonga ruxsat berilmagan. Brauzer manzil satridagi qulf belgisidan mikrofon ruxsatini yoqing va qayta urinib ko'ring.";
    }
    if (isMissingMic) {
      return "Mikrofon qurilmasi topilmadi. Qurilmangizga mikrofon ulanganligini tekshiring.";
    }
    return "Ovozli kiritishni boshlashda xatolik yuz berdi. Mikrofon ruxsatini tekshiring.";
  }

  if (language === "ru") {
    if (isPermission) {
      return "Доступ к микрофону запрещён. Разрешите использование микрофона в настройках браузера (значок замка в адресной строке) и попробуйте снова.";
    }
    if (isMissingMic) {
      return "Микрофон не найден. Проверьте подключение аудиоустройства.";
    }
    return "Не удалось запустить голосовой ввод. Проверьте доступ к микрофону.";
  }

  if (isPermission) {
    return "Microphone access was denied. Please allow microphone permission in your browser's site settings and try again.";
  }
  if (isMissingMic) {
    return "No microphone was detected on this device. Please connect a microphone and try again.";
  }
  return "Could not start microphone capture. Please check your browser audio permissions.";
}

function downsampleToTargetRate(
  samples: Float32Array,
  inputRate: number,
  targetRate = 16000
): Float32Array {
  if (inputRate <= targetRate) return samples;
  const ratio = inputRate / targetRate;
  const newLength = Math.round(samples.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < samples.length; i++) {
      accum += samples[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

export function encodeFloat32AsWavBase64(
  samples: Float32Array,
  sampleRate = 16000
): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export interface WavRecordingResult {
  base64Wav: string;
  durationSec: number;
  hasAudibleSpeech: boolean;
}

export class WavMicRecorder {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private silentGain: GainNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 16000;
  private peakAmplitude = 0;

  async start(onLevel?: (level: number) => void): Promise<void> {
    if (!isMicrophoneCaptureSupported()) {
      throw new Error("Microphone capture is not supported in this browser.");
    }

    this.chunks = [];
    this.peakAmplitude = 0;

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    this.stream = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    this.audioCtx = ctx;
    this.sampleRate = ctx.sampleRate;

    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    this.source = source;
    this.processor = processor;
    this.silentGain = silentGain;

    processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const copy = new Float32Array(input.length);
      copy.set(input);
      this.chunks.push(copy);

      let sum = 0;
      for (let i = 0; i < input.length; i++) {
        const abs = Math.abs(input[i]);
        if (abs > this.peakAmplitude) this.peakAmplitude = abs;
        sum += input[i] * input[i];
      }
      if (onLevel) {
        const rms = Math.sqrt(sum / input.length);
        onLevel(Math.min(1, rms * 8));
      }
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);
  }

  async stop(): Promise<WavRecordingResult> {
    try {
      this.processor?.disconnect();
      this.source?.disconnect();
      this.silentGain?.disconnect();
    } catch {
      // ignore disconnect errors
    }

    try {
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }

    const inputRate = this.sampleRate || 16000;
    try {
      await this.audioCtx?.close();
    } catch {
      // ignore
    }

    const totalLen = this.chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const c of this.chunks) {
      merged.set(c, offset);
      offset += c.length;
    }

    this.chunks = [];
    this.stream = null;
    this.audioCtx = null;
    this.processor = null;
    this.source = null;
    this.silentGain = null;

    const downsampled = downsampleToTargetRate(merged, inputRate, 16000);
    const durationSec = downsampled.length / 16000;
    const hasAudibleSpeech = this.peakAmplitude > 0.008 && durationSec >= 0.25;
    const base64Wav = encodeFloat32AsWavBase64(downsampled, 16000);

    return {
      base64Wav,
      durationSec,
      hasAudibleSpeech,
    };
  }
}
