export type LanguageCode = "auto" | "uz" | "ru" | "en" | "tr" | "ar" | "kk";

export type AccountTier = "free" | "pro";

export type SubscriptionStatus = "active" | "none" | "revoked";

export type ResponseStyle = "balanced" | "concise" | "detailed";

export type VoiceEngine = "auto" | "browser" | "neural";

export type VoiceStyle = "natural" | "clear" | "calm" | "energetic";

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: ChatAttachment[];
  createdAt: number;
  error?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  language: LanguageCode;
  pinned?: boolean;
}

export interface UserProfile {
  name: string;
  email: string;
  customInstructions: string;
}

export interface AppSettings {
  language: LanguageCode;
  aiResponseLanguage?: LanguageCode;
  voiceName: string;
  voiceEngine: VoiceEngine;
  voiceStyle: VoiceStyle;
  autoSpeakResponses: boolean;
  responseStyle: ResponseStyle;
}

export interface DailyUsage {
  date: string; // YYYY-MM-DD
  messages: number;
  imageAnalyses: number;
  voiceActions: number;
}

export interface TierLimits {
  dailyMessages: number | null; // null = unlimited
  dailyImageAnalyses: number | null;
  dailyVoiceActions: number | null;
  maxImagesPerMessage: number;
  maxSavedChats: number | null;
}

export const TIER_LIMITS: Record<AccountTier, TierLimits> = {
  free: {
    dailyMessages: 20,
    dailyImageAnalyses: 5,
    dailyVoiceActions: 10,
    maxImagesPerMessage: 1,
    maxSavedChats: 25,
  },
  pro: {
    dailyMessages: 200,
    dailyImageAnalyses: null,
    dailyVoiceActions: null,
    maxImagesPerMessage: 4,
    maxSavedChats: null,
  },
};

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  tier: AccountTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartedAt?: number | null;
  subscriptionExpiresAt?: number | null;
  status: "active" | "suspended";
  isOwner: boolean;
}

export interface ServerQuotaSnapshot {
  date: string;
  resetAt: string;
  tier: AccountTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartedAt?: number | null;
  subscriptionExpiresAt?: number | null;
  isOwner: boolean;
  limits: TierLimits;
  used: {
    messages: number;
    imageAnalyses: number;
    voiceActions: number;
  };
  remaining: {
    messages: number | null;
    imageAnalyses: number | null;
    voiceActions: number | null;
  };
}

export interface PricingConfig {
  currency: "USD" | "UZS" | "EUR";
  freeMonthly: number;
  proMonthly: number;
  proAnnual: number;
  proDurationDays: number;
  billingEnabled: boolean;
  billingNote: string;
}

export interface PublicRuntimeConfig {
  tierLimits: Record<AccountTier, TierLimits>;
  pricing: PricingConfig;
  features: {
    ttsEnabled: boolean;
    voiceChatEnabled: boolean;
  };
  activeModelLabel: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowNewUsers: boolean;
}

export interface RegisteredUserRecord {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  tier: AccountTier;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionStartedAt?: number | null;
  subscriptionExpiresAt?: number | null;
  status: "active" | "suspended";
  createdAt: number;
  lastActiveAt: number;
  totalMessages: number;
  totalImageAnalyses: number;
  totalVoiceActions: number;
  todayUsage?: {
    messages: number;
    imageAnalyses: number;
    voiceActions: number;
  };
  isOwner?: boolean;
  tierLockedByAdmin?: boolean;
}

export type CheckoutPaymentMethod = "humo" | "visa";

export type CheckoutOrderStatus =
  | "pending"
  | "processing"
  | "succeeded"
  | "failed"
  | "cancelled";

export interface CheckoutOrder {
  id: string;
  plan: "pro_monthly";
  method: CheckoutPaymentMethod;
  gateway: "payme";
  amountUsd: number;
  amountUzs: number;
  amountTiyin: number;
  currency: "USD" | "UZS" | "EUR";
  durationDays: number;
  status: CheckoutOrderStatus;
  mode: "live" | "test";
  paymeTransactionId?: string | null;
  failureReason?: string | null;
  checkoutUrl?: string | null;
  verifiedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PaymentGatewayConfig {
  gateway: "payme";
  merchantIdConfigured: boolean;
  secretKeyConfigured: boolean;
  paymeConfigured: boolean;
  paymentSetupStatus?: "ready" | "payment_setup_pending";
  paymentMode?: "production" | "test";
  livePaymentsAvailable: boolean;
  testModeAvailable: boolean;
  checkoutBaseUrl: string;
  usdToUzsRate: number;
  supportedMethods: CheckoutPaymentMethod[];
  statusMessage: string;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userEmail: string;
  plan: "pro_monthly" | "pro_annual" | "custom";
  amount: number;
  currency: "USD" | "UZS" | "EUR";
  status: "completed" | "refunded";
  method: "manual_invoice" | "admin_grant" | "payme_humo" | "payme_visa" | "payme_test";
  mode?: "live" | "test";
  orderId?: string;
  note: string;
  createdAt: number;
}

export interface DailyStatEntry {
  date: string;
  messages: number;
  imageAnalyses: number;
  voiceActions: number;
  errors: number;
  activeUsers: number;
}

export interface AiModelConfig {
  chatModel: string;
  fallbackChatModel: string;
  titleModel: string;
  transcriptionModel: string;
  ttsEnabled: boolean;
  voiceChatEnabled: boolean;
  temperature: number;
  maxOutputTokens: number;
  globalSystemPromptAppend: string;
  groqBackupEnabled: boolean;
  groqChatModel: string;
  groqVisionModel: string;
  groqTranscriptionModel: string;
  openrouterBackupEnabled: boolean;
  openrouterChatModel: string;
  openrouterVisionModel: string;
  cloudflareBackupEnabled: boolean;
  cloudflareChatModel: string;
  cloudflareVisionModel: string;
  cloudflareTranscriptionModel: string;
}

export interface AdminOnlySettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowNewUsers: boolean;
  sessionTtlMinutes: number;
  auditLogEnabled: boolean;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorEmail: string;
  details: string;
  createdAt: number;
}

