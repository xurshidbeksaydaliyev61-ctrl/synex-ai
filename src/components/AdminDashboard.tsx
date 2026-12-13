import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Cpu,
  CreditCard,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  AccountTier,
  AdminOnlySettings,
  AdminOverviewData,
  AiModelConfig,
  CheckoutOrder,
  CloudflareConnectionTestResult,
  CloudflareFailoverTestResult,
  GroqConnectionTestResult,
  GroqFailoverTestResult,
  OpenRouterConnectionTestResult,
  PaymentGatewayConfig,
  PaymentRecord,
  PricingConfig,
  RegisteredUserRecord,
  TierLimits,
} from "../types/chat";
import { SynexLogo } from "./SynexLogo";

type AdminSection =
  | "overview"
  | "users"
  | "revenue"
  | "limits"
  | "models"
  | "settings";

interface AdminDashboardProps {
  adminAuthenticated: boolean;
  customLogoUrl: string | null;
  defaultEmailHint?: string;
  onAuthenticated: (email: string) => void;
  onLogout: () => void;
  onBackToChat: () => void;
  onPublicConfigChanged: () => void;
}

const MODEL_OPTIONS = [
  { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (Fast Multilingual)" },
  { id: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite (Low Latency)" },
  { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash (Balanced)" },
];

const GROQ_CHAT_MODEL_OPTIONS = [
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Recommended)" },
  { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B (Fast)" },
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B (Multilingual)" },
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant" },
];

const GROQ_VISION_MODEL_OPTIONS = [
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B Vision (Recommended)" },
  { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B Vision" },
  { id: "meta-models/muse-spark-open", label: "Muse Spark Open Vision" },
];

const GROQ_TRANSCRIPTION_MODEL_OPTIONS = [
  { id: "whisper-large-v3-turbo", label: "Whisper Large V3 Turbo (Fast STT)" },
  { id: "whisper-large-v3", label: "Whisper Large V3 (High Accuracy)" },
];

const OPENROUTER_CHAT_MODEL_OPTIONS = [
  { id: "google/gemma-4-31b-it:free", label: "Google Gemma 4 31B (Free · Recommended)" },
  { id: "google/gemma-4-26b-a4b-it:free", label: "Google Gemma 4 26B A4B (Free · Fast)" },
  { id: "nvidia/nemotron-3.5-lightning:free", label: "NVIDIA Nemotron 3.5 Lightning (Free)" },
  { id: "nvidia/nemotron-3.5-super-vl:free", label: "NVIDIA Nemotron 3.5 Super VL (Free)" },
  { id: "meta/muse-ember-1.1:free", label: "Meta Muse Ember 1.1 (Free)" },
  { id: "openrouter/free", label: "OpenRouter Free Models Router (Free)" },
];

const OPENROUTER_VISION_MODEL_OPTIONS = [
  { id: "google/gemma-4-31b-it:free", label: "Google Gemma 4 31B Vision (Free · Recommended)" },
  { id: "google/gemma-4-26b-a4b-it:free", label: "Google Gemma 4 26B A4B Vision (Free)" },
  { id: "nvidia/nemotron-3.5-super-vl:free", label: "NVIDIA Nemotron 3.5 Super VL (Free)" },
  { id: "meta/muse-ember-1.1:free", label: "Meta Muse Ember 1.1 Vision (Free)" },
  { id: "openrouter/free", label: "OpenRouter Free Models Router (Free)" },
];

const CLOUDFLARE_CHAT_MODEL_OPTIONS = [
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B FP8 Fast (Recommended)" },
  { id: "@cf/meta/llama-3.1-8b-instruct", label: "Llama 3.1 8B Instruct (Low Latency)" },
  { id: "@cf/qwen/qwen2.5-coder-32b-instruct", label: "Qwen 2.5 Coder 32B Instruct" },
  { id: "@cf/google/gemma-3-12b-it", label: "Gemma 3 12B IT (Multilingual)" },
];

const CLOUDFLARE_VISION_MODEL_OPTIONS = [
  { id: "@cf/meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B Vision (Recommended)" },
  { id: "@cf/google/gemma-3-12b-it", label: "Gemma 3 12B Vision" },
];

const CLOUDFLARE_TRANSCRIPTION_MODEL_OPTIONS = [
  { id: "@cf/openai/whisper-large-v3-turbo", label: "Whisper Large V3 Turbo (Fast STT)" },
  { id: "@cf/openai/whisper", label: "Whisper Base (Multilingual STT)" },
];

function formatMoney(amount: number, currency: string): string {
  if (currency === "UZS") {
    return `${Math.round(amount).toLocaleString("en-US")} UZS`;
  }
  const symbol = currency === "EUR" ? "€" : "$";
  return `${symbol}${amount.toLocaleString("en-US", {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminAuthenticated,
  customLogoUrl,
  defaultEmailHint = "",
  onAuthenticated,
  onLogout,
  onBackToChat,
  onPublicConfigChanged,
}) => {
  // Auth gate state
  const [authStatus, setAuthStatus] = useState<{
    loading: boolean;
    needsSetup: boolean;
    envPasscodeActive: boolean;
  }>({ loading: true, needsSetup: false, envPasscodeActive: false });
  const [authEmail, setAuthEmail] = useState(defaultEmailHint);
  const [authPassword, setAuthPassword] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Dashboard state
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<RegisteredUserRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [testPayments, setTestPayments] = useState<PaymentRecord[]>([]);
  const [testOrders, setTestOrders] = useState<Array<CheckoutOrder & { userEmail?: string }>>([]);
  const [paymentGateway, setPaymentGateway] = useState<PaymentGatewayConfig | null>(null);
  const [paymentHistoryTab, setPaymentHistoryTab] = useState<"production" | "test">("production");
  const [loadingData, setLoadingData] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Filters & modals inside sections
  const [userSearch, setUserSearch] = useState("");
  const [userTierFilter, setUserTierFilter] = useState<"all" | "free" | "pro">("all");
  const [userStatusFilter, setUserStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [showAddUser, setShowAddUser] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserTier, setNewUserTier] = useState<AccountTier>("free");

  // Payment entry form
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [payEmail, setPayEmail] = useState("");
  const [payPlan, setPayPlan] = useState<PaymentRecord["plan"]>("pro_monthly");
  const [payAmount, setPayAmount] = useState("5");
  const [payMethod, setPayMethod] = useState<PaymentRecord["method"]>("manual_invoice");
  const [payNote, setPayNote] = useState("");
  const [payUpgradeUser, setPayUpgradeUser] = useState(true);

  // Editable configuration drafts
  const [limitsDraft, setLimitsDraft] = useState<Record<AccountTier, TierLimits> | null>(null);
  const [pricingDraft, setPricingDraft] = useState<PricingConfig | null>(null);
  const [aiDraft, setAiDraft] = useState<AiModelConfig | null>(null);
  const [adminSettingsDraft, setAdminSettingsDraft] = useState<AdminOnlySettings | null>(null);
  const [savingSection, setSavingSection] = useState<string | null>(null);

  // Password rotation state
  const [currentAdminPass, setCurrentAdminPass] = useState("");
  const [newAdminPass, setNewAdminPass] = useState("");

  // Groq & Cloudflare connection test states
  const [testingGroq, setTestingGroq] = useState(false);
  const [groqTestResult, setGroqTestResult] = useState<GroqConnectionTestResult | null>(null);
  const [testingGroqFailover, setTestingGroqFailover] = useState(false);
  const [groqFailoverResult, setGroqFailoverResult] = useState<GroqFailoverTestResult | null>(null);
  const [testingOpenRouter, setTestingOpenRouter] = useState(false);
  const [openrouterTestResult, setOpenrouterTestResult] =
    useState<OpenRouterConnectionTestResult | null>(null);
  const [testingCloudflare, setTestingCloudflare] = useState(false);
  const [cloudflareTestResult, setCloudflareTestResult] =
    useState<CloudflareConnectionTestResult | null>(null);
  const [testingCloudflareFailover, setTestingCloudflareFailover] = useState(false);
  const [cloudflareFailoverResult, setCloudflareFailoverResult] =
    useState<CloudflareFailoverTestResult | null>(null);

  // Chart hover index
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  const checkAuthStatus = useCallback(async () => {
    setAuthStatus((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch("/api/admin/auth/status", {
        credentials: "include",
        cache: "no-store",
      });
      const data = (await res.json()) as {
        needsSetup?: boolean;
        envPasscodeActive?: boolean;
        authenticated?: boolean;
        adminEmail?: string | null;
      };
      if (data.authenticated) {
        onAuthenticated(data.adminEmail || defaultEmailHint || "");
      }
      setAuthStatus({
        loading: false,
        needsSetup: Boolean(data.needsSetup),
        envPasscodeActive: Boolean(data.envPasscodeActive),
      });
    } catch {
      setAuthStatus({ loading: false, needsSetup: false, envPasscodeActive: false });
    }
  }, [defaultEmailHint, onAuthenticated]);

  useEffect(() => {
    if (!authEmail && defaultEmailHint) {
      setAuthEmail(defaultEmailHint);
    }
  }, [authEmail, defaultEmailHint]);

  useEffect(() => {
    if (!adminAuthenticated) {
      void checkAuthStatus();
    }
  }, [adminAuthenticated, checkAuthStatus]);

  const adminFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      if (!adminAuthenticated) {
        throw new Error("Admin session required.");
      }
      const res = await fetch(url, {
        ...init,
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
          ...(init.headers || {}),
        },
      });
      if (res.status === 401) {
        onLogout();
        throw new Error("Admin session expired. Please sign in again.");
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || "Request failed.");
      }
      return data;
    },
    [adminAuthenticated, onLogout]
  );

  const loadAllAdminData = useCallback(async () => {
    if (!adminAuthenticated) return;
    setLoadingData(true);
    try {
      const [ov, usr, pay] = await Promise.all([
        adminFetch("/api/admin/overview") as Promise<AdminOverviewData>,
        adminFetch("/api/admin/users") as Promise<{ users: RegisteredUserRecord[] }>,
        adminFetch("/api/admin/payments") as Promise<{
          payments: PaymentRecord[];
          productionPayments?: PaymentRecord[];
          testPayments?: PaymentRecord[];
          testOrders?: Array<CheckoutOrder & { userEmail?: string }>;
          gateway?: PaymentGatewayConfig;
        }>,
      ]);
      setOverview(ov);
      setUsers(usr.users);
      setPayments(pay.productionPayments ?? pay.payments);
      setTestPayments(pay.testPayments ?? []);
      setTestOrders(pay.testOrders ?? []);
      setPaymentGateway(pay.gateway ?? null);
      setLimitsDraft(ov.tierLimits);
      setPricingDraft(ov.pricing);
      setAiDraft(ov.aiConfig);
      setAdminSettingsDraft(ov.adminSettings);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load admin data.",
      });
    } finally {
      setLoadingData(false);
    }
  }, [adminFetch, adminAuthenticated]);

  useEffect(() => {
    if (adminAuthenticated) {
      void loadAllAdminData();
    }
  }, [adminAuthenticated, loadAllAdminData]);

  const handleClaimOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authStatus.needsSetup) {
      if (authPassword.length < 8) {
        setAuthError("Admin password must be at least 8 characters long.");
        return;
      }
      if (authPassword !== authConfirmPassword) {
        setAuthError("Passwords do not match.");
        return;
      }
    }

    setAuthSubmitting(true);
    try {
      const endpoint = authStatus.needsSetup
        ? "/api/admin/auth/claim"
        : "/api/admin/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          email: authEmail.trim(),
          password: authPassword,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        admin?: { email: string };
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.admin) {
        setAuthError(data.error || "Authentication failed.");
        return;
      }
      setAuthPassword("");
      setAuthConfirmPassword("");
      onAuthenticated(data.admin.email);
    } catch {
      setAuthError("Network error during authentication.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userTierFilter !== "all" && u.tier !== userTierFilter) return false;
      if (userStatusFilter !== "all" && u.status !== userStatusFilter) return false;
      if (q) {
        return (
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, userSearch, userTierFilter, userStatusFilter]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingSection("createUser");
    try {
      await adminFetch("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          tier: newUserTier,
          status: "active",
        }),
      });
      setNewUserName("");
      setNewUserEmail("");
      setShowAddUser(false);
      setFeedback({ type: "ok", text: "User registered successfully." });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not create user.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: { tier?: AccountTier; status?: "active" | "suspended" }
  ) => {
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      setFeedback({ type: "ok", text: "User updated." });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Update failed.",
      });
    }
  };

  const handleDeleteUser = async (userId: string) => {
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: "DELETE",
      });
      setFeedback({ type: "ok", text: "User removed." });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Could not delete user.",
      });
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSavingSection("payment");
    try {
      await adminFetch("/api/admin/payments", {
        method: "POST",
        body: JSON.stringify({
          userEmail: payEmail,
          plan: payPlan,
          amount: Number(payAmount),
          currency: pricingDraft?.currency || "USD",
          method: payMethod,
          note: payNote,
          upgradeUserToPro: payUpgradeUser,
        }),
      });
      setPayEmail("");
      setPayNote("");
      setShowAddPayment(false);
      setFeedback({ type: "ok", text: "Payment record saved." });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save payment.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  const handleTogglePaymentStatus = async (payment: PaymentRecord) => {
    const nextStatus = payment.status === "completed" ? "refunded" : "completed";
    setFeedback(null);
    try {
      await adminFetch(`/api/admin/payments/${encodeURIComponent(payment.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({ type: "ok", text: `Payment marked as ${nextStatus}.` });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update payment.",
      });
    }
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pricingDraft) return;
    setSavingSection("pricing");
    setFeedback(null);
    try {
      await adminFetch("/api/admin/pricing", {
        method: "PUT",
        body: JSON.stringify(pricingDraft),
      });
      setFeedback({ type: "ok", text: "Subscription pricing saved." });
      onPublicConfigChanged();
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save pricing.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!limitsDraft) return;
    setSavingSection("limits");
    setFeedback(null);
    try {
      await adminFetch("/api/admin/limits", {
        method: "PUT",
        body: JSON.stringify(limitsDraft),
      });
      setFeedback({ type: "ok", text: "FREE and PRO daily limits updated live." });
      onPublicConfigChanged();
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save limits.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  const handleSaveModels = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDraft) return;
    setSavingSection("models");
    setFeedback(null);
    try {
      await adminFetch("/api/admin/models", {
        method: "PUT",
        body: JSON.stringify(aiDraft),
      });
      setFeedback({ type: "ok", text: "AI model settings applied." });
      onPublicConfigChanged();
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to update AI settings.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  const handleTestGroqConnection = async () => {
    if (!adminAuthenticated) return;
    setTestingGroq(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/providers/groq/test", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          chatModel: aiDraft?.groqChatModel,
        }),
      });
      if (res.status === 401) {
        onLogout();
        throw new Error("Admin session expired. Please sign in again.");
      }
      const data = (await res.json()) as GroqConnectionTestResult;
      setGroqTestResult(data);
      await loadAllAdminData();
    } catch (err) {
      setGroqTestResult({
        ok: false,
        configured: Boolean(overview?.securityStatus.groqKeyConfigured),
        status: "error",
        selectedChatModel: aiDraft?.groqChatModel,
        message: err instanceof Error ? err.message : "Failed to run Groq connection test.",
      });
    } finally {
      setTestingGroq(false);
    }
  };

  const handleTestGroqFailover = async () => {
    if (!adminAuthenticated) return;
    setTestingGroqFailover(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/providers/groq/failover-test", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          chatModel: aiDraft?.groqChatModel,
          groqBackupEnabled: aiDraft?.groqBackupEnabled,
        }),
      });
      if (res.status === 401) {
        onLogout();
        throw new Error("Admin session expired. Please sign in again.");
      }
      const data = (await res.json()) as GroqFailoverTestResult;
      setGroqFailoverResult(data);
      await loadAllAdminData();
    } catch (err) {
      setGroqFailoverResult({
        ok: false,
        configured: Boolean(overview?.securityStatus.groqKeyConfigured),
        simulatedPrimaryProvider: "gemini",
        simulatedErrorStatusCode: 503,
        simulatedErrorCategory: "server_error",
        simulatedErrorSummary: "HTTP 503 temporary server error on Gemini.",
        failoverTriggered: false,
        handledByProvider: null,
        message: err instanceof Error ? err.message : "Failed to run Groq failover test.",
      });
    } finally {
      setTestingGroqFailover(false);
    }
  };

  const handleTestOpenRouterConnection = async () => {
    if (!adminAuthenticated) return;
    setTestingOpenRouter(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/providers/openrouter/test", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          chatModel: aiDraft?.openrouterChatModel,
          visionModel: aiDraft?.openrouterVisionModel,
        }),
      });
      if (res.status === 401) {
        onLogout();
        throw new Error("Admin session expired. Please sign in again.");
      }
      const data = (await res.json()) as OpenRouterConnectionTestResult;
      setOpenrouterTestResult(data);
      await loadAllAdminData();
    } catch (err) {
      setOpenrouterTestResult({
        ok: false,
        configured: Boolean(overview?.securityStatus.openrouterKeyConfigured),
        status: "error",
        selectedChatModel: aiDraft?.openrouterChatModel,
        message:
          err instanceof Error ? err.message : "Failed to run OpenRouter connection test.",
      });
    } finally {
      setTestingOpenRouter(false);
    }
  };

  const handleTestCloudflareConnection = async () => {
    if (!adminAuthenticated) return;
    setTestingCloudflare(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/providers/cloudflare/test", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          chatModel: aiDraft?.cloudflareChatModel,
          visionModel: aiDraft?.cloudflareVisionModel,
          transcriptionModel: aiDraft?.cloudflareTranscriptionModel,
        }),
      });
      if (res.status === 401) {
        onLogout();
        throw new Error("Admin session expired. Please sign in again.");
      }
      const data = (await res.json()) as CloudflareConnectionTestResult;
      setCloudflareTestResult(data);
      await loadAllAdminData();
    } catch (err) {
      setCloudflareTestResult({
        ok: false,
        configured: Boolean(overview?.securityStatus.cloudflareConfigured),
        status: "error",
        selectedChatModel: aiDraft?.cloudflareChatModel,
        message:
          err instanceof Error ? err.message : "Failed to run Cloudflare connection test.",
      });
    } finally {
      setTestingCloudflare(false);
    }
  };

  const handleTestCloudflareFailover = async () => {
    if (!adminAuthenticated) return;
    setTestingCloudflareFailover(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/providers/cloudflare/failover-test", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({
          chatModel: aiDraft?.cloudflareChatModel,
          visionModel: aiDraft?.cloudflareVisionModel,
          cloudflareBackupEnabled: aiDraft?.cloudflareBackupEnabled,
        }),
      });
      if (res.status === 401) {
        onLogout();
        throw new Error("Admin session expired. Please sign in again.");
      }
      const data = (await res.json()) as CloudflareFailoverTestResult;
      setCloudflareFailoverResult(data);
      await loadAllAdminData();
    } catch (err) {
      setCloudflareFailoverResult({
        ok: false,
        configured: Boolean(overview?.securityStatus.cloudflareConfigured),
        simulatedChain: ["gemini", "groq", "openrouter"],
        simulatedErrorStatusCode: 503,
        simulatedErrorCategory: "server_error",
        simulatedErrorSummary:
          "Simulated HTTP 503 temporary errors across Gemini, Groq, and OpenRouter.",
        failoverTriggered: false,
        handledByProvider: null,
        message:
          err instanceof Error ? err.message : "Failed to run Cloudflare failover test.",
      });
    } finally {
      setTestingCloudflareFailover(false);
    }
  };

  const handleSaveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSettingsDraft) return;
    setSavingSection("adminSettings");
    setFeedback(null);
    try {
      await adminFetch("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify(adminSettingsDraft),
      });
      setFeedback({ type: "ok", text: "Admin console settings updated." });
      onPublicConfigChanged();
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSection("password");
    setFeedback(null);
    try {
      await adminFetch("/api/admin/settings/password", {
        method: "POST",
        body: JSON.stringify({
          currentPassword: currentAdminPass,
          newPassword: newAdminPass,
        }),
      });
      setCurrentAdminPass("");
      setNewAdminPass("");
      setFeedback({ type: "ok", text: "Admin password updated." });
      await loadAllAdminData();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Password update failed.",
      });
    } finally {
      setSavingSection(null);
    }
  };

  // ---------------------------------------------------------------------------
  // Unauthenticated Owner / Admin Gate View
  // ---------------------------------------------------------------------------
  if (!adminAuthenticated) {
    return (
      <div className="min-h-[100dvh] w-full bg-[#050508] text-slate-100 flex flex-col justify-between p-4 sm:p-8">
        <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <SynexLogo customLogoUrl={customLogoUrl} size={32} />
            <span className="font-display text-base font-bold tracking-tight text-white">
              SYNEX AI
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToChat}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Chat</span>
          </button>
        </header>

        <main className="mx-auto w-full max-w-md py-10">
          <div className="rounded-2xl border border-white/10 bg-[#0A0D16] p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-400">
                <ShieldCheck className="h-4 w-4" />
                <span>Verified Owner Access</span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-white [text-wrap:balance]">
                {authStatus.needsSetup
                  ? "Claim Owner Admin Access"
                  : "Sign in to Admin Dashboard"}
              </h1>
              <p className="text-xs leading-relaxed text-slate-400">
                {authStatus.needsSetup
                  ? "Set an initial administrator password for the verified owner email. Configuring ADMIN_PASSCODE in server Secrets will override this credential."
                  : "Only the verified SYNEX AI owner can access analytics, subscriber management, limits, pricing, and model settings."}
              </p>
            </div>

            {authStatus.loading ? (
              <div className="flex items-center justify-center py-10 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                <span className="text-xs">Checking server security status...</span>
              </div>
            ) : (
              <form onSubmit={handleClaimOrLogin} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">
                    Owner Email
                  </span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">
                    {authStatus.needsSetup ? "Create Admin Password (min 8 chars)" : "Admin Password"}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={authStatus.needsSetup ? 8 : 1}
                    autoComplete={authStatus.needsSetup ? "new-password" : "current-password"}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
                  />
                </label>

                {authStatus.needsSetup && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">
                      Confirm Password
                    </span>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={authConfirmPassword}
                      onChange={(e) => setAuthConfirmPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
                    />
                  </label>
                )}

                {authError && (
                  <div className="rounded-xl border border-red-500/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
                    {authError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authSubmitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 transition-all min-h-[44px]"
                >
                  {authSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>
                    {authStatus.needsSetup ? "Claim Admin Access" : "Verify & Open Dashboard"}
                  </span>
                </button>
              </form>
            )}
          </div>
        </main>

        <footer className="mx-auto w-full max-w-5xl text-center text-xs text-slate-500">
          Sessions are verified on the server using secure HttpOnly cookies.
        </footer>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // Authenticated Admin Dashboard
  // ---------------------------------------------------------------------------
  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "users", label: "Users", icon: <Users className="h-4 w-4" /> },
    { id: "revenue", label: "Revenue & Prices", icon: <CreditCard className="h-4 w-4" /> },
    { id: "limits", label: "Daily Limits", icon: <Sliders className="h-4 w-4" /> },
    { id: "models", label: "AI Models", icon: <Cpu className="h-4 w-4" /> },
    { id: "settings", label: "Admin Settings", icon: <Settings className="h-4 w-4" /> },
  ];

  const activeNavLabel = navItems.find((n) => n.id === activeSection)?.label ?? "Overview";
  const dailyStats = overview?.dailyStats ?? [];
  const maxDailyMetric = Math.max(
    1,
    ...dailyStats.map((d) => Math.max(d.messages, d.imageAnalyses, d.voiceActions))
  );

  const summary = overview?.summary;
  const effectiveGroqHealth = groqTestResult ?? overview?.groqHealth ?? null;
  const effectiveOpenRouterHealth = openrouterTestResult ?? overview?.openrouterHealth ?? null;
  const effectiveCloudflareHealth = cloudflareTestResult ?? overview?.cloudflareHealth ?? null;
  const totalSubs = (summary?.activeFreeSubscribers ?? 0) + (summary?.activeProSubscribers ?? 0);
  const proSharePct =
    totalSubs > 0 ? Math.round(((summary?.activeProSubscribers ?? 0) / totalSubs) * 100) : 0;

  return (
    <div className="flex min-h-[100dvh] w-full bg-[#050508] text-slate-100">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-white/[0.08] bg-[#08090F]">
        <div className="flex items-center gap-2.5 border-b border-white/[0.06] px-5 py-4">
          <SynexLogo customLogoUrl={customLogoUrl} size={30} />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            SYNEX AI
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? "bg-gradient-to-r from-blue-600/20 to-purple-600/20 text-white border border-blue-500/30"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-white border border-transparent"
                }`}
              >
                <span className={active ? "text-blue-400" : "text-slate-500"}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.06] p-3 space-y-2">
          <div className="px-2 text-xs">
            <div className="font-medium text-white truncate">
              {overview?.securityStatus.ownerEmail || "Owner Admin"}
            </div>
            <div className="text-[11px] text-slate-500">Verified Owner Session</div>
          </div>
          <button
            type="button"
            onClick={onBackToChat}
            className="flex w-full items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Chat</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Lock & Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#06070C] px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-display font-semibold text-white whitespace-nowrap md:hidden">
              SYNEX AI
            </span>
            <span className="text-slate-600 md:hidden">/</span>
            <span className="text-slate-400 hidden md:inline">Admin Console</span>
            <span className="text-slate-600 hidden md:inline">/</span>
            <span className="font-semibold text-white truncate">{activeNavLabel}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onBackToChat}
              className="md:hidden inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out of Admin"
              className="md:hidden inline-flex items-center justify-center rounded-xl border border-red-500/25 bg-red-500/10 p-2 text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile Section Nav */}
        <div className="flex md:hidden items-center gap-1.5 overflow-x-auto border-b border-white/[0.08] bg-[#070910] px-3 py-2">
          {navItems.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                    : "text-slate-400 hover:text-white bg-white/[0.03]"
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Section Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl space-y-6">
            {feedback && (
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                  feedback.type === "ok"
                    ? "border-emerald-500/35 bg-emerald-950/30 text-emerald-200"
                    : "border-red-500/35 bg-red-950/30 text-red-200"
                }`}
              >
                <span>{feedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="text-xs opacity-75 hover:opacity-100"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 1. OVERVIEW & CHARTS                                          */}
            {/* ------------------------------------------------------------- */}
            {activeSection === "overview" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 space-y-2">
                    <div className="text-xs text-slate-400">Total Registered Users</div>
                    <div className="font-mono tabular-nums text-2xl font-bold text-white">
                      {summary?.totalUsers ?? 0}
                    </div>
                    <div className="text-xs text-slate-500">
                      Active {(summary?.activeFreeSubscribers ?? 0) + (summary?.activeProSubscribers ?? 0)} · Suspended {summary?.suspendedUsers ?? 0}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 space-y-2">
                    <div className="text-xs text-slate-400">Active Subscribers</div>
                    <div className="font-mono tabular-nums text-2xl font-bold text-white">
                      {summary?.activeFreeSubscribers ?? 0} FREE / {summary?.activeProSubscribers ?? 0} PRO
                    </div>
                    <div className="text-xs text-purple-300">
                      PRO share: {proSharePct}% of active users
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>Production Revenue</span>
                      <span
                        className={`font-medium ${
                          overview?.securityStatus.paymeConfigured
                            ? "text-emerald-400"
                            : "text-amber-300"
                        }`}
                      >
                        {overview?.securityStatus.paymeConfigured
                          ? "Payme Active"
                          : "Payment setup pending"}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums text-2xl font-bold text-white">
                      {formatMoney(summary?.totalRevenue ?? 0, overview?.pricing.currency || "USD")}
                    </div>
                    <div className="text-xs text-slate-500">
                      Production {summary?.completedPaymentsCount ?? 0} · Refunded {summary?.refundedPaymentsCount ?? 0}
                      {(summary?.testOrdersCount ?? 0) > 0
                        ? ` · Test orders ${summary?.testOrdersCount} (isolated)`
                        : ""}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 space-y-2">
                    <div className="text-xs text-slate-400">Recorded AI Usage</div>
                    <div className="font-mono tabular-nums text-2xl font-bold text-white">
                      {(summary?.totalsUsage.messages ?? 0) +
                        (summary?.totalsUsage.imageAnalyses ?? 0) +
                        (summary?.totalsUsage.voiceActions ?? 0)}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums">
                      Msgs {summary?.totalsUsage.messages ?? 0} · Img {summary?.totalsUsage.imageAnalyses ?? 0} · Voice {summary?.totalsUsage.voiceActions ?? 0}
                    </div>
                  </div>
                </div>

                {/* Real Usage Chart + Subscriber Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
                  <div className="lg:col-span-2 rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 flex flex-col justify-between space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-semibold text-white">
                          Daily AI Usage Statistics
                        </h2>
                        <p className="text-xs text-slate-400">
                          Real server-recorded requests across messages, image analysis, and voice actions
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
                          Messages
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-purple-500" />
                          Images
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-sky-400" />
                          Voice
                        </span>
                      </div>
                    </div>

                    {dailyStats.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center py-12 text-center border border-dashed border-white/[0.08] rounded-xl">
                        <p className="text-sm font-medium text-slate-300">
                          No usage activity recorded yet
                        </p>
                        <p className="mt-1 max-w-sm text-xs text-slate-500">
                          Real daily charts populate automatically as users send messages, analyze images, or use voice features.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="relative h-56 w-full pt-4">
                          <svg
                            viewBox={`0 0 ${Math.max(dailyStats.length * 64, 320)} 180`}
                            className="h-full w-full overflow-visible"
                            preserveAspectRatio="none"
                          >
                            {/* Horizontal grid hairlines */}
                            {[0.25, 0.5, 0.75, 1].map((ratio) => {
                              const y = 155 - ratio * 135;
                              return (
                                <line
                                  key={ratio}
                                  x1={0}
                                  x2={Math.max(dailyStats.length * 64, 320)}
                                  y1={y}
                                  y2={y}
                                  stroke="rgba(255,255,255,0.06)"
                                  strokeWidth="1"
                                />
                              );
                            })}

                            {dailyStats.map((d, idx) => {
                              const groupX = idx * 64 + 14;
                              const hMsg = (d.messages / maxDailyMetric) * 135;
                              const hImg = (d.imageAnalyses / maxDailyMetric) * 135;
                              const hVoice = (d.voiceActions / maxDailyMetric) * 135;
                              return (
                                <g
                                  key={d.date}
                                  onMouseEnter={() => setHoveredDayIdx(idx)}
                                  onMouseLeave={() => setHoveredDayIdx(null)}
                                  className="cursor-pointer"
                                >
                                  <rect
                                    x={groupX - 4}
                                    y={15}
                                    width={44}
                                    height={145}
                                    fill={
                                      hoveredDayIdx === idx
                                        ? "rgba(255,255,255,0.04)"
                                        : "transparent"
                                    }
                                    rx={4}
                                  />
                                  <rect
                                    x={groupX}
                                    y={155 - hMsg}
                                    width={10}
                                    height={Math.max(2, hMsg)}
                                    rx={2}
                                    fill="#3B82F6"
                                  />
                                  <rect
                                    x={groupX + 13}
                                    y={155 - hImg}
                                    width={10}
                                    height={Math.max(2, hImg)}
                                    rx={2}
                                    fill="#8B5CF6"
                                  />
                                  <rect
                                    x={groupX + 26}
                                    y={155 - hVoice}
                                    width={10}
                                    height={Math.max(2, hVoice)}
                                    rx={2}
                                    fill="#38BDF8"
                                  />
                                  <text
                                    x={groupX + 18}
                                    y={173}
                                    textAnchor="middle"
                                    fill="#64748B"
                                    fontSize="10"
                                    fontFamily="JetBrains Mono, monospace"
                                  >
                                    {d.date.slice(5)}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        </div>

                        {/* Interactive exact readout footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3 text-xs text-slate-400 font-mono tabular-nums">
                          {(() => {
                            const activeDay =
                              hoveredDayIdx !== null
                                ? dailyStats[hoveredDayIdx]
                                : dailyStats[dailyStats.length - 1];
                            return activeDay ? (
                              <>
                                <span className="text-slate-200">{activeDay.date}</span>
                                <span>
                                  Messages {activeDay.messages} · Images {activeDay.imageAnalyses} · Voice {activeDay.voiceActions} · Active users {activeDay.activeUsers}
                                </span>
                              </>
                            ) : null;
                          })()}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Subscriber Distribution & System Summary */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 flex flex-col justify-between space-y-5">
                    <div className="space-y-4">
                      <h2 className="font-display text-base font-semibold text-white">
                        Subscriber Distribution
                      </h2>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">Active PRO</span>
                          <span className="font-mono tabular-nums text-purple-300">
                            {summary?.activeProSubscribers ?? 0} ({proSharePct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06] flex">
                          <div
                            className="h-full bg-purple-500 transition-all"
                            style={{ width: `${proSharePct}%` }}
                          />
                          <div
                            className="h-full bg-blue-500 transition-all"
                            style={{ width: `${totalSubs > 0 ? 100 - proSharePct : 0}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">Active FREE</span>
                          <span className="font-mono tabular-nums text-blue-300">
                            {summary?.activeFreeSubscribers ?? 0} (
                            {totalSubs > 0 ? 100 - proSharePct : 0}%)
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-white/[0.06] pt-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Primary Chat Model</span>
                        <span className="font-mono text-slate-200">
                          {overview?.aiConfig.chatModel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Backup AI (Groq)</span>
                        <span
                          className={
                            !overview?.aiConfig.groqBackupEnabled
                              ? "text-slate-400 font-medium"
                              : !overview?.securityStatus.groqKeyConfigured
                                ? "text-amber-400 font-medium"
                                : effectiveGroqHealth?.ok
                                  ? "text-emerald-400 font-medium"
                                  : effectiveGroqHealth && !effectiveGroqHealth.ok
                                    ? "text-red-400 font-medium"
                                    : "text-amber-400 font-medium"
                          }
                        >
                          {!overview?.aiConfig.groqBackupEnabled
                            ? "Disabled"
                            : !overview?.securityStatus.groqKeyConfigured
                              ? "Missing GROQ_API_KEY"
                              : effectiveGroqHealth?.ok
                                ? `Connected (HTTP ${effectiveGroqHealth.httpStatusCode ?? 200})`
                                : effectiveGroqHealth && !effectiveGroqHealth.ok
                                  ? `Failed (HTTP ${effectiveGroqHealth.httpStatusCode ?? "ERR"})`
                                  : "Untested (Click Test)"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">2nd Backup (OpenRouter)</span>
                        <span
                          className={
                            !overview?.aiConfig.openrouterBackupEnabled
                              ? "text-slate-400 font-medium"
                              : !overview?.securityStatus.openrouterKeyConfigured
                                ? "text-amber-400 font-medium"
                                : effectiveOpenRouterHealth?.ok
                                  ? "text-emerald-400 font-medium"
                                  : effectiveOpenRouterHealth && !effectiveOpenRouterHealth.ok
                                    ? "text-red-400 font-medium"
                                    : "text-amber-400 font-medium"
                          }
                        >
                          {!overview?.aiConfig.openrouterBackupEnabled
                            ? "Disabled"
                            : !overview?.securityStatus.openrouterKeyConfigured
                              ? "Missing OPENROUTER_API_KEY"
                              : effectiveOpenRouterHealth?.ok
                                ? `Connected (HTTP ${effectiveOpenRouterHealth.httpStatusCode ?? 200})`
                                : effectiveOpenRouterHealth && !effectiveOpenRouterHealth.ok
                                  ? `Failed (HTTP ${effectiveOpenRouterHealth.httpStatusCode ?? "ERR"})`
                                  : "Untested (Click Test)"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">3rd Backup (Cloudflare)</span>
                        <span
                          className={
                            !overview?.aiConfig.cloudflareBackupEnabled
                              ? "text-slate-400 font-medium"
                              : !overview?.securityStatus.cloudflareConfigured
                                ? "text-amber-400 font-medium"
                                : effectiveCloudflareHealth?.ok
                                  ? "text-emerald-400 font-medium"
                                  : effectiveCloudflareHealth && !effectiveCloudflareHealth.ok
                                    ? "text-red-400 font-medium"
                                    : "text-amber-400 font-medium"
                          }
                        >
                          {!overview?.aiConfig.cloudflareBackupEnabled
                            ? "Disabled"
                            : !overview?.securityStatus.cloudflareConfigured
                              ? "Missing Cloudflare Secrets"
                              : effectiveCloudflareHealth?.ok
                                ? `Connected (HTTP ${effectiveCloudflareHealth.httpStatusCode ?? 200})`
                                : effectiveCloudflareHealth && !effectiveCloudflareHealth.ok
                                  ? `Failed (HTTP ${effectiveCloudflareHealth.httpStatusCode ?? "ERR"})`
                                  : "Untested (Click Test)"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">PRO Plan Price</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {formatMoney(
                            overview?.pricing.proMonthly ?? 5,
                            overview?.pricing.currency || "USD"
                          )}{" "}
                          / {overview?.pricing.proDurationDays ?? 30} days
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Payment Gateway (Payme)</span>
                        <span
                          className={
                            overview?.securityStatus.paymeConfigured
                              ? "text-emerald-400 font-medium"
                              : "text-amber-300 font-medium"
                          }
                        >
                          {overview?.securityStatus.paymeConfigured
                            ? "Configured (Production Mode)"
                            : "Payment setup pending"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Checkout Mode</span>
                        <span className="text-slate-200">
                          {overview?.securityStatus.paymeConfigured
                            ? "Production Mode"
                            : "Test Mode (Separated)"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">Maintenance Mode</span>
                        <span
                          className={
                            overview?.adminSettings.maintenanceMode
                              ? "text-amber-400 font-medium"
                              : "text-emerald-400 font-medium"
                          }
                        >
                          {overview?.adminSettings.maintenanceMode ? "Active" : "Normal"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* AI Providers & Backup Verification Quick Bar */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Zap className="h-4 w-4 text-purple-400 shrink-0" />
                      <h2 className="font-display text-sm font-semibold text-white">
                        AI Providers & Backup Verification
                      </h2>
                    </div>
                    <p className="text-xs text-slate-400">
                      Primary: <span className="font-mono text-slate-200">{overview?.aiConfig.chatModel || "Gemini"}</span>
                      {" · "}1st Backup: <span className="font-mono text-slate-200">{overview?.aiConfig.groqChatModel || "openai/gpt-oss-120b"}</span>
                      {" · "}2nd Backup: <span className="font-mono text-slate-200">{overview?.aiConfig.openrouterChatModel || "google/gemma-4-31b-it:free"}</span>
                      {" · "}3rd Backup: <span className="font-mono text-slate-200">{overview?.aiConfig.cloudflareChatModel || "@cf/meta/llama-3.3-70b-instruct-fp8-fast"}</span>
                      {effectiveGroqHealth && (
                        <>
                          {" · "}
                          <span
                            className={
                              effectiveGroqHealth.ok
                                ? "text-emerald-400 font-medium"
                                : effectiveGroqHealth.status === "not_configured"
                                  ? "text-amber-400 font-medium"
                                  : "text-red-400 font-medium"
                            }
                          >
                            {effectiveGroqHealth.ok
                              ? `Connected (HTTP ${effectiveGroqHealth.httpStatusCode ?? 200}${effectiveGroqHealth.latencyMs !== undefined ? `, ${effectiveGroqHealth.latencyMs} ms` : ""})`
                              : `${effectiveGroqHealth.message}${effectiveGroqHealth.httpStatusCode ? ` (HTTP ${effectiveGroqHealth.httpStatusCode})` : ""}`}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTestGroqConnection()}
                      disabled={testingGroq || testingGroqFailover}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 whitespace-nowrap"
                    >
                      {testingGroq ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                      <span>Test Groq Connection</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTestGroqFailover()}
                      disabled={testingGroqFailover || testingGroq}
                      className="inline-flex items-center gap-2 rounded-xl border border-purple-500/40 bg-purple-600/15 px-4 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-600/25 disabled:opacity-50 whitespace-nowrap"
                    >
                      {testingGroqFailover ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3.5 w-3.5 text-purple-300" />
                      )}
                      <span>Test Groq Failover</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSection("models")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 whitespace-nowrap"
                    >
                      <Cpu className="h-3.5 w-3.5 text-blue-400" />
                      <span>Open AI Models</span>
                    </button>
                  </div>

                  {groqFailoverResult && (
                    <div
                      className={`w-full rounded-xl border p-3.5 text-xs space-y-2 ${
                        groqFailoverResult.ok
                          ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
                          : "border-red-500/35 bg-red-950/25 text-red-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 font-semibold">
                          {groqFailoverResult.ok ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                          )}
                          <span>{groqFailoverResult.message}</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-300">
                          Handled by:{" "}
                          <strong className="text-white uppercase">
                            {groqFailoverResult.handledByProvider ?? "None"}
                          </strong>
                          {groqFailoverResult.modelUsed ? ` (${groqFailoverResult.modelUsed})` : ""}
                        </span>
                      </div>
                      {groqFailoverResult.responsePreview && (
                        <div className="font-mono text-[11px] text-slate-300">
                          Groq Reply:{" "}
                          <span className="text-white">
                            &ldquo;{groqFailoverResult.responsePreview}&rdquo;
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 2. USERS & SUBSCRIPTIONS                                      */}
            {/* ------------------------------------------------------------- */}
            {activeSection === "users" && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      Registered Users & Subscriptions
                    </h2>
                    <p className="text-xs text-slate-400">
                      Manage active FREE and PRO subscribers, suspend accounts, or register users.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddUser((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Register User</span>
                  </button>
                </div>

                {showAddUser && (
                  <form
                    onSubmit={handleCreateUser}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-blue-500/30 bg-[#0A0D16] p-4 items-end"
                  >
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-300">Full Name</span>
                      <input
                        type="text"
                        required
                        value={newUserName}
                        onChange={(e) => setNewUserName(e.target.value)}
                        placeholder="Azizbek Karimov"
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-300">Email Address</span>
                      <input
                        type="email"
                        required
                        value={newUserEmail}
                        onChange={(e) => setNewUserEmail(e.target.value)}
                        placeholder="user@example.com"
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-slate-300">Initial Plan</span>
                      <select
                        value={newUserTier}
                        onChange={(e) => setNewUserTier(e.target.value as AccountTier)}
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      >
                        <option value="free">FREE</option>
                        <option value="pro">PRO</option>
                      </select>
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={savingSection === "createUser"}
                        className="flex-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        Save User
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddUser(false)}
                        className="rounded-xl border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/5"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {/* Search & Filters */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search by name or email..."
                      className="w-full rounded-xl border border-white/10 bg-[#0A0D16] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0A0D16] p-1">
                      {(["all", "free", "pro"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setUserTierFilter(t)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            userTierFilter === t
                              ? "bg-white/10 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {t === "all" ? "All Plans" : t.toUpperCase()}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#0A0D16] p-1">
                      {(["all", "active", "suspended"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setUserStatusFilter(st)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            userStatusFilter === st
                              ? "bg-white/10 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {st === "all"
                            ? "All Statuses"
                            : st === "active"
                            ? "Active"
                            : "Suspended"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Desktop Table + Mobile Cards */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] overflow-hidden">
                  {filteredUsers.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500">
                      No matching users found.
                    </div>
                  ) : (
                    <>
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-white/[0.08] text-slate-400 bg-[#080A11]">
                            <tr>
                              <th className="px-4 py-3 font-medium">User</th>
                              <th className="px-4 py-3 font-medium">Role</th>
                              <th className="px-4 py-3 font-medium">Plan & Verification</th>
                              <th className="px-4 py-3 font-medium">Status</th>
                              <th className="px-4 py-3 font-medium text-right">Today / Total (M · I · V)</th>
                              <th className="px-4 py-3 font-medium text-right">Last Active</th>
                              <th className="px-4 py-3 font-medium text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.06]">
                            {filteredUsers.map((u) => {
                              const subStatus =
                                u.subscriptionStatus ?? (u.tier === "pro" ? "active" : "none");
                              return (
                                <tr key={u.id} className="hover:bg-white/[0.02]">
                                  <td className="px-4 py-3">
                                    <div className="font-medium text-white">{u.name}</div>
                                    <div className="text-[11px] text-slate-400">{u.email}</div>
                                  </td>
                                  <td className="px-4 py-3 text-slate-300">
                                    {u.role === "admin" || u.isOwner ? "Owner Admin" : "User"}
                                  </td>
                                  <td className="px-4 py-3">
                                    <div className="flex items-center gap-2">
                                      <select
                                        value={u.tier}
                                        onChange={(e) =>
                                          void handleUpdateUser(u.id, {
                                            tier: e.target.value as AccountTier,
                                          })
                                        }
                                        aria-label={`Subscription plan for ${u.email}`}
                                        className="rounded-lg border border-white/10 bg-[#0D101B] px-2.5 py-1 text-xs font-medium text-slate-200 focus:border-blue-500 focus:outline-none cursor-pointer"
                                      >
                                        <option value="free">FREE</option>
                                        <option value="pro">PRO</option>
                                      </select>
                                      <div className="flex flex-col">
                                        <span
                                          className={`text-[11px] font-medium whitespace-nowrap ${
                                            subStatus === "active"
                                              ? "text-purple-300"
                                              : subStatus === "revoked"
                                                ? "text-amber-300"
                                                : "text-slate-400"
                                          }`}
                                        >
                                          {subStatus === "active"
                                            ? "Verified PRO"
                                            : subStatus === "revoked"
                                              ? "Revoked"
                                              : "Standard"}
                                        </span>
                                        {u.tier === "pro" && u.subscriptionExpiresAt && !u.isOwner && (
                                          <span className="text-[10px] text-slate-500 font-mono tabular-nums whitespace-nowrap">
                                            Exp: {new Date(u.subscriptionExpiresAt).toLocaleDateString()}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3">
                                    <span
                                      className={`font-medium ${
                                        u.status === "active" ? "text-emerald-400" : "text-red-400"
                                      }`}
                                    >
                                      {u.status === "active" ? "Active" : "Suspended"}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-300">
                                    <div>
                                      Today: {u.todayUsage?.messages ?? 0} /{" "}
                                      {u.todayUsage?.imageAnalyses ?? 0} /{" "}
                                      {u.todayUsage?.voiceActions ?? 0}
                                    </div>
                                    <div className="text-[11px] text-slate-500">
                                      Total: {u.totalMessages} / {u.totalImageAnalyses} /{" "}
                                      {u.totalVoiceActions}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-400">
                                    {formatDateTime(u.lastActiveAt)}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    {u.role === "admin" || u.isOwner ? (
                                      <span className="text-[11px] text-slate-500">Protected</span>
                                    ) : (
                                      <div className="inline-flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void handleUpdateUser(u.id, {
                                              status:
                                                u.status === "active" ? "suspended" : "active",
                                            })
                                          }
                                          className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10"
                                        >
                                          {u.status === "active" ? "Suspend" : "Activate"}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void handleDeleteUser(u.id)}
                                          aria-label={`Delete ${u.email}`}
                                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile stacked cards */}
                      <div className="divide-y divide-white/[0.06] md:hidden">
                        {filteredUsers.map((u) => {
                          const subStatus =
                            u.subscriptionStatus ?? (u.tier === "pro" ? "active" : "none");
                          return (
                            <div key={u.id} className="p-4 space-y-3 text-xs">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="font-semibold text-white truncate">{u.name}</div>
                                  <div className="text-slate-400 truncate">{u.email}</div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="flex flex-col items-end">
                                    <span
                                      className={`text-[11px] font-medium ${
                                        subStatus === "active"
                                          ? "text-purple-300"
                                          : subStatus === "revoked"
                                            ? "text-amber-300"
                                            : "text-slate-400"
                                      }`}
                                    >
                                      {subStatus === "active"
                                        ? "Verified PRO"
                                        : subStatus === "revoked"
                                          ? "Revoked"
                                          : "FREE"}
                                    </span>
                                    {u.tier === "pro" && u.subscriptionExpiresAt && !u.isOwner && (
                                      <span className="text-[10px] text-slate-500 font-mono tabular-nums">
                                        Exp: {new Date(u.subscriptionExpiresAt).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`font-medium ${
                                      u.status === "active" ? "text-emerald-400" : "text-red-400"
                                    }`}
                                  >
                                    {u.status === "active" ? "Active" : "Suspended"}
                                  </span>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-1 text-slate-400 font-mono tabular-nums">
                                <span>
                                  Today: {u.todayUsage?.messages ?? 0}/{u.todayUsage?.imageAnalyses ?? 0}/{u.todayUsage?.voiceActions ?? 0}
                                  {" · "}Total: {u.totalMessages}/{u.totalImageAnalyses}/{u.totalVoiceActions}
                                </span>
                                <span>{formatDateTime(u.lastActiveAt)}</span>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-1">
                                <select
                                  value={u.tier}
                                  onChange={(e) =>
                                    void handleUpdateUser(u.id, {
                                      tier: e.target.value as AccountTier,
                                    })
                                  }
                                  className="rounded-lg border border-white/10 bg-[#0D101B] px-3 py-1.5 text-xs font-medium text-white"
                                >
                                  <option value="free">FREE</option>
                                  <option value="pro">PRO</option>
                                </select>

                                {u.role !== "admin" && !u.isOwner && (
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleUpdateUser(u.id, {
                                          status: u.status === "active" ? "suspended" : "active",
                                        })
                                      }
                                      className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200"
                                    >
                                      {u.status === "active" ? "Suspend" : "Activate"}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteUser(u.id)}
                                      className="rounded-lg border border-red-500/25 px-2.5 py-1.5 text-red-300"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 3. REVENUE, PRICING & PAYMENT HISTORY                         */}
            {/* ------------------------------------------------------------- */}
            {activeSection === "revenue" && pricingDraft && (
              <div className="space-y-6">
                {/* Payme Integration Readiness & Mode Separation Banner */}
                <div
                  className={`rounded-2xl border p-5 space-y-3 ${
                    overview?.securityStatus.paymeConfigured
                      ? "border-emerald-500/35 bg-emerald-950/15"
                      : "border-amber-500/35 bg-amber-950/15"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      {overview?.securityStatus.paymeConfigured ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                      ) : (
                        <Clock className="h-5 w-5 text-amber-300 shrink-0" />
                      )}
                      <div>
                        <div className="font-display text-sm font-semibold text-white">
                          {overview?.securityStatus.paymeConfigured
                            ? "Payme Business: Production Mode Ready"
                            : "Payment setup pending"}
                        </div>
                        <div className="text-xs text-slate-300">
                          {paymentGateway?.statusMessage ||
                            (overview?.securityStatus.paymeConfigured
                              ? "Official Payme Business merchant credentials are configured for live verified payments."
                              : "Payme Business JSON-RPC webhook and HUMO/VISA checkout flow are prepared. Real merchant credentials are not required yet; Test Mode remains strictly separated from Production Mode.")}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          overview?.securityStatus.paymeMerchantIdConfigured
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : "border-white/10 bg-white/[0.04] text-slate-300"
                        }`}
                      >
                        PAYME_MERCHANT_ID:{" "}
                        {overview?.securityStatus.paymeMerchantIdConfigured ? "Configured" : "Pending"}
                      </span>
                      <span
                        className={`rounded-lg border px-2.5 py-1 ${
                          overview?.securityStatus.paymeSecretKeyConfigured
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                            : "border-white/10 bg-white/[0.04] text-slate-300"
                        }`}
                      >
                        PAYME_SECRET_KEY:{" "}
                        {overview?.securityStatus.paymeSecretKeyConfigured ? "Configured" : "Pending"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Pricing Editor */}
                <form
                  onSubmit={handleSavePricing}
                  className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-semibold text-white">
                        Subscription Pricing Configuration
                      </h2>
                      <p className="text-xs text-slate-400">
                        Edit FREE and PRO plan prices and duration displayed to users. Paid checkout remains off unless enabled.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingSection === "pricing"}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 whitespace-nowrap shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save Prices</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">Currency</span>
                      <select
                        value={pricingDraft.currency}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            currency: e.target.value as PricingConfig["currency"],
                          })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-sm text-white focus:border-blue-500 focus:outline-none"
                      >
                        <option value="USD">USD ($)</option>
                        <option value="UZS">UZS (so'm)</option>
                        <option value="EUR">EUR (€)</option>
                      </select>
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">FREE Price</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={pricingDraft.freeMonthly}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            freeMonthly: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 font-mono tabular-nums text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">PRO Price</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={pricingDraft.proMonthly}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            proMonthly: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 font-mono tabular-nums text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">
                        Subscription Duration (Days)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        step="1"
                        value={pricingDraft.proDurationDays ?? 30}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            proDurationDays: Math.max(1, Math.round(Number(e.target.value) || 30)),
                          })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 font-mono tabular-nums text-sm text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">
                        Plan Footer Notice
                      </span>
                      <input
                        type="text"
                        value={pricingDraft.billingNote}
                        onChange={(e) =>
                          setPricingDraft({ ...pricingDraft, billingNote: e.target.value })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                      <div>
                        <div className="text-xs font-medium text-white">
                          Enforce Paid PRO Subscriptions
                        </div>
                        <div className="text-[11px] text-slate-400">
                          PRO access requires verified payment confirmation or verified owner approval.
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={pricingDraft.billingEnabled}
                        onClick={() =>
                          setPricingDraft({
                            ...pricingDraft,
                            billingEnabled: !pricingDraft.billingEnabled,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          pricingDraft.billingEnabled ? "bg-purple-600" : "bg-white/15"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            pricingDraft.billingEnabled ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </form>

                {/* Payment History (Production vs Test Mode strictly separated) */}
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-semibold text-white">
                        Revenue & Payment History
                      </h2>
                      <p className="text-xs text-slate-400 font-mono tabular-nums">
                        Production Revenue:{" "}
                        {formatMoney(
                          summary?.totalRevenue ?? 0,
                          overview?.pricing.currency || "USD"
                        )}{" "}
                        · Production Completed: {summary?.completedPaymentsCount ?? 0} · Test Mode Payments:{" "}
                        {testPayments.length}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-xl border border-white/10 bg-[#080A11] p-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setPaymentHistoryTab("production")}
                          className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                            paymentHistoryTab === "production"
                              ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          Production Mode ({payments.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentHistoryTab("test")}
                          className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                            paymentHistoryTab === "test"
                              ? "bg-amber-500/20 text-amber-200 border border-amber-500/35"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          Test Mode ({testOrders.length || testPayments.length})
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddPayment((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 whitespace-nowrap shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Record Invoice Payment</span>
                      </button>
                    </div>
                  </div>

                  {showAddPayment && (
                    <form
                      onSubmit={handleRecordPayment}
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-2xl border border-purple-500/30 bg-[#0A0D16] p-4 items-end"
                    >
                      <label className="block space-y-1 lg:col-span-2">
                        <span className="text-xs text-slate-300">Subscriber Email</span>
                        <input
                          type="email"
                          required
                          value={payEmail}
                          onChange={(e) => setPayEmail(e.target.value)}
                          placeholder="subscriber@example.com"
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-300">Plan</span>
                        <select
                          value={payPlan}
                          onChange={(e) => {
                            const nextPlan = e.target.value as PaymentRecord["plan"];
                            setPayPlan(nextPlan);
                            if (nextPlan === "pro_monthly") {
                              setPayAmount(String(pricingDraft.proMonthly));
                            } else if (nextPlan === "pro_annual") {
                              setPayAmount(String(pricingDraft.proAnnual));
                            }
                          }}
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white"
                        >
                          <option value="pro_monthly">
                            PRO ({pricingDraft.proDurationDays ?? 30} Days)
                          </option>
                          <option value="pro_annual">PRO Annual</option>
                          <option value="custom">Custom</option>
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-300">
                          Amount ({pricingDraft.currency})
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          required
                          value={payAmount}
                          onChange={(e) => setPayAmount(e.target.value)}
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 font-mono tabular-nums text-xs text-white"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs text-slate-300">Method</span>
                        <select
                          value={payMethod}
                          onChange={(e) =>
                            setPayMethod(e.target.value as PaymentRecord["method"])
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white"
                        >
                          <option value="manual_invoice">Manual Invoice</option>
                          <option value="admin_grant">Admin Grant</option>
                        </select>
                      </label>

                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingSection === "payment"}
                          className="flex-1 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-2 text-xs font-semibold text-white"
                        >
                          Save
                        </button>
                      </div>

                      <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-between gap-3 pt-1">
                        <input
                          type="text"
                          value={payNote}
                          onChange={(e) => setPayNote(e.target.value)}
                          placeholder="Optional invoice reference or note..."
                          className="flex-1 min-w-[200px] rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white"
                        />
                        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={payUpgradeUser}
                            onChange={(e) => setPayUpgradeUser(e.target.checked)}
                            className="rounded border-white/20 bg-[#0D101B]"
                          />
                          <span>Set user plan to PRO automatically</span>
                        </label>
                      </div>
                    </form>
                  )}

                  {paymentHistoryTab === "production" ? (
                    <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] overflow-hidden">
                      {payments.length === 0 ? (
                        <div className="py-12 px-4 text-center space-y-1.5">
                          <p className="text-sm font-medium text-slate-300">
                            {overview?.securityStatus.paymeConfigured
                              ? "No production payment records yet"
                              : "Payment setup pending — no production payments yet"}
                          </p>
                          <p className="text-xs text-slate-500">
                            Production Mode displays only real verified Payme transactions and owner-recorded invoices. Test Mode checkouts remain strictly isolated in the Test Mode tab.
                          </p>
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-white/[0.08] bg-[#080A11] text-slate-400">
                              <tr>
                                <th className="px-4 py-3 font-medium">Subscriber</th>
                                <th className="px-4 py-3 font-medium">Plan & Method</th>
                                <th className="px-4 py-3 font-medium text-right">Amount</th>
                                <th className="px-4 py-3 font-medium">Status</th>
                                <th className="px-4 py-3 font-medium text-right">Date</th>
                                <th className="px-4 py-3 font-medium text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.06]">
                              {payments.map((p) => (
                                <tr key={p.id} className="hover:bg-white/[0.02]">
                                  <td className="px-4 py-3">
                                    <div className="font-medium text-white">{p.userEmail}</div>
                                    {p.note && (
                                      <div className="text-[11px] text-slate-500">{p.note}</div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-slate-300">
                                    {p.plan} · {p.method}
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-white">
                                    {formatMoney(p.amount, p.currency)}
                                  </td>
                                  <td className="px-4 py-3">
                                    <span
                                      className={
                                        p.status === "completed"
                                          ? "text-emerald-400 font-medium"
                                          : "text-amber-400 font-medium"
                                      }
                                    >
                                      {p.status === "completed" ? "Completed" : "Refunded"}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-400">
                                    {formatDateTime(p.createdAt)}
                                  </td>
                                  <td className="px-4 py-3 text-right">
                                    <button
                                      type="button"
                                      onClick={() => void handleTogglePaymentStatus(p)}
                                      className="rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                                    >
                                      {p.status === "completed" ? "Mark Refunded" : "Restore"}
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 text-xs text-amber-100">
                        Test Mode activity is strictly separated from Production Mode and never counts toward live Subscription Revenue.
                      </div>

                      <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] overflow-hidden">
                        {testPayments.length === 0 && testOrders.length === 0 ? (
                          <div className="py-12 px-4 text-center space-y-1">
                            <p className="text-sm font-medium text-slate-300">
                              No Test Mode checkout sessions recorded yet
                            </p>
                            <p className="text-xs text-slate-500">
                              Test Mode checkout attempts and verified simulations appear here separately from production records.
                            </p>
                          </div>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead className="border-b border-white/[0.08] bg-[#080A11] text-slate-400">
                                <tr>
                                  <th className="px-4 py-3 font-medium">Order / Subscriber</th>
                                  <th className="px-4 py-3 font-medium">Method & Mode</th>
                                  <th className="px-4 py-3 font-medium text-right">Amount</th>
                                  <th className="px-4 py-3 font-medium">State</th>
                                  <th className="px-4 py-3 font-medium text-right">Timestamp</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-white/[0.06]">
                                {testOrders.map((ord) => (
                                  <tr key={ord.id} className="hover:bg-white/[0.02]">
                                    <td className="px-4 py-3">
                                      <div className="font-medium text-white">
                                        {ord.userEmail || "Subscriber"}
                                      </div>
                                      <div className="font-mono text-[11px] text-slate-500">
                                        {ord.id}
                                        {ord.failureReason ? ` · ${ord.failureReason}` : ""}
                                      </div>
                                    </td>
                                    <td className="px-4 py-3 text-slate-300">
                                      <span className="font-mono uppercase">{ord.method}</span> ·{" "}
                                      <span className="text-amber-300 font-mono">TEST MODE</span>
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono tabular-nums text-white">
                                      ${ord.amountUsd.toFixed(2)} ({ord.amountUzs.toLocaleString()} UZS)
                                    </td>
                                    <td className="px-4 py-3">
                                      <span
                                        className={
                                          ord.status === "succeeded"
                                            ? "text-emerald-400 font-medium"
                                            : ord.status === "pending" || ord.status === "processing"
                                              ? "text-amber-300 font-medium"
                                              : "text-red-400 font-medium"
                                        }
                                      >
                                        {ord.status.toUpperCase()}
                                      </span>
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-400">
                                      {formatDateTime(ord.updatedAt || ord.createdAt)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 4. FREE & PRO DAILY LIMITS                                    */}
            {/* ------------------------------------------------------------- */}
            {activeSection === "limits" && limitsDraft && (
              <form onSubmit={handleSaveLimits} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">
                      FREE & PRO Daily Limits
                    </h2>
                    <p className="text-xs text-slate-400">
                      Changes take effect immediately across all SYNEX AI chat, image, and voice quotas.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={savingSection === "limits"}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 whitespace-nowrap shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Save Limits</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  {(["free", "pro"] as const).map((tierKey) => {
                    const cfg = limitsDraft[tierKey];
                    const updateField = (
                      field: keyof TierLimits,
                      value: number | null
                    ) => {
                      setLimitsDraft({
                        ...limitsDraft,
                        [tierKey]: { ...cfg, [field]: value },
                      });
                    };

                    const nullableFields: Array<{
                      key: "dailyMessages" | "dailyImageAnalyses" | "dailyVoiceActions" | "maxSavedChats";
                      label: string;
                      defaultVal: number;
                    }> = [
                      {
                        key: "dailyMessages",
                        label: "Daily AI Messages",
                        defaultVal: tierKey === "free" ? 20 : 200,
                      },
                      {
                        key: "dailyImageAnalyses",
                        label: "Daily Image Analyses",
                        defaultVal: tierKey === "free" ? 5 : 50,
                      },
                      {
                        key: "dailyVoiceActions",
                        label: "Daily Voice Actions",
                        defaultVal: tierKey === "free" ? 10 : 100,
                      },
                      {
                        key: "maxSavedChats",
                        label: "Max Saved Chats",
                        defaultVal: tierKey === "free" ? 25 : 200,
                      },
                    ];

                    return (
                      <div
                        key={tierKey}
                        className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                          <h3 className="font-display text-base font-bold text-white">
                            {tierKey === "free" ? "SYNEX FREE Plan" : "SYNEX PRO Plan"}
                          </h3>
                          <span
                            className={`text-xs font-semibold ${
                              tierKey === "pro" ? "text-purple-300" : "text-blue-300"
                            }`}
                          >
                            {tierKey.toUpperCase()}
                          </span>
                        </div>

                        <div className="space-y-3.5">
                          {nullableFields.map((f) => {
                            const val = cfg[f.key];
                            const isUnlimited = val === null;
                            return (
                              <div
                                key={f.key}
                                className="flex flex-wrap items-center justify-between gap-3"
                              >
                                <span className="text-xs font-medium text-slate-300">
                                  {f.label}
                                </span>
                                <div className="flex items-center gap-3">
                                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={isUnlimited}
                                      onChange={(e) =>
                                        updateField(
                                          f.key,
                                          e.target.checked ? null : f.defaultVal
                                        )
                                      }
                                      className="rounded border-white/20 bg-[#0D101B]"
                                    />
                                    <span>Unlimited</span>
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    disabled={isUnlimited}
                                    value={val ?? ""}
                                    placeholder="∞"
                                    onChange={(e) =>
                                      updateField(f.key, Math.max(0, Number(e.target.value)))
                                    }
                                    className="w-24 rounded-xl border border-white/10 bg-[#0D101B] px-3 py-1.5 text-right font-mono tabular-nums text-xs text-white disabled:opacity-40 focus:border-blue-500 focus:outline-none"
                                  />
                                </div>
                              </div>
                            );
                          })}

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <span className="text-xs font-medium text-slate-300">
                              Max Images Per Message
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={8}
                              value={cfg.maxImagesPerMessage}
                              onChange={(e) =>
                                updateField(
                                  "maxImagesPerMessage",
                                  Math.max(1, Math.min(8, Number(e.target.value)))
                                )
                              }
                              className="w-24 rounded-xl border border-white/10 bg-[#0D101B] px-3 py-1.5 text-right font-mono tabular-nums text-xs text-white focus:border-blue-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </form>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 5. AI MODEL SETTINGS & GROQ BACKUP PROVIDER                   */}
            {/* ------------------------------------------------------------- */}
            {activeSection === "models" && aiDraft && (
              <div className="space-y-6">
                <form onSubmit={handleSaveModels} className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-white">
                        AI Model Settings
                      </h2>
                      <p className="text-xs text-slate-400">
                        Failover chain: Google Gemini (Primary) → Groq AI (1st Backup) → Cloudflare Workers AI (Next Backup).
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingSection === "models"}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 whitespace-nowrap shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Apply Model Config</span>
                    </button>
                  </div>

                  {/* Primary Gemini Panel */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
                      <div>
                        <h3 className="font-display text-sm font-semibold text-white">
                          Primary Provider · Google Gemini
                        </h3>
                        <p className="text-xs text-slate-400">
                          Handles all standard requests first before any backup failover.
                        </p>
                      </div>
                      <span
                        className={`font-mono text-xs ${
                          overview?.securityStatus.geminiKeyConfigured
                            ? "text-emerald-400"
                            : "text-amber-400"
                        }`}
                      >
                        {overview?.securityStatus.geminiKeyConfigured
                          ? "GEMINI_API_KEY configured (hidden)"
                          : "Missing GEMINI_API_KEY in Secrets"}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Primary Chat Model
                        </span>
                        <select
                          value={aiDraft.chatModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, chatModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                        >
                          {MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Fallback Gemini Model
                        </span>
                        <select
                          value={aiDraft.fallbackChatModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, fallbackChatModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                        >
                          {MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Title Summary Model
                        </span>
                        <select
                          value={aiDraft.titleModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, titleModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                        >
                          {MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Speech Transcription Model
                        </span>
                        <select
                          value={aiDraft.transcriptionModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, transcriptionModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-blue-500 focus:outline-none"
                        >
                          {MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-300">Temperature</span>
                          <span className="font-mono tabular-nums text-blue-300">
                            {aiDraft.temperature.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={aiDraft.temperature}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, temperature: Number(e.target.value) })
                          }
                          className="w-full accent-blue-500"
                        />
                      </div>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Max Output Tokens
                        </span>
                        <input
                          type="number"
                          min={256}
                          max={8192}
                          step={128}
                          value={aiDraft.maxOutputTokens}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, maxOutputTokens: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 font-mono tabular-nums text-xs text-white focus:border-blue-500 focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Neural Text-to-Speech (/api/tts)
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Browser speech remains available as free fallback
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={aiDraft.ttsEnabled}
                          onClick={() =>
                            setAiDraft({ ...aiDraft, ttsEnabled: !aiDraft.ttsEnabled })
                          }
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            aiDraft.ttsEnabled ? "bg-blue-600" : "bg-white/15"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              aiDraft.ttsEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Live Two-Way Voice Chat
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Controls real-time WebSocket voice conversation
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={aiDraft.voiceChatEnabled}
                          onClick={() =>
                            setAiDraft({
                              ...aiDraft,
                              voiceChatEnabled: !aiDraft.voiceChatEnabled,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            aiDraft.voiceChatEnabled ? "bg-purple-600" : "bg-white/15"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              aiDraft.voiceChatEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">
                        Global System Prompt Addendum
                      </span>
                      <textarea
                        rows={3}
                        value={aiDraft.globalSystemPromptAppend}
                        onChange={(e) =>
                          setAiDraft({
                            ...aiDraft,
                            globalSystemPromptAppend: e.target.value,
                          })
                        }
                        placeholder="Optional global instructions appended for all SYNEX AI replies..."
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] p-3 text-xs text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none resize-none"
                      />
                    </label>
                  </div>

                  {/* First Backup Provider: Groq AI */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.06] pb-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Zap className="h-4 w-4 text-purple-400" />
                          <h3 className="font-display text-sm font-semibold text-white">
                            First Backup Provider · Groq AI
                          </h3>
                        </div>
                        <p className="text-xs text-slate-400">
                          Automatically preserves conversation history when Gemini returns a quota, rate-limit, or temporary server error. Never triggered for invalid requests, auth errors, or safety refusals.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTestGroqConnection()}
                          disabled={testingGroq || testingGroqFailover}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {testingGroq ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          <span>Test Groq Connection</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTestGroqFailover()}
                          disabled={testingGroqFailover || testingGroq}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/40 bg-purple-600/15 px-3.5 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-600/25 disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {testingGroqFailover ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5 text-purple-300" />
                          )}
                          <span>Test Groq Failover</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Server Secret Status
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Read securely from backend GROQ_API_KEY
                          </div>
                        </div>
                        <span
                          className={`font-mono text-xs font-medium ${
                            !overview?.securityStatus.groqKeyConfigured
                              ? "text-amber-400"
                              : effectiveGroqHealth?.ok
                                ? "text-emerald-400"
                                : effectiveGroqHealth && !effectiveGroqHealth.ok
                                  ? "text-red-400"
                                  : "text-amber-400"
                          }`}
                        >
                          {!overview?.securityStatus.groqKeyConfigured
                            ? "Missing GROQ_API_KEY"
                            : effectiveGroqHealth?.ok
                              ? "Verified Connected"
                              : effectiveGroqHealth && !effectiveGroqHealth.ok
                                ? `Invalid / Failed (HTTP ${effectiveGroqHealth.httpStatusCode ?? "ERR"})`
                                : "Configured (Untested)"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Automatic Groq Failover
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Quota, 429 rate-limit, and 5xx outages only
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={aiDraft.groqBackupEnabled}
                          onClick={() =>
                            setAiDraft({
                              ...aiDraft,
                              groqBackupEnabled: !aiDraft.groqBackupEnabled,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            aiDraft.groqBackupEnabled ? "bg-purple-600" : "bg-white/15"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              aiDraft.groqBackupEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const displayedGroqHealth: GroqConnectionTestResult | null =
                        effectiveGroqHealth ||
                        (!overview?.securityStatus.groqKeyConfigured
                          ? {
                              ok: false,
                              configured: false,
                              status: "not_configured",
                              selectedChatModel: aiDraft.groqChatModel,
                              message:
                                "GROQ_API_KEY is not configured in backend Secrets. Add GROQ_API_KEY on the server and run Test Groq Connection.",
                            }
                          : null);

                      if (!displayedGroqHealth) return null;

                      return (
                        <div
                          className={`rounded-xl border p-4 text-xs space-y-3 ${
                            displayedGroqHealth.ok
                              ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
                              : displayedGroqHealth.status === "not_configured"
                                ? "border-amber-500/35 bg-amber-950/25 text-amber-200"
                                : "border-red-500/35 bg-red-950/25 text-red-200"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-2 font-semibold">
                              {displayedGroqHealth.ok ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                              ) : displayedGroqHealth.status === "not_configured" ? (
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                              ) : (
                                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                              )}
                              <span>{displayedGroqHealth.message}</span>
                            </div>
                            {displayedGroqHealth.checkedAt && (
                              <span className="text-[11px] font-mono text-slate-400">
                                Checked {formatDateTime(displayedGroqHealth.checkedAt)}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono">
                            <div>
                              <div className="text-slate-400">Connection Status</div>
                              <div
                                className={`mt-0.5 font-semibold ${
                                  displayedGroqHealth.ok
                                    ? "text-emerald-400"
                                    : displayedGroqHealth.status === "not_configured"
                                      ? "text-amber-300"
                                      : "text-red-300"
                                }`}
                              >
                                {displayedGroqHealth.ok
                                  ? "Connected"
                                  : displayedGroqHealth.status === "not_configured"
                                    ? "Not Configured"
                                    : "Failed"}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Selected Model</div>
                              <div className="mt-0.5 font-semibold text-white truncate">
                                {displayedGroqHealth.selectedChatModel || aiDraft.groqChatModel}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">HTTP Status Code</div>
                              <div className="mt-0.5 font-semibold text-white tabular-nums">
                                {displayedGroqHealth.httpStatusCode !== undefined
                                  ? `HTTP ${displayedGroqHealth.httpStatusCode}${
                                      displayedGroqHealth.errorCode
                                        ? ` (${displayedGroqHealth.errorCode})`
                                        : ""
                                    }`
                                  : "—"}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Latency</div>
                              <div className="mt-0.5 font-semibold text-white tabular-nums">
                                {displayedGroqHealth.latencyMs !== undefined
                                  ? `${displayedGroqHealth.latencyMs} ms`
                                  : "—"}
                              </div>
                            </div>
                          </div>

                          {displayedGroqHealth.testReplyPreview && (
                            <div className="text-[11px] font-mono text-slate-300">
                              Test Reply:{" "}
                              <span className="text-white">
                                &ldquo;{displayedGroqHealth.testReplyPreview}&rdquo;
                              </span>
                            </div>
                          )}

                          {displayedGroqHealth.ok && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-slate-300 font-mono">
                              <div>
                                Chat model:{" "}
                                <span
                                  className={
                                    displayedGroqHealth.chatModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedGroqHealth.chatModelAvailable ? "Verified" : "Unavailable"}
                                </span>
                              </div>
                              <div>
                                Vision model:{" "}
                                <span
                                  className={
                                    displayedGroqHealth.visionModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedGroqHealth.visionModelAvailable
                                    ? "Verified"
                                    : "Unavailable"}
                                </span>
                              </div>
                              <div>
                                Whisper STT:{" "}
                                <span
                                  className={
                                    displayedGroqHealth.transcriptionModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedGroqHealth.transcriptionModelAvailable
                                    ? "Verified"
                                    : "Unavailable"}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {groqFailoverResult && (
                      <div
                        className={`rounded-xl border p-4 text-xs space-y-3 ${
                          groqFailoverResult.ok
                            ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
                            : "border-red-500/35 bg-red-950/25 text-red-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-2 font-semibold">
                            {groqFailoverResult.ok ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                            )}
                            <span>{groqFailoverResult.message}</span>
                          </div>
                          {groqFailoverResult.checkedAt && (
                            <span className="text-[11px] font-mono text-slate-400">
                              Tested {formatDateTime(groqFailoverResult.checkedAt)}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono">
                          <div>
                            <div className="text-slate-400">Simulated Primary</div>
                            <div className="mt-0.5 font-semibold text-amber-300">
                              Gemini HTTP {groqFailoverResult.simulatedErrorStatusCode}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">Handled By Provider</div>
                            <div
                              className={`mt-0.5 font-semibold uppercase ${
                                groqFailoverResult.handledByProvider === "groq"
                                  ? "text-emerald-400"
                                  : "text-red-300"
                              }`}
                            >
                              {groqFailoverResult.handledByProvider ?? "None"}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">Model Used</div>
                            <div className="mt-0.5 font-semibold text-white truncate">
                              {groqFailoverResult.modelUsed || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">HTTP / Latency</div>
                            <div className="mt-0.5 font-semibold text-white tabular-nums">
                              {groqFailoverResult.httpStatusCode !== undefined
                                ? `HTTP ${groqFailoverResult.httpStatusCode}`
                                : "—"}
                              {groqFailoverResult.latencyMs !== undefined
                                ? ` · ${groqFailoverResult.latencyMs} ms`
                                : ""}
                            </div>
                          </div>
                        </div>

                        {groqFailoverResult.responsePreview && (
                          <div className="rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono text-slate-300">
                            <span className="text-slate-400">Live Groq Failover Response: </span>
                            <span className="text-white">
                              &ldquo;{groqFailoverResult.responsePreview}&rdquo;
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Groq Backup Chat Model
                        </span>
                        <select
                          value={aiDraft.groqChatModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, groqChatModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-purple-500 focus:outline-none"
                        >
                          {GROQ_CHAT_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Groq Backup Vision Model
                        </span>
                        <select
                          value={aiDraft.groqVisionModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, groqVisionModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-purple-500 focus:outline-none"
                        >
                          {GROQ_VISION_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Groq Backup Speech Model
                        </span>
                        <select
                          value={aiDraft.groqTranscriptionModel}
                          onChange={(e) =>
                            setAiDraft({
                              ...aiDraft,
                              groqTranscriptionModel: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-purple-500 focus:outline-none"
                        >
                          {GROQ_TRANSCRIPTION_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Second Backup Provider: OpenRouter (Free Models Only) */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.06] pb-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Zap className="h-4 w-4 text-emerald-400" />
                          <h3 className="font-display text-sm font-semibold text-white">
                            Second Backup Provider · OpenRouter (Free Models Only)
                          </h3>
                        </div>
                        <p className="text-xs text-slate-400">
                          Activates automatically only when both Gemini and Groq fail due to quota, rate-limit, or temporary server errors. Uses strictly verified $0 free models and never enables paid billing.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleTestOpenRouterConnection()}
                        disabled={testingOpenRouter}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {testingOpenRouter ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3.5 w-3.5" />
                        )}
                        <span>Test OpenRouter Connection</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Server Secret Status
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Read securely from backend OPENROUTER_API_KEY
                          </div>
                        </div>
                        <span
                          className={`font-mono text-xs font-medium ${
                            !overview?.securityStatus.openrouterKeyConfigured
                              ? "text-amber-400"
                              : effectiveOpenRouterHealth?.ok
                                ? "text-emerald-400"
                                : effectiveOpenRouterHealth && !effectiveOpenRouterHealth.ok
                                  ? "text-red-400"
                                  : "text-amber-400"
                          }`}
                        >
                          {!overview?.securityStatus.openrouterKeyConfigured
                            ? "Missing OPENROUTER_API_KEY"
                            : effectiveOpenRouterHealth?.ok
                              ? "Verified Connected"
                              : effectiveOpenRouterHealth && !effectiveOpenRouterHealth.ok
                                ? `Invalid / Failed (HTTP ${effectiveOpenRouterHealth.httpStatusCode ?? "ERR"})`
                                : "Configured (Untested)"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Automatic OpenRouter Failover
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Only if Gemini &amp; Groq fail (429 / 5xx)
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={aiDraft.openrouterBackupEnabled}
                          onClick={() =>
                            setAiDraft({
                              ...aiDraft,
                              openrouterBackupEnabled: !aiDraft.openrouterBackupEnabled,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            aiDraft.openrouterBackupEnabled ? "bg-emerald-600" : "bg-white/15"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              aiDraft.openrouterBackupEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const displayedOpenRouterHealth: OpenRouterConnectionTestResult | null =
                        effectiveOpenRouterHealth ||
                        (!overview?.securityStatus.openrouterKeyConfigured
                          ? {
                              ok: false,
                              configured: false,
                              status: "not_configured",
                              selectedChatModel: aiDraft.openrouterChatModel,
                              message:
                                "OPENROUTER_API_KEY is not configured in backend Secrets. Add OPENROUTER_API_KEY on the server and run Test OpenRouter Connection.",
                            }
                          : null);

                      if (!displayedOpenRouterHealth) return null;

                      return (
                        <div
                          className={`rounded-xl border p-4 text-xs space-y-3 ${
                            displayedOpenRouterHealth.ok
                              ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
                              : displayedOpenRouterHealth.status === "not_configured"
                                ? "border-amber-500/35 bg-amber-950/25 text-amber-200"
                                : "border-red-500/35 bg-red-950/25 text-red-200"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-2 font-semibold">
                              {displayedOpenRouterHealth.ok ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                              ) : displayedOpenRouterHealth.status === "not_configured" ? (
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                              ) : (
                                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                              )}
                              <span>{displayedOpenRouterHealth.message}</span>
                            </div>
                            {displayedOpenRouterHealth.checkedAt && (
                              <span className="text-[11px] font-mono text-slate-400">
                                Checked {formatDateTime(displayedOpenRouterHealth.checkedAt)}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono">
                            <div>
                              <div className="text-slate-400">Connection Status</div>
                              <div
                                className={`mt-0.5 font-semibold ${
                                  displayedOpenRouterHealth.ok
                                    ? "text-emerald-400"
                                    : displayedOpenRouterHealth.status === "not_configured"
                                      ? "text-amber-300"
                                      : "text-red-300"
                                }`}
                              >
                                {displayedOpenRouterHealth.ok
                                  ? "Connected"
                                  : displayedOpenRouterHealth.status === "not_configured"
                                    ? "Not Configured"
                                    : "Failed"}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Selected Free Model</div>
                              <div className="mt-0.5 font-semibold text-white truncate">
                                {displayedOpenRouterHealth.selectedChatModel ||
                                  aiDraft.openrouterChatModel}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">HTTP Status Code</div>
                              <div className="mt-0.5 font-semibold text-white tabular-nums">
                                {displayedOpenRouterHealth.httpStatusCode !== undefined
                                  ? `HTTP ${displayedOpenRouterHealth.httpStatusCode}${
                                      displayedOpenRouterHealth.errorCode
                                        ? ` (${displayedOpenRouterHealth.errorCode})`
                                        : ""
                                    }`
                                  : "—"}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Latency</div>
                              <div className="mt-0.5 font-semibold text-white tabular-nums">
                                {displayedOpenRouterHealth.latencyMs !== undefined
                                  ? `${displayedOpenRouterHealth.latencyMs} ms`
                                  : "—"}
                              </div>
                            </div>
                          </div>

                          {displayedOpenRouterHealth.testReplyPreview && (
                            <div className="text-[11px] font-mono text-slate-300">
                              Test Reply:{" "}
                              <span className="text-white">
                                &ldquo;{displayedOpenRouterHealth.testReplyPreview}&rdquo;
                              </span>
                            </div>
                          )}

                          {displayedOpenRouterHealth.ok && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-slate-300 font-mono">
                              <div>
                                Chat model ($0):{" "}
                                <span
                                  className={
                                    displayedOpenRouterHealth.chatModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedOpenRouterHealth.chatModelAvailable
                                    ? "Verified Free"
                                    : "Unavailable"}
                                </span>
                              </div>
                              <div>
                                Vision model ($0):{" "}
                                <span
                                  className={
                                    displayedOpenRouterHealth.visionModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedOpenRouterHealth.visionModelAvailable
                                    ? "Verified Free"
                                    : "Unavailable"}
                                </span>
                              </div>
                              <div>
                                Free catalog:{" "}
                                <span className="text-emerald-400">
                                  {displayedOpenRouterHealth.availableModelsCount ?? 0} free models
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          OpenRouter Free Chat Model
                        </span>
                        <select
                          value={aiDraft.openrouterChatModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, openrouterChatModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                        >
                          {OPENROUTER_CHAT_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          OpenRouter Free Vision Model
                        </span>
                        <select
                          value={aiDraft.openrouterVisionModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, openrouterVisionModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-emerald-500 focus:outline-none"
                        >
                          {OPENROUTER_VISION_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>

                  {/* Third Backup Provider: Cloudflare Workers AI */}
                  <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.06] pb-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Cloud className="h-4 w-4 text-sky-400" />
                          <h3 className="font-display text-sm font-semibold text-white">
                            Third Backup Provider · Cloudflare Workers AI
                          </h3>
                        </div>
                        <p className="text-xs text-slate-400">
                          Activates automatically when Gemini, Groq, and OpenRouter fail due to quota, rate-limit, or temporary server errors while preserving full conversation history.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleTestCloudflareConnection()}
                          disabled={testingCloudflare || testingCloudflareFailover}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50 whitespace-nowrap"
                        >
                          {testingCloudflare ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="h-3.5 w-3.5" />
                          )}
                          <span>Test Cloudflare Connection</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTestCloudflareFailover()}
                          disabled={testingCloudflareFailover || testingCloudflare}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-600/15 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-600/25 disabled:opacity-50 whitespace-nowrap"
                        >
                          {testingCloudflareFailover ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-3.5 w-3.5 text-sky-300" />
                          )}
                          <span>Test Cloudflare Failover</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Server Credentials Status
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Account ID:{" "}
                            {overview?.securityStatus.cloudflareAccountIdConfigured ? "set" : "missing"}{" "}
                            · API Token:{" "}
                            {overview?.securityStatus.cloudflareApiTokenConfigured ? "set" : "missing"}
                          </div>
                        </div>
                        <span
                          className={`font-mono text-xs font-medium whitespace-nowrap ${
                            !overview?.securityStatus.cloudflareConfigured
                              ? "text-amber-400"
                              : effectiveCloudflareHealth?.ok
                                ? "text-emerald-400"
                                : effectiveCloudflareHealth && !effectiveCloudflareHealth.ok
                                  ? "text-red-400"
                                  : "text-amber-400"
                          }`}
                        >
                          {!overview?.securityStatus.cloudflareConfigured
                            ? "Missing Secrets"
                            : effectiveCloudflareHealth?.ok
                              ? "Verified Connected"
                              : effectiveCloudflareHealth && !effectiveCloudflareHealth.ok
                                ? `Failed (HTTP ${effectiveCloudflareHealth.httpStatusCode ?? "ERR"})`
                                : "Configured (Untested)"}
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                        <div>
                          <div className="text-xs font-medium text-white">
                            Automatic Cloudflare Failover
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Only if Gemini, Groq &amp; OpenRouter fail (429 / 5xx)
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={aiDraft.cloudflareBackupEnabled}
                          onClick={() =>
                            setAiDraft({
                              ...aiDraft,
                              cloudflareBackupEnabled: !aiDraft.cloudflareBackupEnabled,
                            })
                          }
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                            aiDraft.cloudflareBackupEnabled ? "bg-sky-600" : "bg-white/15"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              aiDraft.cloudflareBackupEnabled ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {(() => {
                      const cfAccountSet = Boolean(
                        overview?.securityStatus.cloudflareAccountIdConfigured
                      );
                      const cfTokenSet = Boolean(
                        overview?.securityStatus.cloudflareApiTokenConfigured
                      );
                      const missingCfSecrets: string[] = [];
                      if (!cfAccountSet) missingCfSecrets.push("CLOUDFLARE_ACCOUNT_ID");
                      if (!cfTokenSet) missingCfSecrets.push("CLOUDFLARE_API_TOKEN");

                      const displayedCloudflareHealth: CloudflareConnectionTestResult | null =
                        effectiveCloudflareHealth ||
                        (missingCfSecrets.length > 0
                          ? {
                              ok: false,
                              configured: false,
                              status: "not_configured",
                              selectedChatModel: aiDraft.cloudflareChatModel,
                              message: `${missingCfSecrets.join(" and ")} ${
                                missingCfSecrets.length > 1 ? "are" : "is"
                              } missing in backend Secrets. Add ${
                                missingCfSecrets.length > 1 ? "them" : "it"
                              } on the server and run Test Cloudflare Connection.`,
                            }
                          : null);

                      if (!displayedCloudflareHealth) return null;

                      return (
                        <div
                          className={`rounded-xl border p-4 text-xs space-y-3 ${
                            displayedCloudflareHealth.ok
                              ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
                              : displayedCloudflareHealth.status === "not_configured"
                                ? "border-amber-500/35 bg-amber-950/25 text-amber-200"
                                : "border-red-500/35 bg-red-950/25 text-red-200"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="inline-flex items-center gap-2 font-semibold">
                              {displayedCloudflareHealth.ok ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                              ) : displayedCloudflareHealth.status === "not_configured" ? (
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                              ) : (
                                <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                              )}
                              <span>{displayedCloudflareHealth.message}</span>
                            </div>
                            {displayedCloudflareHealth.checkedAt && (
                              <span className="text-[11px] font-mono text-slate-400">
                                Checked {formatDateTime(displayedCloudflareHealth.checkedAt)}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono">
                            <div>
                              <div className="text-slate-400">Connection Status</div>
                              <div
                                className={`mt-0.5 font-semibold ${
                                  displayedCloudflareHealth.ok
                                    ? "text-emerald-400"
                                    : displayedCloudflareHealth.status === "not_configured"
                                      ? "text-amber-300"
                                      : "text-red-300"
                                }`}
                              >
                                {displayedCloudflareHealth.ok
                                  ? "Connected"
                                  : displayedCloudflareHealth.status === "not_configured"
                                    ? "Not Configured"
                                    : "Failed"}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Selected Model</div>
                              <div className="mt-0.5 font-semibold text-white truncate">
                                {displayedCloudflareHealth.selectedChatModel ||
                                  aiDraft.cloudflareChatModel}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">HTTP Status Code</div>
                              <div className="mt-0.5 font-semibold text-white tabular-nums">
                                {displayedCloudflareHealth.httpStatusCode !== undefined
                                  ? `HTTP ${displayedCloudflareHealth.httpStatusCode}${
                                      displayedCloudflareHealth.errorCode
                                        ? ` (${displayedCloudflareHealth.errorCode})`
                                        : ""
                                    }`
                                  : "—"}
                              </div>
                            </div>
                            <div>
                              <div className="text-slate-400">Latency</div>
                              <div className="mt-0.5 font-semibold text-white tabular-nums">
                                {displayedCloudflareHealth.latencyMs !== undefined
                                  ? `${displayedCloudflareHealth.latencyMs} ms`
                                  : "—"}
                              </div>
                            </div>
                          </div>

                          {displayedCloudflareHealth.testReplyPreview && (
                            <div className="text-[11px] font-mono text-slate-300">
                              Test Reply:{" "}
                              <span className="text-white">
                                &ldquo;{displayedCloudflareHealth.testReplyPreview}&rdquo;
                              </span>
                            </div>
                          )}

                          {displayedCloudflareHealth.ok && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-slate-300 font-mono">
                              <div>
                                Chat model:{" "}
                                <span
                                  className={
                                    displayedCloudflareHealth.chatModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedCloudflareHealth.chatModelAvailable
                                    ? "Verified"
                                    : "Unavailable"}
                                </span>
                              </div>
                              <div>
                                Vision model:{" "}
                                <span
                                  className={
                                    displayedCloudflareHealth.visionModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedCloudflareHealth.visionModelAvailable
                                    ? "Verified"
                                    : "Unavailable"}
                                </span>
                              </div>
                              <div>
                                Whisper STT:{" "}
                                <span
                                  className={
                                    displayedCloudflareHealth.transcriptionModelAvailable
                                      ? "text-emerald-400"
                                      : "text-amber-300"
                                  }
                                >
                                  {displayedCloudflareHealth.transcriptionModelAvailable
                                    ? "Verified"
                                    : "Unavailable"}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {cloudflareFailoverResult && (
                      <div
                        className={`rounded-xl border p-4 text-xs space-y-3 ${
                          cloudflareFailoverResult.ok
                            ? "border-emerald-500/35 bg-emerald-950/25 text-emerald-200"
                            : "border-red-500/35 bg-red-950/25 text-red-200"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-2 font-semibold">
                            {cloudflareFailoverResult.ok ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                            ) : (
                              <XCircle className="h-4 w-4 shrink-0 text-red-400" />
                            )}
                            <span>{cloudflareFailoverResult.message}</span>
                          </div>
                          {cloudflareFailoverResult.checkedAt && (
                            <span className="text-[11px] font-mono text-slate-400">
                              Tested {formatDateTime(cloudflareFailoverResult.checkedAt)}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono">
                          <div>
                            <div className="text-slate-400">Simulated Outage</div>
                            <div className="mt-0.5 font-semibold text-amber-300">
                              Gemini/Groq/OR 503
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">Handled By Provider</div>
                            <div
                              className={`mt-0.5 font-semibold uppercase ${
                                cloudflareFailoverResult.handledByProvider === "cloudflare"
                                  ? "text-emerald-400"
                                  : "text-red-300"
                              }`}
                            >
                              {cloudflareFailoverResult.handledByProvider ?? "None"}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">Model Used</div>
                            <div className="mt-0.5 font-semibold text-white truncate">
                              {cloudflareFailoverResult.modelUsed || "—"}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-400">HTTP / Latency</div>
                            <div className="mt-0.5 font-semibold text-white tabular-nums">
                              {cloudflareFailoverResult.httpStatusCode !== undefined
                                ? `HTTP ${cloudflareFailoverResult.httpStatusCode}`
                                : "—"}
                              {cloudflareFailoverResult.latencyMs !== undefined
                                ? ` · ${cloudflareFailoverResult.latencyMs} ms`
                                : ""}
                            </div>
                          </div>
                        </div>

                        {cloudflareFailoverResult.responsePreview && (
                          <div className="rounded-lg border border-white/[0.06] bg-black/25 p-3 text-[11px] font-mono text-slate-300">
                            <span className="text-slate-400">Live Cloudflare Failover Response: </span>
                            <span className="text-white">
                              &ldquo;{cloudflareFailoverResult.responsePreview}&rdquo;
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Cloudflare Chat Model
                        </span>
                        <select
                          value={aiDraft.cloudflareChatModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, cloudflareChatModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                        >
                          {CLOUDFLARE_CHAT_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Cloudflare Vision Model
                        </span>
                        <select
                          value={aiDraft.cloudflareVisionModel}
                          onChange={(e) =>
                            setAiDraft({ ...aiDraft, cloudflareVisionModel: e.target.value })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                        >
                          {CLOUDFLARE_VISION_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1.5">
                        <span className="text-xs font-medium text-slate-300">
                          Cloudflare Speech Model
                        </span>
                        <select
                          value={aiDraft.cloudflareTranscriptionModel}
                          onChange={(e) =>
                            setAiDraft({
                              ...aiDraft,
                              cloudflareTranscriptionModel: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2.5 text-xs text-white focus:border-sky-500 focus:outline-none"
                        >
                          {CLOUDFLARE_TRANSCRIPTION_MODEL_OPTIONS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                </form>

                {/* Sanitized Provider Error & Failover Log */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-3.5">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-white">
                        Provider Error & Failover Log
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Sanitized provider events only — API keys, tokens, and private chat messages are stripped automatically.
                      </p>
                    </div>
                    <span className="font-mono tabular-nums text-xs text-slate-500">
                      {(overview?.providerErrorLogs ?? []).length} recorded
                    </span>
                  </div>

                  {(overview?.providerErrorLogs ?? []).length === 0 ? (
                    <div className="py-10 px-4 text-center text-xs text-slate-500">
                      No provider errors or failover events recorded yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-white/[0.08] bg-[#080A11] text-slate-400">
                          <tr>
                            <th className="px-4 py-2.5 font-medium">Time</th>
                            <th className="px-4 py-2.5 font-medium">Provider</th>
                            <th className="px-4 py-2.5 font-medium">Operation</th>
                            <th className="px-4 py-2.5 font-medium">Category</th>
                            <th className="px-4 py-2.5 font-medium">Failover</th>
                            <th className="px-4 py-2.5 font-medium">Sanitized Summary</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.06]">
                          {(overview?.providerErrorLogs ?? []).map((entry) => (
                            <tr key={entry.id} className="hover:bg-white/[0.02]">
                              <td className="px-4 py-2.5 font-mono tabular-nums text-slate-400 whitespace-nowrap">
                                {formatDateTime(entry.createdAt)}
                              </td>
                              <td className="px-4 py-2.5 font-mono uppercase text-slate-200 whitespace-nowrap">
                                {entry.provider}
                              </td>
                              <td className="px-4 py-2.5 text-slate-300 whitespace-nowrap">
                                {entry.operation}
                              </td>
                              <td className="px-4 py-2.5 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                                {entry.category} ({entry.statusCode})
                              </td>
                              <td className="px-4 py-2.5 whitespace-nowrap">
                                <span
                                  className={
                                    entry.switchedToBackup
                                      ? "text-purple-300 font-medium"
                                      : "text-slate-400"
                                  }
                                >
                                  {entry.switchedToBackup ? "Switched to Backup" : "Skipped"}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-slate-400 max-w-md truncate">
                                {entry.summary}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* 6. ADMIN-ONLY SETTINGS & AUDIT LOG                            */}
            {/* ------------------------------------------------------------- */}
            {activeSection === "settings" && adminSettingsDraft && (
              <div className="space-y-6">
                <form
                  onSubmit={handleSaveAdminSettings}
                  className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-semibold text-white">
                        Admin-Only Controls & Security
                      </h2>
                      <p className="text-xs text-slate-400">
                        Access policies, maintenance mode, and session rules restricted strictly to the owner.
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={savingSection === "adminSettings"}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Save Settings</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                      <div>
                        <div className="text-xs font-medium text-white">Maintenance Mode</div>
                        <div className="text-[11px] text-slate-400">
                          Pauses chat, image, and voice APIs for regular users
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={adminSettingsDraft.maintenanceMode}
                        onClick={() =>
                          setAdminSettingsDraft({
                            ...adminSettingsDraft,
                            maintenanceMode: !adminSettingsDraft.maintenanceMode,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          adminSettingsDraft.maintenanceMode ? "bg-amber-500" : "bg-white/15"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            adminSettingsDraft.maintenanceMode ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#0D101B] px-4 py-3">
                      <div>
                        <div className="text-xs font-medium text-white">Allow New Users</div>
                        <div className="text-[11px] text-slate-400">
                          Allows new user sessions to register automatically
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={adminSettingsDraft.allowNewUsers}
                        onClick={() =>
                          setAdminSettingsDraft({
                            ...adminSettingsDraft,
                            allowNewUsers: !adminSettingsDraft.allowNewUsers,
                          })
                        }
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                          adminSettingsDraft.allowNewUsers ? "bg-blue-600" : "bg-white/15"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            adminSettingsDraft.allowNewUsers ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">
                        Maintenance Banner Message
                      </span>
                      <input
                        type="text"
                        value={adminSettingsDraft.maintenanceMessage}
                        onChange={(e) =>
                          setAdminSettingsDraft({
                            ...adminSettingsDraft,
                            maintenanceMessage: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>

                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-300">
                        Admin Session Timeout (minutes)
                      </span>
                      <input
                        type="number"
                        min={15}
                        max={1440}
                        value={adminSettingsDraft.sessionTtlMinutes}
                        onChange={(e) =>
                          setAdminSettingsDraft({
                            ...adminSettingsDraft,
                            sessionTtlMinutes: Number(e.target.value),
                          })
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 font-mono tabular-nums text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </label>
                  </div>
                </form>

                {/* Change Admin Password */}
                <form
                  onSubmit={handleChangePassword}
                  className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] p-5 sm:p-6 space-y-4"
                >
                  <div>
                    <h3 className="font-display text-base font-semibold text-white">
                      Owner Admin Credentials
                    </h3>
                    <p className="text-xs text-slate-400">
                      {overview?.securityStatus.envPasscodeActive
                        ? "ADMIN_PASSCODE is active in server Secrets and overrides local password changes."
                        : "Rotate your fallback admin password. Passwords are stored exclusively as salted scrypt hashes on the server."}
                    </p>
                  </div>

                  {!overview?.securityStatus.envPasscodeActive && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-300">Current Password</span>
                        <input
                          type="password"
                          required
                          value={currentAdminPass}
                          onChange={(e) => setCurrentAdminPass(e.target.value)}
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs text-slate-300">New Password (min 8 chars)</span>
                        <input
                          type="password"
                          required
                          minLength={8}
                          value={newAdminPass}
                          onChange={(e) => setNewAdminPass(e.target.value)}
                          className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3 py-2 text-xs text-white"
                        />
                      </label>
                      <button
                        type="submit"
                        disabled={savingSection === "password"}
                        className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                      >
                        Update Password
                      </button>
                    </div>
                  )}
                </form>

                {/* Audit Log */}
                <div className="rounded-2xl border border-white/[0.08] bg-[#0A0D16] overflow-hidden">
                  <div className="border-b border-white/[0.08] px-5 py-3.5">
                    <h3 className="font-display text-sm font-semibold text-white">
                      Recent Admin Audit Log
                    </h3>
                  </div>
                  {(overview?.auditLogs ?? []).length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      No audit events recorded yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.06]">
                      {(overview?.auditLogs ?? []).slice(0, 20).map((log) => (
                        <div
                          key={log.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-mono text-[11px] font-semibold text-blue-300">
                              {log.action}
                            </div>
                            <div className="text-slate-300">{log.details}</div>
                          </div>
                          <div className="text-right font-mono tabular-nums text-[11px] text-slate-500">
                            <div>{log.actorEmail}</div>
                            <div>{formatDateTime(log.createdAt)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
