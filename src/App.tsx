import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Crown,
  ImagePlus,
  Loader2,
  LogOut,
  Menu,
  Mic,
  PanelLeftOpen,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import {
  TIER_LIMITS,
  type AccountTier,
  type AppSettings,
  type AuthUser,
  type ChatAttachment,
  type ChatMessage,
  type ChatSession,
  type DailyUsage,
  type LanguageCode,
  type PublicRuntimeConfig,
  type ServerQuotaSnapshot,
  type UserProfile,
} from "./types/chat";
import { getUIStrings, LANGUAGE_OPTIONS } from "./i18n/translations";
import {
  applyVoiceStyleToUtterance,
  detectTextLanguageBcp47,
  formatMicrophoneError,
  getSpeechRecognitionConstructor,
  hasBrowserVoiceForLanguage,
  isMicrophoneCaptureSupported,
  isSpeechSynthesisSupported,
  mapLanguageToBcp47,
  pickBrowserVoice,
  stripMarkdownForSpeech,
  WavMicRecorder,
  type SpeechRecognitionLike,
} from "./utils/voice";
import { SynexLogo } from "./components/SynexLogo";
import { Sidebar } from "./components/Sidebar";
import { MessageBubble } from "./components/MessageBubble";
import { VoiceChatModal } from "./components/VoiceChatModal";
import { LogoModal } from "./components/LogoModal";
import { SettingsModal, type SettingsTab } from "./components/SettingsModal";
import { ImageLightbox } from "./components/ImageLightbox";
import { AdminDashboard } from "./components/AdminDashboard";
import { PublicLandingPage } from "./components/PublicLandingPage";
import { ProCheckoutModal } from "./components/ProCheckoutModal";
import { OfflineIndicator } from "./components/PWAInstallButton";

const STORAGE_KEYS = {
  LEGACY_SESSIONS: "synex_ai_sessions_v1",
  LEGACY_ACTIVE_ID: "synex_ai_active_session_v1",
  SESSIONS_PREFIX: "synex_ai_sessions_v1_",
  ACTIVE_ID_PREFIX: "synex_ai_active_session_v1_",
  SETTINGS: "synex_ai_settings_v1",
  PROFILE: "synex_ai_profile_v1",
  PROFILE_PREFIX: "synex_ai_profile_v1_",
  LOGO: "synex_ai_custom_logo_v1",
};