export interface ProviderErrorLogEntry {
  id: string;
  provider: "gemini" | "groq" | "openrouter" | "cloudflare";
  operation: "chat" | "title" | "transcribe";
  category: string;
  statusCode: number;
  summary: string;
  switchedToBackup: boolean;
  createdAt: number;
}

export interface ProviderConnectionTestResult {
  ok: boolean;
  configured: boolean;
  status: "connected" | "not_configured" | "error";
  selectedChatModel?: string;
  httpStatusCode?: number;
  errorCode?: string;
  testReplyPreview?: string;
  latencyMs?: number;
  availableModelsCount?: number;
  availableModels?: string[];
  chatModelAvailable?: boolean;
  visionModelAvailable?: boolean;
  transcriptionModelAvailable?: boolean;
  checkedAt?: number;
  message: string;
}

export type GroqConnectionTestResult = ProviderConnectionTestResult;
export type OpenRouterConnectionTestResult = ProviderConnectionTestResult;
export type CloudflareConnectionTestResult = ProviderConnectionTestResult;

export interface GroqFailoverTestResult {
  ok: boolean;
  configured: boolean;
  simulatedPrimaryProvider: "gemini";
  simulatedErrorStatusCode: number;
  simulatedErrorCategory: string;
  simulatedErrorSummary: string;
  failoverTriggered: boolean;
  handledByProvider: "groq" | null;
  modelUsed?: string;
  responsePreview?: string;
  latencyMs?: number;
  httpStatusCode?: number;
  errorCode?: string;
  checkedAt?: number;
  message: string;
}

export interface CloudflareFailoverTestResult {
  ok: boolean;
  configured: boolean;
  simulatedChain: Array<"gemini" | "groq" | "openrouter">;
  simulatedErrorStatusCode: number;
  simulatedErrorCategory: string;
  simulatedErrorSummary: string;
  failoverTriggered: boolean;
  handledByProvider: "cloudflare" | null;
  modelUsed?: string;
  responsePreview?: string;
  latencyMs?: number;
  httpStatusCode?: number;
  errorCode?: string;
  checkedAt?: number;
  message: string;
}

export interface AdminOverviewData {
  summary: {
    totalUsers: number;
    activeFreeSubscribers: number;
    activeProSubscribers: number;
    suspendedUsers: number;
    totalRevenue: number;
    completedPaymentsCount: number;
    refundedPaymentsCount: number;
    testPaymentsCount?: number;
    testOrdersCount?: number;
    totalsUsage: {
      messages: number;
      imageAnalyses: number;
      voiceActions: number;
      errors: number;
    };
  };
  dailyStats: DailyStatEntry[];
  tierLimits: Record<AccountTier, TierLimits>;
  pricing: PricingConfig;
  aiConfig: AiModelConfig;
  adminSettings: AdminOnlySettings;
  auditLogs: AuditLogEntry[];
  providerErrorLogs: ProviderErrorLogEntry[];
  groqHealth: GroqConnectionTestResult | null;
  openrouterHealth: OpenRouterConnectionTestResult | null;
  cloudflareHealth: CloudflareConnectionTestResult | null;
  securityStatus: {
    envPasscodeActive: boolean;
    geminiKeyConfigured: boolean;
    groqKeyConfigured: boolean;
    openrouterKeyConfigured: boolean;
    cloudflareConfigured: boolean;
    cloudflareAccountIdConfigured: boolean;
    cloudflareApiTokenConfigured: boolean;
    paymeConfigured?: boolean;
    paymeMerchantIdConfigured?: boolean;
    paymeSecretKeyConfigured?: boolean;
    paymentSetupStatus?: "ready" | "payment_setup_pending";
    paymentMode?: "production" | "test";
    ownerEmail: string;
  };
}