function formatResetTime(iso?: string): string {
  if (!iso) return "";
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function compressImageFile(file: File): Promise<ChatAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.onload = () => {
      const originalDataUrl = typeof reader.result === "string" ? reader.result : "";
      const img = new Image();
      img.onerror = () =>
        resolve({
          id: createId(),
          name: file.name || "image.png",
          mimeType: file.type || "image/png",
          dataUrl: originalDataUrl,
        });
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && file.size < 600_000) {
          resolve({
            id: createId(),
            name: file.name || "image.png",
            mimeType: file.type || "image/png",
            dataUrl: originalDataUrl,
          });
          return;
        }
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({
            id: createId(),
            name: file.name || "image.png",
            mimeType: file.type || "image/png",
            dataUrl: originalDataUrl,
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressedUrl = canvas.toDataURL("image/jpeg", 0.84);
        resolve({
          id: createId(),
          name: file.name || "image.jpg",
          mimeType: "image/jpeg",
          dataUrl: compressedUrl,
        });
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [quota, setQuota] = useState<ServerQuotaSnapshot | null>(null);

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => {
    const stored = loadFromStorage<Partial<AppSettings>>(STORAGE_KEYS.SETTINGS, {});
    return {
      language: stored.language ?? "auto",
      aiResponseLanguage: stored.aiResponseLanguage ?? "auto",
      voiceName: stored.voiceName ?? "Zephyr",
      voiceEngine: stored.voiceEngine ?? "auto",
      voiceStyle: stored.voiceStyle ?? "natural",
      autoSpeakResponses: stored.autoSpeakResponses ?? false,
      responseStyle: stored.responseStyle ?? "balanced",
    };
  });
  const [profile, setProfile] = useState<UserProfile>({
    name: "SYNEX User",
    email: "",
    customInstructions: "",
  });
  const [customLogoUrl, setCustomLogoUrl] = useState<string | null>(() =>
    loadFromStorage<string | null>(STORAGE_KEYS.LOGO, null)
  );
  const [publicConfig, setPublicConfig] = useState<PublicRuntimeConfig | null>(null);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [viewMode, setViewMode] = useState<"chat" | "admin">(() => {
    if (typeof window !== "undefined") {
      if (window.location.hash === "#admin" || window.location.pathname === "/admin") {
        return "admin";
      }
    }
    return "chat";
  });

  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<ChatAttachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isRecordingDictation, setIsRecordingDictation] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [dictationLevel, setDictationLevel] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [isSidebarOpenMobile, setIsSidebarOpenMobile] = useState(false);
  const [isSidebarCollapsedDesktop, setIsSidebarCollapsedDesktop] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [isProCheckoutOpen, setIsProCheckoutOpen] = useState(false);
  const [settingsModalState, setSettingsModalState] = useState<{
    open: boolean;
    tab: SettingsTab;
  }>({ open: false, tab: "profile" });
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt?: string } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [showPlanButtonInError, setShowPlanButtonInError] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const requestInFlightRef = useRef<boolean>(false);
  const wavRecorderRef = useRef<WavMicRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const dictationBaseInputRef = useRef<string>("");
  const preferWavFallbackRef = useRef<boolean>(false);
  const speechRecGotResultRef = useRef<boolean>(false);
  const speechRecStartTimeRef = useRef<number>(0);
  const userStoppedDictationRef = useRef<boolean>(false);
  const autoSpeakAudioRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const strings = useMemo(() => getUIStrings(settings.language), [settings.language]);
  const effectiveAiLanguage: LanguageCode = settings.aiResponseLanguage ?? "auto";
  const tier: AccountTier = authUser?.tier ?? "free";
  const effectiveTierLimits = publicConfig?.tierLimits ?? TIER_LIMITS;
  const limits = quota?.limits ?? effectiveTierLimits[tier];
  const usage: DailyUsage = useMemo(
    () =>
      quota
        ? {
            date: quota.date,
            messages: quota.used.messages,
            imageAnalyses: quota.used.imageAnalyses,
            voiceActions: quota.used.voiceActions,
          }
        : {
            date: todayKey(),
            messages: 0,
            imageAnalyses: 0,
            voiceActions: 0,
          },
    [quota]
  );
  const remainingMessages: number | null = quota ? quota.remaining.messages : limits.dailyMessages;

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const formatLimitMessage = useCallback(
    (baseMsg?: string, resetAt?: string) => {
      const msg = baseMsg || strings.limitReachedMessage;
      const formatted = formatResetTime(resetAt || quota?.resetAt);
      return formatted ? `${msg} (${strings.resetsAt}: ${formatted})` : msg;
    },
    [quota?.resetAt, strings.limitReachedMessage, strings.resetsAt]
  );

  const handleSignOut = useCallback(() => {
    abortControllerRef.current?.abort();
    requestInFlightRef.current = false;
    autoSpeakAudioRef.current?.pause();
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    if (wavRecorderRef.current) {
      void wavRecorderRef.current.stop().catch(() => {});
      wavRecorderRef.current = null;
    }
    void fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      headers: { "X-Requested-With": "SYNEX-AI" },
    }).catch(() => {});
    setIsStreaming(false);
    setIsRecordingDictation(false);
    setIsVoiceModalOpen(false);
    setIsProCheckoutOpen(false);
    setSettingsModalState({ open: false, tab: "profile" });
    setAuthUser(null);
    setQuota(null);
    setAdminAuthenticated(false);
    setProfile({
      name: "SYNEX User",
      email: "",
      customInstructions: "",
    });
    setSessions([]);
    setActiveSessionId(null);
    setInput("");
    setAttachments([]);
    setStatusError(null);
    setShowPlanButtonInError(false);
  }, []);

  const refreshPublicConfig = useCallback(async () => {
    try {
      const res = await fetch("/api/config/public", {
        credentials: "include",
      });
      if (!res.ok) return;
      const data = (await res.json()) as PublicRuntimeConfig;
      setPublicConfig(data);
    } catch {
      // keep existing fallback limits
    }
  }, []);

  const refreshUserSession = useCallback(async () => {
    if (!authUser) return;
    try {
      const res = await fetch("/api/auth/me", {
        credentials: "include",
        cache: "no-store",
      });
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        user?: AuthUser;
        quota?: ServerQuotaSnapshot;
      };
      if (data.user) {
        setAuthUser(data.user);
        setProfile((prev) => ({
          ...prev,
          name: data.user!.name,
          email: data.user!.email,
        }));
      }
      if (data.quota) {
        setQuota(data.quota);
      }
    } catch {
      // ignore transient network check
    }
  }, [authUser, handleSignOut]);

  const handleAuthSuccess = useCallback(
    ({
      adminAuthenticated: nextAdminAuth,
      user,
      quota: nextQuota,
    }: {
      adminAuthenticated?: boolean;
      user: AuthUser;
      quota: ServerQuotaSnapshot;
    }) => {
      setAuthUser(user);
      setQuota(nextQuota);
      if (nextAdminAuth) {
        setAdminAuthenticated(true);
      }
      const scopedProfileKey = `${STORAGE_KEYS.PROFILE_PREFIX}${user.id}`;
      const savedScopedProfile = loadFromStorage<Partial<UserProfile> | null>(
        scopedProfileKey,
        null
      );
      let initialCustomInstructions = savedScopedProfile?.customInstructions ?? "";
      if (!savedScopedProfile) {
        const legacyProfile = loadFromStorage<Partial<UserProfile> | null>(
          STORAGE_KEYS.PROFILE,
          null
        );
        if (
          legacyProfile &&
          legacyProfile.email?.toLowerCase() === user.email.toLowerCase() &&
          legacyProfile.customInstructions
        ) {
          initialCustomInstructions = legacyProfile.customInstructions;
        }
      }
      setProfile({
        name: user.name,
        email: user.email,
        customInstructions: initialCustomInstructions,
      });
      setStatusError(null);
      setShowPlanButtonInError(false);

      const scopedSessionsKey = `${STORAGE_KEYS.SESSIONS_PREFIX}${user.id}`;
      const scopedActiveKey = `${STORAGE_KEYS.ACTIVE_ID_PREFIX}${user.id}`;
      let loadedSessions = loadFromStorage<ChatSession[]>(scopedSessionsKey, []);
      let loadedActive = loadFromStorage<string | null>(scopedActiveKey, null);

      // Migrate legacy pre-auth local chat history into the first signed-in user once
      if (loadedSessions.length === 0) {
        const legacySessions = loadFromStorage<ChatSession[]>(STORAGE_KEYS.LEGACY_SESSIONS, []);
        if (legacySessions.length > 0) {
          loadedSessions = legacySessions;
          loadedActive = loadFromStorage<string | null>(STORAGE_KEYS.LEGACY_ACTIVE_ID, null);
          try {
            localStorage.setItem(scopedSessionsKey, JSON.stringify(loadedSessions));
            localStorage.setItem(scopedActiveKey, JSON.stringify(loadedActive));
            localStorage.removeItem(STORAGE_KEYS.LEGACY_SESSIONS);
            localStorage.removeItem(STORAGE_KEYS.LEGACY_ACTIVE_ID);
          } catch {
            // ignore
          }
        }
      }

      setSessions(loadedSessions);
      setActiveSessionId(loadedActive);

      if (typeof window !== "undefined") {
        if (window.location.pathname === "/login" || window.location.hash === "#login") {
          window.history.replaceState(null, "", "/");
        }
      }
    },
    []
  );

  const navigateToMode = useCallback((mode: "chat" | "admin") => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      const nextUrl = mode === "admin" ? "#admin" : "#";
      window.history.replaceState(null, "", nextUrl === "#" ? window.location.pathname : nextUrl);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    try {
      localStorage.removeItem("synex_ai_tier_v1");
      localStorage.removeItem("synex_ai_usage_v1");
    } catch {
      // ignore
    }
    void refreshPublicConfig();

    const restoreSession = async () => {
      try {
        const res = await fetch("/api/auth/session", {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          adminAuthenticated?: boolean;
          user?: AuthUser | null;
          quota?: ServerQuotaSnapshot | null;
        };
        if (cancelled) return;
        if (data.authenticated && data.user && data.quota) {
          handleAuthSuccess({
            adminAuthenticated: Boolean(data.adminAuthenticated),
            user: data.user,
            quota: data.quota,
          });
        } else if (data.adminAuthenticated) {
          setAdminAuthenticated(true);
        }
      } catch {
        // Ignore transient startup network check
      } finally {
        if (!cancelled) {
          setAuthChecked(true);
        }
      }
    };
    void restoreSession();

    const onHashChange = () => {
      setViewMode(window.location.hash === "#admin" || window.location.pathname === "/admin" ? "admin" : "chat");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      cancelled = true;
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [handleAuthSuccess, refreshPublicConfig]);

  // Synchronize robots & canonical metadata between public landing page and private/admin views
  useEffect(() => {
    if (typeof document === "undefined") return;
    const PUBLIC_CANONICAL_URL = "https://synex-ai.ai.studio/";
    const isPrivateView = viewMode === "admin" || Boolean(authUser);
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (robotsMeta) {
      robotsMeta.setAttribute(
        "content",
        isPrivateView ? "noindex, nofollow, noarchive" : "index, follow"
      );
    }

    let canonicalLink = document.querySelector('link[rel="canonical"]');
    if (isPrivateView) {
      canonicalLink?.remove();
    } else {
      if (!canonicalLink) {
        canonicalLink = document.createElement("link");
        canonicalLink.setAttribute("rel", "canonical");
        document.head.appendChild(canonicalLink);
      }
      canonicalLink.setAttribute("href", PUBLIC_CANONICAL_URL);
    }
    const ogUrlMeta = document.querySelector('meta[property="og:url"]');
    if (ogUrlMeta) {
      ogUrlMeta.setAttribute("content", PUBLIC_CANONICAL_URL);
    }
    document.title = viewMode === "admin" ? "SYNEX AI – Admin Console" : "SYNEX AI";
  }, [authUser, viewMode]);

  // Persist user-scoped chat sessions cleanly after streaming completes (avoid blocking main thread per token)
  useEffect(() => {
    if (!authUser || isStreaming) return;
    try {
      localStorage.setItem(
        `${STORAGE_KEYS.SESSIONS_PREFIX}${authUser.id}`,
        JSON.stringify(sessions)
      );
    } catch {
      // Storage quota full
    }
  }, [authUser, isStreaming, sessions]);

  useEffect(() => {
    if (!authUser) return;
    try {
      localStorage.setItem(
        `${STORAGE_KEYS.ACTIVE_ID_PREFIX}${authUser.id}`,
        JSON.stringify(activeSessionId)
      );
    } catch {
      // ignore
    }
  }, [activeSessionId, authUser]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    if (!authUser) return;
    try {
      localStorage.setItem(
        `${STORAGE_KEYS.PROFILE_PREFIX}${authUser.id}`,
        JSON.stringify(profile)
      );
    } catch {
      // ignore
    }
  }, [authUser, profile]);

  useEffect(() => {
    if (customLogoUrl) {
      localStorage.setItem(STORAGE_KEYS.LOGO, JSON.stringify(customLogoUrl));
    } else {
      localStorage.removeItem(STORAGE_KEYS.LOGO);
    }
  }, [customLogoUrl]);

  const handleUpdateProfile = useCallback(
    (next: UserProfile) => {
      const sanitizedEmail = authUser?.email || next.email;
      const merged: UserProfile = {
        ...next,
        email: sanitizedEmail,
      };
      setProfile(merged);
      if (authUser && next.name.trim() && next.name.trim() !== authUser.name) {
        void fetch("/api/auth/profile", {
          method: "PATCH",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          },
          body: JSON.stringify({ name: next.name.trim() }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { user?: AuthUser } | null) => {
            if (data?.user) setAuthUser(data.user);
          })
          .catch(() => {});
      }
    },
    [authUser]
  );

  // Recording duration timer
  useEffect(() => {
    if (!isRecordingDictation) {
      setRecordingSeconds(0);
      setDictationLevel(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecordingDictation]);

  // Clean up dictation resources on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      if (wavRecorderRef.current) {
        void wavRecorderRef.current.stop().catch(() => {});
        wavRecorderRef.current = null;
      }
    };
  }, []);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  // Scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? "auto" : "smooth" });
  }, [activeSession?.messages.length, isStreaming]);

  const checkVoiceQuota = useCallback(async (): Promise<boolean> => {
    if (!authUser) {
      return false;
    }
    if (
      quota?.remaining.voiceActions !== null &&
      quota?.remaining.voiceActions !== undefined &&
      quota.remaining.voiceActions <= 0
    ) {
      setStatusError(formatLimitMessage(strings.limitReachedMessage, quota.resetAt));
      setShowPlanButtonInError(true);
      return false;
    }
    try {
      const res = await fetch("/api/quota/voice", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
      });
      const data = (await res.json()) as {
        error?: string;
        resetAt?: string;
        quota?: ServerQuotaSnapshot;
      };
      if (res.status === 401) {
        handleSignOut();
        return false;
      }
      if (data.quota) {
        setQuota(data.quota);
      }
      if (!res.ok) {
        setStatusError(formatLimitMessage(data.error, data.resetAt));
        setShowPlanButtonInError(res.status === 429);
        return false;
      }
      return true;
    } catch {
      return true;
    }
  }, [
    authUser,
    formatLimitMessage,
    handleSignOut,
    quota?.remaining.voiceActions,
    quota?.resetAt,
    strings.limitReachedMessage,
  ]);

  const speakTextAloud = useCallback(
    async (text: string) => {
      const cleanSpeech = stripMarkdownForSpeech(text);
      if (!cleanSpeech) return;

      const bcp47 = detectTextLanguageBcp47(text, effectiveAiLanguage);
      const browserAvailable = isSpeechSynthesisSupported();
      const hasNativeVoice = browserAvailable && hasBrowserVoiceForLanguage(bcp47);

      const useBrowser =
        settings.voiceEngine === "browser"
          ? browserAvailable
          : settings.voiceEngine === "auto"
          ? browserAvailable && (hasNativeVoice || !bcp47.startsWith("uz"))
          : false;

      if (useBrowser) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleanSpeech);
        utterance.lang = bcp47;
        const matched = pickBrowserVoice(bcp47);
        if (matched) utterance.voice = matched;
        applyVoiceStyleToUtterance(utterance, settings.voiceStyle);
        window.speechSynthesis.speak(utterance);
        return;
      }

      if (!authUser) return;

      try {
        autoSpeakAudioRef.current?.pause();
        const res = await fetch("/api/tts", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          },
          body: JSON.stringify({
            text: cleanSpeech,
            voiceName: settings.voiceName,
            voiceStyle: settings.voiceStyle,
          }),
        });
        const data = (await res.json()) as {
          audioDataUrl?: string;
          error?: string;
          resetAt?: string;
          quota?: ServerQuotaSnapshot;
        };
        if (res.status === 401) {
          handleSignOut();
          return;
        }
        if (data.quota) {
          setQuota(data.quota);
        }
        if (!res.ok) {
          if (res.status === 429) {
            setStatusError(formatLimitMessage(data.error, data.resetAt));
            setShowPlanButtonInError(true);
          }
          return;
        }
        if (data.audioDataUrl) {
          const audio = new Audio(data.audioDataUrl);
          autoSpeakAudioRef.current = audio;
          await audio.play();
        }
      } catch {
        // Ignore auto-play restrictions
      }
    },
    [
      authUser,
      effectiveAiLanguage,
      formatLimitMessage,
      handleSignOut,
      settings.voiceEngine,
      settings.voiceName,
      settings.voiceStyle,
    ]
  );

  const handleNewChat = useCallback(() => {
    if (isStreaming || requestInFlightRef.current) {
      abortControllerRef.current?.abort();
      requestInFlightRef.current = false;
      setIsStreaming(false);
    }
    autoSpeakAudioRef.current?.pause();
    setActiveSessionId(null);
    setInput("");
    setAttachments([]);
    setStatusError(null);
    setShowPlanButtonInError(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  }, [isStreaming]);

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeSessionId === id) {
        setActiveSessionId(null);
      }
    },
    [activeSessionId]
  );

  const handleRenameSession = useCallback((id: string, title: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title, updatedAt: Date.now() } : s))
    );
  }, []);

  const handleTogglePinSession = useCallback((id: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s))
    );
  }, []);

  const handleClearAll = useCallback(() => {
    setSessions([]);
    setActiveSessionId(null);
  }, []);

  const handleExportChats = useCallback(() => {
    const payload = JSON.stringify({ exportedAt: new Date().toISOString(), sessions }, null, 2);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `synex-ai-chats-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [sessions]);

  const addImageFiles = useCallback(
    async (files: FileList | File[]) => {
      const incoming = Array.from(files).filter((f) => f.type.startsWith("image/"));
      if (incoming.length === 0) return;

      const maxAllowed = limits.maxImagesPerMessage;
      if (attachments.length >= maxAllowed) {
        setStatusError(
          tier === "free"
            ? strings.limitImagePerMsgFree
            : `Up to ${maxAllowed} images per message.`
        );
        setShowPlanButtonInError(tier === "free");
        return;
      }

      const slotsLeft = maxAllowed - attachments.length;
      if (incoming.length > slotsLeft && tier === "free") {
        setStatusError(strings.limitImagePerMsgFree);
        setShowPlanButtonInError(true);
      } else {
        setStatusError(null);
        setShowPlanButtonInError(false);
      }

      for (const file of incoming.slice(0, slotsLeft)) {
        if (file.size > 15 * 1024 * 1024) {
          setStatusError("Image must be smaller than 15 MB.");
          continue;
        }
        try {
          const compressed = await compressImageFile(file);
          setAttachments((prev) => [...prev.slice(0, maxAllowed - 1), compressed]);
        } catch {
          setStatusError("Could not process the selected image.");
        }
      }
    },
    [attachments.length, limits.maxImagesPerMessage, strings.limitImagePerMsgFree, tier]
  );

  const streamResponse = useCallback(
    async (
      sessionId: string,
      historyForApi: ChatMessage[],
      assistantMessageId: string,
      lang: LanguageCode
    ) => {
      if (!authUser) {
        requestInFlightRef.current = false;
        return;
      }
      requestInFlightRef.current = true;
      setIsStreaming(true);
      setStatusError(null);
      setShowPlanButtonInError(false);
      const controller = new AbortController();
      abortControllerRef.current = controller;
      let fullReply = "";
      let pendingDelta = "";
      let rafId: number | null = null;

      const flushPendingDelta = () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (!pendingDelta) return;
        const deltaToApply = pendingDelta;
        pendingDelta = "";
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  updatedAt: Date.now(),
                  messages: s.messages.map((m) =>
                    m.id === assistantMessageId
                      ? { ...m, content: m.content + deltaToApply }
                      : m
                  ),
                }
              : s
          )
        );
      };

      const scheduleDeltaFlush = (delta: string) => {
        pendingDelta += delta;
        if (rafId === null) {
          rafId = requestAnimationFrame(() => {
            rafId = null;
            flushPendingDelta();
          });
        }
      };

      try {
        const res = await fetch("/api/chat/stream", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          },
          signal: controller.signal,
          body: JSON.stringify({
            clientRequestId: assistantMessageId,
            language: lang,
            responseLanguageMode: lang === "auto" ? "auto" : "fixed",
            responseStyle: settings.responseStyle,
            customInstructions: profile.customInstructions,
            messages: historyForApi.map((m) => ({
              role: m.role,
              content: m.content,
              images: m.attachments?.map((a) => ({
                data: a.dataUrl,
                mimeType: a.mimeType,
              })),
            })),
          }),
        });

        if (!res.ok || !res.body) {
          let errMsg = "Failed to connect to SYNEX AI.";
          let resetAt: string | undefined;
          let serverQuota: ServerQuotaSnapshot | undefined;
          try {
            const data = (await res.json()) as {
              error?: string;
              resetAt?: string;
              quota?: ServerQuotaSnapshot;
            };
            if (data.error) errMsg = data.error;
            if (data.resetAt) resetAt = data.resetAt;
            if (data.quota) serverQuota = data.quota;
          } catch {
            // ignore
          }
          if (serverQuota) {
            setQuota(serverQuota);
          }
          if (res.status === 401) {
            handleSignOut();
            return;
          }
          if (res.status === 429) {
            const formatted = formatLimitMessage(errMsg, resetAt);
            setStatusError(formatted);
            setShowPlanButtonInError(true);
            throw new Error(formatted);
          }
          throw new Error(errMsg);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const jsonText = trimmed.slice(5).trim();
            if (!jsonText) continue;

            try {
              const payload = JSON.parse(jsonText) as {
                text?: string;
                done?: boolean;
                error?: string;
                quota?: ServerQuotaSnapshot;
              };

              if (payload.quota) {
                setQuota(payload.quota);
              }

              if (payload.error) {
                flushPendingDelta();
                setSessions((prev) =>
                  prev.map((s) =>
                    s.id === sessionId
                      ? {
                          ...s,
                          updatedAt: Date.now(),
                          messages: s.messages.map((m) =>
                            m.id === assistantMessageId
                              ? { ...m, content: payload.error || "Request failed.", error: true }
                              : m
                          ),
                        }
                      : s
                  )
                );
              } else if (payload.text) {
                fullReply += payload.text;
                scheduleDeltaFlush(payload.text);
              }
            } catch {
              // Ignore partial SSE JSON
            }
          }
        }

        flushPendingDelta();

        if (settings.autoSpeakResponses && fullReply.trim()) {
          void speakTextAloud(fullReply);
        }
      } catch (err) {
        flushPendingDelta();
        if ((err as Error).name !== "AbortError") {
          const message =
            err instanceof Error ? err.message : "Network error while receiving response.";
          setSessions((prev) =>
            prev.map((s) =>
              s.id === sessionId
                ? {
                    ...s,
                    messages: s.messages.map((m) =>
                      m.id === assistantMessageId
                        ? { ...m, content: m.content || message, error: !m.content }
                        : m
                    ),
                  }
                : s
            )
          );
        }
      } finally {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
        }
        requestInFlightRef.current = false;
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [
      authUser,
      formatLimitMessage,
      handleSignOut,
      profile.customInstructions,
      settings.autoSpeakResponses,
      settings.responseStyle,
      speakTextAloud,
    ]
  );

  const generateChatTitle = useCallback(
    async (sessionId: string, firstPrompt: string, lang: LanguageCode) => {
      if (!authUser) return;
      try {
        const res = await fetch("/api/chat/title", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          },
          body: JSON.stringify({ prompt: firstPrompt, language: lang }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { title?: string };
        if (data.title) {
          setSessions((prev) =>
            prev.map((s) => (s.id === sessionId ? { ...s, title: data.title! } : s))
          );
        }
      } catch {
        // Ignore title generation errors
      }
    },
    [authUser]
  );

  const handleSendMessage = useCallback(
    async (overridePrompt?: string) => {
      if (requestInFlightRef.current || isStreaming) return;
      const text = (overridePrompt ?? input).trim();
      const currentAttachments = attachments;

      if ((!text && currentAttachments.length === 0) || !authUser) return;

      if (
        quota?.remaining.messages !== null &&
        quota?.remaining.messages !== undefined &&
        quota.remaining.messages <= 0
      ) {
        setStatusError(formatLimitMessage(strings.limitReachedMessage, quota.resetAt));
        setShowPlanButtonInError(true);
        return;
      }
      if (
        currentAttachments.length > 0 &&
        quota?.remaining.imageAnalyses !== null &&
        quota?.remaining.imageAnalyses !== undefined &&
        quota.remaining.imageAnalyses <= 0
      ) {
        setStatusError(formatLimitMessage(strings.limitReachedMessage, quota.resetAt));
        setShowPlanButtonInError(true);
        return;
      }

      if (
        !activeSessionId &&
        limits.maxSavedChats !== null &&
        sessions.length >= limits.maxSavedChats
      ) {
        setStatusError(formatLimitMessage(strings.limitReachedMessage, quota?.resetAt));
        setShowPlanButtonInError(true);
        return;
      }

      requestInFlightRef.current = true;
      const now = Date.now();
      const userMessage: ChatMessage = {
        id: createId(),
        role: "user",
        content: text,
        attachments: currentAttachments.length > 0 ? currentAttachments : undefined,
        createdAt: now,
      };
      const assistantMessage: ChatMessage = {
        id: createId(),
        role: "assistant",
        content: "",
        createdAt: now + 1,
      };

      let targetSessionId = activeSessionId;
      let historyForApi: ChatMessage[] = [];
      let isNewSession = false;

      if (!targetSessionId) {
        isNewSession = true;
        targetSessionId = createId();
        const fallbackTitle =
          text.slice(0, 42) || (currentAttachments.length > 0 ? "Image Analysis" : strings.newChat);
        const newSession: ChatSession = {
          id: targetSessionId,
          title: fallbackTitle,
          messages: [userMessage, assistantMessage],
          createdAt: now,
          updatedAt: now,
          language: effectiveAiLanguage,
        };
        historyForApi = [userMessage];
        setSessions((prev) => [newSession, ...prev]);
        setActiveSessionId(targetSessionId);
      } else {
        const existing = sessions.find((s) => s.id === targetSessionId);
        historyForApi = [...(existing?.messages.filter((m) => !m.error) ?? []), userMessage];
        setSessions((prev) =>
          prev.map((s) =>
            s.id === targetSessionId
              ? {
                  ...s,
                  updatedAt: now,
                  messages: [...s.messages, userMessage, assistantMessage],
                }
              : s
          )
        );
      }

      if (!overridePrompt) {
        setInput("");
      }
      setAttachments([]);

      await streamResponse(targetSessionId, historyForApi, assistantMessage.id, effectiveAiLanguage);

      if (isNewSession && text) {
        void generateChatTitle(targetSessionId, text, effectiveAiLanguage);
      }
    },
    [
      input,
      attachments,
      isStreaming,
      authUser,
      quota?.remaining.messages,
      quota?.remaining.imageAnalyses,
      quota?.resetAt,
      formatLimitMessage,
      limits.maxSavedChats,
      activeSessionId,
      sessions,
      effectiveAiLanguage,
      strings.limitReachedMessage,
      strings.newChat,
      streamResponse,
      generateChatTitle,
    ]
  );

  const handleRegenerate = useCallback(async () => {
    if (!activeSession || isStreaming || requestInFlightRef.current) return;
    const msgs = activeSession.messages;
    if (msgs.length === 0) return;

    let lastUserIndex = -1;
    for (let i = msgs.length - 1; i >= 0; i--) {
      if (msgs[i].role === "user") {
        lastUserIndex = i;
        break;
      }
    }
    if (lastUserIndex === -1) return;

    requestInFlightRef.current = true;
    const historyUpToUser = msgs.slice(0, lastUserIndex + 1).filter((m) => !m.error);
    const newAssistantId = createId();
    const newAssistantMsg: ChatMessage = {
      id: newAssistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
    };

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              updatedAt: Date.now(),
              messages: [...msgs.slice(0, lastUserIndex + 1), newAssistantMsg],
            }
          : s
      )
    );

    await streamResponse(activeSession.id, historyUpToUser, newAssistantId, effectiveAiLanguage);
  }, [activeSession, effectiveAiLanguage, isStreaming, streamResponse]);

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    requestInFlightRef.current = false;
    setIsStreaming(false);
  }, []);

  const handlePreviewImage = useCallback((src: string, alt?: string) => {
    setLightboxImage({ src, alt });
  }, []);

  const handleQuotaUpdated = useCallback((nextQuota: ServerQuotaSnapshot) => {
    setQuota(nextQuota);
  }, []);

  const handleErrorNotice = useCallback((errText: string, showPlan?: boolean) => {
    setStatusError(errText);
    setShowPlanButtonInError(Boolean(showPlan));
  }, []);

  const startWavDictation = useCallback(async () => {
    if (!isMicrophoneCaptureSupported()) {
      setStatusError(strings.voiceUnsupported);
      return;
    }

    try {
      const recorder = new WavMicRecorder();
      wavRecorderRef.current = recorder;
      await recorder.start((lvl) => setDictationLevel(lvl));
      setIsRecordingDictation(true);
    } catch (err) {
      wavRecorderRef.current = null;
      setIsRecordingDictation(false);
      setStatusError(formatMicrophoneError(err, settings.language));
    }
  }, [settings.language, strings.voiceUnsupported]);

  const stopWavDictationAndTranscribe = useCallback(async () => {
    const recorder = wavRecorderRef.current;
    wavRecorderRef.current = null;
    setIsRecordingDictation(false);
    setDictationLevel(0);
    if (!recorder || !authUser) return;

    try {
      const result = await recorder.stop();
      if (!result.hasAudibleSpeech) {
        setStatusError(strings.noSpeechDetected);
        return;
      }

      setIsTranscribing(true);
      const res = await fetch("/api/transcribe", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          audioData: result.base64Wav,
          mimeType: "audio/wav",
          language: effectiveAiLanguage,
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        error?: string;
        resetAt?: string;
        quota?: ServerQuotaSnapshot;
      };
      if (res.status === 401) {
        handleSignOut();
        return;
      }
      if (data.quota) {
        setQuota(data.quota);
      }
      if (!res.ok) {
        if (res.status === 429) {
          setStatusError(formatLimitMessage(data.error, data.resetAt));
          setShowPlanButtonInError(true);
        } else {
          setStatusError(data.error || formatMicrophoneError("transcribe-failed", settings.language));
        }
        return;
      }

      const transcript = (data.text || "").trim();
      if (!transcript) {
        setStatusError(strings.noSpeechDetected);
        return;
      }

      const combined = [dictationBaseInputRef.current, transcript]
        .filter(Boolean)
        .join(" ");
      setInput(combined);
      textareaRef.current?.focus();
    } catch (err) {
      setStatusError(formatMicrophoneError(err, settings.language));
    } finally {
      setIsTranscribing(false);
    }
  }, [
    authUser,
    effectiveAiLanguage,
    formatLimitMessage,
    handleSignOut,
    settings.language,
    strings.noSpeechDetected,
  ]);

  const toggleDictation = async () => {
    if (isRecordingDictation) {
      userStoppedDictationRef.current = true;
      if (recognitionRef.current) {
        const activeRec = recognitionRef.current;
        recognitionRef.current = null;
        try {
          activeRec.stop();
        } catch {
          // ignore
        }
        setIsRecordingDictation(false);
      }
      if (wavRecorderRef.current) {
        await stopWavDictationAndTranscribe();
      }
      return;
    }

    if (
      quota?.remaining.voiceActions !== null &&
      quota?.remaining.voiceActions !== undefined &&
      quota.remaining.voiceActions <= 0
    ) {
      setStatusError(formatLimitMessage(strings.limitReachedMessage, quota.resetAt));
      setShowPlanButtonInError(true);
      return;
    }

    setStatusError(null);
    setShowPlanButtonInError(false);
    dictationBaseInputRef.current = input.trim();
    userStoppedDictationRef.current = false;

    // 1. Try native browser SpeechRecognition synchronously on click (preserves user activation),
    //    unless a prior session proved SpeechRecognition fails in this environment/locale.
    const RecognitionCtor = getSpeechRecognitionConstructor();
    if (RecognitionCtor && !preferWavFallbackRef.current) {
      try {
        const rec = new RecognitionCtor();
        recognitionRef.current = rec;
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = mapLanguageToBcp47(settings.language);
        rec.maxAlternatives = 1;

        speechRecGotResultRef.current = false;
        speechRecStartTimeRef.current = Date.now();
        let fallbackTriggered = false;

        const triggerFallbackToWav = () => {
          if (fallbackTriggered) return;
          fallbackTriggered = true;
          preferWavFallbackRef.current = true;
          recognitionRef.current = null;
          try {
            rec.abort();
          } catch {
            // ignore
          }
          setIsRecordingDictation(false);
          void startWavDictation();
        };

        rec.onresult = (event) => {
          const finalParts: string[] = [];
          const interimParts: string[] = [];
          for (let i = 0; i < event.results.length; i++) {
            const resItem = event.results[i];
            const chunk = resItem?.[0]?.transcript?.trim() ?? "";
            if (!chunk) continue;
            if (resItem.isFinal) {
              finalParts.push(chunk);
            } else {
              interimParts.push(chunk);
            }
          }
          const spoken = [...finalParts, ...interimParts].join(" ").trim();
          if (spoken) {
            speechRecGotResultRef.current = true;
          }
          const combined = [dictationBaseInputRef.current, spoken]
            .filter(Boolean)
            .join(" ");
          setInput(combined);
        };

        rec.onerror = (ev) => {
          if (ev.error === "aborted") return;
          const recoverableErrors = new Set([
            "network",
            "language-not-supported",
            "service-not-allowed",
            "audio-capture",
          ]);
          if (recoverableErrors.has(ev.error) && isMicrophoneCaptureSupported()) {
            triggerFallbackToWav();
            return;
          }
          recognitionRef.current = null;
          setIsRecordingDictation(false);
          if (ev.error === "no-speech") {
            setStatusError(strings.noSpeechDetected);
            return;
          }
          setStatusError(formatMicrophoneError(ev.error, settings.language));
        };

        rec.onend = () => {
          if (fallbackTriggered) return;
          recognitionRef.current = null;
          const elapsedMs = Date.now() - speechRecStartTimeRef.current;
          // Some browsers/iframes end SpeechRecognition immediately (<900ms) with zero text instead of throwing
          if (
            !userStoppedDictationRef.current &&
            !speechRecGotResultRef.current &&
            elapsedMs < 900 &&
            isMicrophoneCaptureSupported()
          ) {
            triggerFallbackToWav();
            return;
          }
          setIsRecordingDictation(false);
          textareaRef.current?.focus();
        };

        rec.start();
        setIsRecordingDictation(true);
        void checkVoiceQuota().then((ok) => {
          if (!ok && recognitionRef.current === rec) {
            recognitionRef.current = null;
            try {
              rec.abort();
            } catch {
              // ignore
            }
            setIsRecordingDictation(false);
          }
        });
        return;
      } catch {
        preferWavFallbackRef.current = true;
        recognitionRef.current = null;
      }
    }

    // 2. Reliable cross-browser WAV capture -> /api/transcribe (quota consumed atomically on /api/transcribe)
    await startWavDictation();
  };

  const handleOpenVoiceChat = async () => {
    const ok = await checkVoiceQuota();
    if (!ok) return;
    setIsVoiceModalOpen(true);
  };

  const handleSaveVoiceTranscript = (
    turns: Array<{ role: "user" | "assistant"; content: string }>
  ) => {
    if (turns.length === 0) return;
    const now = Date.now();
    const mapped: ChatMessage[] = turns.map((t, idx) => ({
      id: createId(),
      role: t.role,
      content: t.content,
      createdAt: now + idx,
    }));

    if (activeSessionId) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? { ...s, updatedAt: now, messages: [...s.messages, ...mapped] }
            : s
        )
      );
    } else {
      const id = createId();
      const firstUser = turns.find((t) => t.role === "user")?.content ?? strings.voiceChat;
      const newSession: ChatSession = {
        id,
        title: firstUser.slice(0, 42),
        messages: mapped,
        createdAt: now,
        updatedAt: now,
        language: effectiveAiLanguage,
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(id);
    }
  };

  const messages = activeSession?.messages ?? [];

  if (viewMode === "admin") {
    return (
      <AdminDashboard
        adminAuthenticated={adminAuthenticated}
        customLogoUrl={customLogoUrl}
        defaultEmailHint={authUser?.isOwner ? authUser.email : ""}
        onAuthenticated={() => setAdminAuthenticated(true)}
        onLogout={() => {
          setAdminAuthenticated(false);
          void fetch("/api/admin/auth/logout", {
            method: "POST",
            credentials: "include",
            headers: { "X-Requested-With": "SYNEX-AI" },
          }).catch(() => {});
        }}
        onBackToChat={() => {
          navigateToMode("chat");
          void refreshUserSession();
        }}
        onPublicConfigChanged={() => {
          void refreshPublicConfig();
          void refreshUserSession();
        }}
      />
    );
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 bg-[#050508] text-slate-200">
        <SynexLogo customLogoUrl={customLogoUrl} size={44} />
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-blue-400" />
          <span>SYNEX AI</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <>
        <PublicLandingPage
          customLogoUrl={customLogoUrl}
          language={settings.language}
          strings={strings}
          allowNewUsers={publicConfig?.allowNewUsers ?? true}
          pricing={publicConfig?.pricing}
          onChangeLanguage={(lang) => setSettings((prev) => ({ ...prev, language: lang }))}
          onAuthSuccess={handleAuthSuccess}
          onOpenAdminConsole={() => navigateToMode("admin")}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div
      className="relative flex h-[100dvh] w-full overflow-hidden bg-[#050508] text-slate-100"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        if (e.dataTransfer.files?.length) {
          addImageFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Subtle top atmospheric blue-purple glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(59,130,246,0.14),rgba(139,92,246,0.08),transparent)]"
      />

      {/* Drag-and-drop overlay */}
      {isDraggingFile && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-blue-500/70 bg-[#0A0C16] px-10 py-8 text-center">
            <ImagePlus className="h-10 w-10 text-blue-400" />
            <p className="font-display text-base font-semibold text-white">
              Drop image to analyze with SYNEX AI
            </p>
          </div>
        </div>
      )}

      {/* Left Sidebar */}
      <Sidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        language={settings.language}
        customLogoUrl={customLogoUrl}
        profile={profile}
        tier={tier}
        isOwner={authUser.isOwner}
        subscriptionExpiresAt={quota?.subscriptionExpiresAt ?? authUser.subscriptionExpiresAt}
        pricing={publicConfig?.pricing}
        dailyMessageLimit={limits.dailyMessages}
        remainingMessages={remainingMessages}
        usage={usage}
        strings={strings}
        isOpenMobile={isSidebarOpenMobile}
        isCollapsedDesktop={isSidebarCollapsedDesktop}
        onCloseMobile={() => setIsSidebarOpenMobile(false)}
        onToggleCollapseDesktop={() => setIsSidebarCollapsedDesktop((c) => !c)}
        onNewChat={handleNewChat}
        onSelectSession={(id) => {
          setActiveSessionId(id);
          setStatusError(null);
          setShowPlanButtonInError(false);
        }}
        onRenameSession={handleRenameSession}
        onTogglePinSession={handleTogglePinSession}
        onDeleteSession={handleDeleteSession}
        onChangeLanguage={(lang) => setSettings((prev) => ({ ...prev, language: lang }))}
        onOpenSettings={(tab = "profile") => setSettingsModalState({ open: true, tab })}
        onOpenUpgradeCheckout={() => setIsProCheckoutOpen(true)}
        onOpenAdminDashboard={authUser.isOwner ? () => navigateToMode("admin") : undefined}
        onSignOut={handleSignOut}
      />

      {/* Main Chat Workspace */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="flex min-h-[3.5rem] shrink-0 items-center justify-between gap-2 sm:gap-3 border-b border-white/[0.06] bg-[#050508]/90 px-3 sm:px-5 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpenMobile(true)}
              aria-label="Open sidebar"
              className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-300 hover:bg-white/[0.07] hover:text-white transition-colors shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>

            {isSidebarCollapsedDesktop && (
              <button
                type="button"
                onClick={() => setIsSidebarCollapsedDesktop(false)}
                aria-label="Expand sidebar"
                className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-300 hover:bg-white/[0.07] hover:text-white transition-colors shrink-0"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}

            <div
              className={`flex items-center gap-2 min-w-0 ${
                isSidebarCollapsedDesktop ? "flex" : "flex md:hidden"
              }`}
            >
              <SynexLogo customLogoUrl={customLogoUrl} size={28} />
              <span className="font-display text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0">
                SYNEX AI
              </span>
            </div>

            {activeSession && (
              <span className="hidden sm:inline-block truncate text-sm font-medium text-slate-300 max-w-[220px] lg:max-w-[380px]">
                {activeSession.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {authUser.isOwner && (
              <button
                type="button"
                onClick={() => navigateToMode("admin")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/35 bg-blue-600/15 px-2.5 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/25 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
                <span className="hidden sm:inline">{strings.adminDashboard}</span>
                <span className="sm:hidden">Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (tier !== "pro") {
                  setIsProCheckoutOpen(true);
                } else {
                  setSettingsModalState({ open: true, tab: "plan" });
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                tier === "pro"
                  ? "border-white/[0.08] bg-[#0C0F1A] text-slate-200 hover:border-purple-500/40"
                  : "border-purple-500/40 bg-gradient-to-r from-blue-600/20 to-purple-600/25 text-white hover:from-blue-600/35 hover:to-purple-600/40"
              }`}
            >
              <Crown
                className={`h-3.5 w-3.5 ${
                  tier === "pro" ? "text-purple-400" : "text-blue-300"
                }`}
              />
              {(() => {
                const currency = publicConfig?.pricing?.currency ?? "USD";
                const price = publicConfig?.pricing?.proMonthly ?? 5;
                const days = publicConfig?.pricing?.proDurationDays ?? 30;
                const symbol = currency === "EUR" ? "€" : currency === "USD" ? "$" : "";
                const formattedPrice =
                  currency === "UZS"
                    ? `${price.toLocaleString()} so'm`
                    : `${symbol}${price}`;
                return (
                  <>
                    {tier === "pro" ? (
                      <span>PRO</span>
                    ) : (
                      <>
                        <span className="sm:hidden">{strings.upgradeProCta} · {formattedPrice}</span>
                        <span className="hidden sm:inline">
                          {strings.upgradeProCta} · {formattedPrice}/{days}d
                        </span>
                      </>
                    )}
                    {remainingMessages !== null && (
                      <span className="hidden md:inline font-mono tabular-nums text-[11px] text-slate-300">
                        · {remainingMessages} {strings.remainingToday}
                      </span>
                    )}
                  </>
                );
              })()}
            </button>

            <select
              value={settings.language}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  language: e.target.value as LanguageCode,
                }))
              }
              aria-label={strings.languageLabel}
              className="hidden sm:block rounded-xl border border-white/[0.08] bg-[#0C0F1A] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-blue-500/40 focus:border-blue-500 focus:outline-none cursor-pointer min-h-[36px]"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#0C0F1A]">
                  {opt.nativeName}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleOpenVoiceChat()}
              aria-label={strings.voiceChat}
              className="inline-flex h-11 sm:h-9 min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-xl border border-purple-500/30 bg-gradient-to-r from-blue-600/20 to-purple-600/25 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-white hover:from-blue-600/35 hover:to-purple-600/40 transition-all whitespace-nowrap shrink-0"
            >
              <AudioLines className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-purple-300" />
              <span className="hidden sm:inline">{strings.voiceChat}</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsModalState({ open: true, tab: "settings" })}
              aria-label={strings.profileSettings}
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-300 hover:bg-white/[0.08] hover:text-white transition-colors shrink-0"
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleNewChat}
              aria-label={strings.newChat}
              className="md:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] shrink-0"
            >
              <Plus className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={strings.signOut}
              aria-label={strings.signOut}
              className="inline-flex h-11 sm:h-9 min-w-[44px] sm:min-w-0 items-center justify-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/20 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5 shrink-0" />
              <span className="hidden sm:inline">{strings.signOut}</span>
            </button>
          </div>
        </header>

        {/* Maintenance Mode Notice */}
        {publicConfig?.maintenanceMode && (
          <div className="border-b border-amber-500/30 bg-amber-950/35 px-4 py-2 text-center text-xs text-amber-200">
            {publicConfig.maintenanceMessage}
          </div>
        )}

        {/* Scrollable Message Area */}
        <main className="flex-1 overflow-y-auto px-3 sm:px-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center py-8 sm:py-12 text-center">
              <div className="mb-5 rounded-2xl border border-white/10 bg-[#0A0C15] p-3.5 shadow-[0_0_50px_rgba(79,70,229,0.16)]">
                <SynexLogo customLogoUrl={customLogoUrl} size={48} />
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white [text-wrap:balance] max-w-xl">
                {strings.greetingTitle}
              </h1>
              <p className="mt-2.5 max-w-lg text-sm sm:text-[15px] leading-relaxed text-slate-400">
                {strings.greetingSubtitle}
              </p>

              {/* Starter Prompts Grid */}
              <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-2 text-left">
                {strings.starters.map((starter) => (
                  <button
                    key={starter.title}
                    type="button"
                    onClick={() => {
                      if (starter.mode === "image") {
                        imageInputRef.current?.click();
                      } else {
                        handleSendMessage(starter.prompt);
                      }
                    }}
                    className="group flex flex-col justify-between gap-1.5 rounded-2xl border border-white/[0.08] bg-[#0A0C14] p-4 hover:border-blue-500/35 hover:bg-[#0E1220] transition-all text-left"
                  >
                    <span className="font-display text-sm font-semibold text-slate-100 group-hover:text-white">
                      {starter.title}
                    </span>
                    <span className="text-xs text-slate-400 leading-relaxed">
                      {starter.subtitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-7 py-6 sm:py-8">
              {messages.map((msg, idx) => {
                const isLast = idx === messages.length - 1;
                return (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isStreaming={isStreaming && isLast && msg.role === "assistant"}
                    isLastAssistant={isLast && msg.role === "assistant"}
                    customLogoUrl={customLogoUrl}
                    language={effectiveAiLanguage}
                    voiceName={settings.voiceName}
                    voiceEngine={settings.voiceEngine}
                    voiceStyle={settings.voiceStyle}
                    strings={strings}
                    onRegenerate={handleRegenerate}
                    onPreviewImage={handlePreviewImage}
                    onVoiceAction={checkVoiceQuota}
                    onQuotaUpdated={handleQuotaUpdated}
                    onErrorNotice={handleErrorNotice}
                  />
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </main>

        {/* Bottom Message Composer */}
        <footer className="shrink-0 bg-gradient-to-t from-[#050508] via-[#050508] to-transparent px-3 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <div className="mx-auto max-w-3xl space-y-2">
            {statusError && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
                <span className="flex-1 min-w-[180px]">{statusError}</span>
                <div className="flex items-center gap-2 shrink-0">
                  {showPlanButtonInError && (
                    <button
                      type="button"
                      onClick={() => {
                        if (tier !== "pro") {
                          setIsProCheckoutOpen(true);
                        } else {
                          setSettingsModalState({ open: true, tab: "plan" });
                        }
                      }}
                      className="rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-1.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 whitespace-nowrap"
                    >
                      {tier !== "pro" ? strings.upgradeProCta : strings.openPlanSettings}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusError(null);
                      setShowPlanButtonInError(false);
                    }}
                    aria-label="Dismiss error"
                    className="rounded p-1 text-red-300 hover:bg-red-500/20"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-2xl border border-white/10 bg-[#0B0D16] p-2.5 shadow-[0_8px_32px_rgba(0,0,0,0.45)] focus-within:border-blue-500/45 transition-colors">
              {/* Live Voice Input Capture Bar */}
              {(isRecordingDictation || isTranscribing) && (
                <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-purple-500/25 bg-gradient-to-r from-blue-950/50 to-purple-950/50 px-3 py-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {isTranscribing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-purple-300 shrink-0" />
                        <span className="truncate font-medium text-purple-100">
                          {strings.transcribing}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="h-2 w-2 rounded-full bg-red-400 animate-pulse shrink-0" />
                        <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden="true">
                          {[0.45, 0.75, 1, 0.7, 0.4].map((weight, idx) => {
                            const activeLevel = Math.max(0.18, dictationLevel * weight);
                            return (
                              <span
                                key={idx}
                                className="w-1 rounded-full bg-gradient-to-t from-blue-400 to-purple-400 transition-all duration-100"
                                style={{ height: `${Math.round(activeLevel * 16)}px` }}
                              />
                            );
                          })}
                        </div>
                        <span className="truncate font-medium text-slate-100">
                          {strings.listeningSpeakNow}
                        </span>
                      </>
                    )}
                  </div>
                  {isRecordingDictation && (
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-[11px] text-slate-300">
                        {recordingSeconds}s
                      </span>
                      <button
                        type="button"
                        onClick={toggleDictation}
                        className="rounded-lg border border-red-500/35 bg-red-500/20 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-500/30 transition-colors"
                      >
                        {strings.stopRecording}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Attached Images Preview + Quick Analysis Prompts */}
              {attachments.length > 0 && (
                <div className="mb-2.5 space-y-2 px-1">
                  <div className="flex flex-wrap gap-2">
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="relative group overflow-hidden rounded-xl border border-white/10 bg-[#050508]"
                      >
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          referrerPolicy="no-referrer"
                          onClick={() =>
                            setLightboxImage({ src: att.dataUrl, alt: att.name })
                          }
                          className="h-16 w-16 object-cover cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAttachments((prev) =>
                              prev.filter((a) => a.id !== att.id)
                            )
                          }
                          aria-label="Remove attachment"
                          className="absolute right-1 top-1 rounded-full bg-black/75 p-1 text-slate-200 hover:bg-red-600 hover:text-white transition-colors"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Interactive 1-tap Image Analysis Quick Actions */}
                  <div className="flex flex-wrap gap-1.5">
                    {strings.imageQuickPrompts.map((qp) => (
                      <button
                        key={qp.label}
                        type="button"
                        disabled={isStreaming}
                        onClick={() => handleSendMessage(qp.prompt)}
                        className="rounded-lg border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        {qp.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onPaste={(e) => {
                  const files = e.clipboardData?.files;
                  if (files && files.length > 0) {
                    const hasImages = Array.from(files).some((f) =>
                      f.type.startsWith("image/")
                    );
                    if (hasImages) {
                      e.preventDefault();
                      addImageFiles(files);
                    }
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  isRecordingDictation
                    ? `${strings.listeningSpeakNow} (${recordingSeconds}s)`
                    : isTranscribing
                    ? strings.transcribing
                    : strings.inputPlaceholder
                }
                className="max-h-44 w-full resize-none bg-transparent px-2 py-1.5 text-[15px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />

              <div className="mt-1.5 flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1">
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    multiple={tier === "pro"}
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files) addImageFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    title={strings.attachImage}
                    aria-label={strings.attachImage}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/[0.07] hover:text-blue-300 transition-colors"
                  >
                    <ImagePlus className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleDictation}
                    disabled={isTranscribing}
                    title={
                      isRecordingDictation
                        ? strings.stopRecording
                        : strings.voiceDictate
                    }
                    aria-label={
                      isRecordingDictation
                        ? strings.stopRecording
                        : strings.voiceDictate
                    }
                    className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-2.5 transition-colors ${
                      isRecordingDictation
                        ? "bg-red-500/20 text-red-300 border border-red-500/35"
                        : "text-slate-400 hover:bg-white/[0.07] hover:text-purple-300"
                    }`}
                  >
                    {isTranscribing ? (
                      <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
                    ) : isRecordingDictation ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        <span className="font-mono tabular-nums text-xs font-medium">
                          {strings.stopRecording} · {recordingSeconds}s
                        </span>
                      </>
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleOpenVoiceChat()}
                    title={strings.voiceChat}
                    aria-label={strings.voiceChat}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/[0.07] hover:text-purple-300 transition-colors"
                  >
                    <AudioLines className="h-4 w-4" />
                  </button>
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStopStreaming}
                    aria-label={strings.stop}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{strings.stop}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSendMessage()}
                    disabled={!input.trim() && attachments.length === 0}
                    aria-label={strings.send}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-sm hover:from-blue-500 hover:to-purple-500 disabled:opacity-35 disabled:cursor-not-allowed transition-all shrink-0"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <p className="text-center text-[11px] text-slate-500">
              {strings.disclaimer}
            </p>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <VoiceChatModal
        isOpen={isVoiceModalOpen}
        language={settings.language}
        aiLanguage={effectiveAiLanguage}
        initialVoiceName={settings.voiceName}
        initialVoiceStyle={settings.voiceStyle}
        isAuthenticated={Boolean(authUser)}
        strings={strings}
        onChangeLanguage={(lang) =>
          setSettings((prev) => ({ ...prev, language: lang }))
        }
        onQuotaUpdated={(nextQuota) => setQuota(nextQuota)}
        onClose={() => setIsVoiceModalOpen(false)}
        onSaveTranscript={handleSaveVoiceTranscript}
      />

      <LogoModal
        isOpen={isLogoModalOpen}
        customLogoUrl={customLogoUrl}
        strings={strings}
        onClose={() => setIsLogoModalOpen(false)}
        onSaveLogo={setCustomLogoUrl}
      />

      <SettingsModal
        isOpen={settingsModalState.open}
        initialTab={settingsModalState.tab}
        profile={profile}
        settings={settings}
        tier={tier}
        isOwner={authUser.isOwner}
        subscriptionStatus={authUser.subscriptionStatus}
        subscriptionExpiresAt={quota?.subscriptionExpiresAt ?? authUser.subscriptionExpiresAt}
        quota={quota}
        tierLimits={effectiveTierLimits}
        pricing={publicConfig?.pricing}
        usage={usage}
        savedChatsCount={sessions.length}
        customLogoUrl={customLogoUrl}
        strings={strings}
        onClose={() => setSettingsModalState((s) => ({ ...s, open: false }))}
        onUpdateProfile={handleUpdateProfile}
        onUpdateSettings={setSettings}
        onOpenLogoModal={() => setIsLogoModalOpen(true)}
        onOpenAdminConsole={authUser.isOwner ? () => navigateToMode("admin") : undefined}
        onOpenUpgradeCheckout={() => setIsProCheckoutOpen(true)}
        onExportChats={handleExportChats}
        onClearAllChats={handleClearAll}
        onSignOut={handleSignOut}
      />

      <ProCheckoutModal
        isOpen={isProCheckoutOpen}
        language={settings.language}
        authUser={authUser}
        quota={quota}
        pricing={publicConfig?.pricing}
        proLimits={effectiveTierLimits.pro}
        onClose={() => setIsProCheckoutOpen(false)}
        onSubscriptionActivated={({ user: nextUser, quota: nextQuota }) => {
          setAuthUser(nextUser);
          if (nextQuota) {
            setQuota(nextQuota);
          }
          setStatusError(null);
          setShowPlanButtonInError(false);
          void refreshPublicConfig();
        }}
      />

      <ImageLightbox
        src={lightboxImage?.src ?? null}
        alt={lightboxImage?.alt}
        onClose={() => setLightboxImage(null)}
      />

      <OfflineIndicator />
    </div>
  );
}
