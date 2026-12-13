import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDataDir(): string {
  const envDir = (process.env.SYNEX_DATA_DIR || "").trim();
  if (envDir) return path.resolve(envDir);
  return path.resolve(__dirname, "..", ".synex-data");
}

export type AccountTier = "free" | "pro";
export type UserStatus = "active" | "suspended";
export type UserRole = "user" | "admin";
export type SubscriptionStatus = "active" | "none" | "revoked";

export interface TierLimitsConfig {
  dailyMessages: number | null;
  dailyImageAnalyses: number | null;
  dailyVoiceActions: number | null;
  maxImagesPerMessage: number;
  maxSavedChats: number | null;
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

export interface UserDailyUsageRecord {
  messages: number;
  imageAnalyses: number;
  voiceActions: number;
}

export interface RegisteredUserRecord {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  tier: AccountTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartedAt?: number | null;
  subscriptionExpiresAt?: number | null;
  status: UserStatus;
  createdAt: number;
  lastActiveAt: number;
  totalMessages: number;
  totalImageAnalyses: number;
  totalVoiceActions: number;
  tierLockedByAdmin?: boolean;
  passwordHash?: string;
  passwordSalt?: string;
  dailyUsage?: Record<string, UserDailyUsageRecord>;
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
  userId: string;
  userEmail: string;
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
  paymeTransactionId?: string;
  paymeState?: number;
  paymeCreateTime?: number;
  paymePerformTime?: number;
  paymeCancelTime?: number;
  paymeCancelReason?: number;
  failureReason?: string;
  checkoutUrl?: string | null;
  verifiedAt?: number | null;
  createdAt: number;
  updatedAt: number;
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
  activeUserIds: string[];
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorEmail: string;
  details: string;
  createdAt: number;
}

export interface AdminCredentialRecord {
  hash: string;
  salt: string;
  claimedAt: number;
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

export interface GroqHealthSnapshot {
  ok: boolean;
  configured: boolean;
  status: "connected" | "not_configured" | "error";
  selectedChatModel: string;
  httpStatusCode?: number;
  errorCode?: string;
  testReplyPreview?: string;
  latencyMs?: number;
  availableModelsCount?: number;
  availableModels?: string[];
  chatModelAvailable?: boolean;
  visionModelAvailable?: boolean;
  transcriptionModelAvailable?: boolean;
  message: string;
  checkedAt: number;
  keyFingerprint: string | null;
}

export interface OpenRouterHealthSnapshot {
  ok: boolean;
  configured: boolean;
  status: "connected" | "not_configured" | "error";
  selectedChatModel: string;
  httpStatusCode?: number;
  errorCode?: string;
  testReplyPreview?: string;
  latencyMs?: number;
  availableModelsCount?: number;
  availableModels?: string[];
  chatModelAvailable?: boolean;
  visionModelAvailable?: boolean;
  message: string;
  checkedAt: number;
  keyFingerprint: string | null;
}

export interface CloudflareHealthSnapshot {
  ok: boolean;
  configured: boolean;
  status: "connected" | "not_configured" | "error";
  selectedChatModel: string;
  httpStatusCode?: number;
  errorCode?: string;
  testReplyPreview?: string;
  latencyMs?: number;
  availableModelsCount?: number;
  chatModelAvailable?: boolean;
  visionModelAvailable?: boolean;
  transcriptionModelAvailable?: boolean;
  message: string;
  checkedAt: number;
  credentialsFingerprint: string | null;
}

export interface PersistedUserSession {
  tokenHash: string;
  userId: string;
  email: string;
  role: UserRole;
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
}

export interface PersistedAdminSession {
  tokenHash: string;
  email: string;
  role: "admin";
  createdAt: number;
  lastSeenAt: number;
  expiresAt: number;
}

export interface SynexServerStore {
  ownerEmail: string;
  adminCredential: AdminCredentialRecord | null;
  limitsMigratedToV2?: boolean;
  pricingMigratedToV2?: boolean;
  tierLimits: Record<AccountTier, TierLimitsConfig>;
  pricing: PricingConfig;
  aiConfig: AiModelConfig;
  adminSettings: AdminOnlySettings;
  users: RegisteredUserRecord[];
  payments: PaymentRecord[];
  checkoutOrders: CheckoutOrder[];
  dailyStats: Record<string, DailyStatEntry>;
  auditLogs: AuditLogEntry[];
  providerErrorLogs: ProviderErrorLogEntry[];
  lastGroqStatus: GroqHealthSnapshot | null;
  lastOpenRouterStatus: OpenRouterHealthSnapshot | null;
  lastCloudflareStatus: CloudflareHealthSnapshot | null;
  userSessions: Record<string, PersistedUserSession>;
  adminSessions: Record<string, PersistedAdminSession>;
}

export const ALLOWED_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash",
] as const;

export const ALLOWED_GROQ_CHAT_MODELS = [
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
] as const;

export const ALLOWED_GROQ_VISION_MODELS = [
  "qwen/qwen3.8-27b",
  "meta-llama/llama-4-scout-17b-16e-instruct",
  "meta-models/muse-spark-open",
] as const;

export const ALLOWED_GROQ_TRANSCRIPTION_MODELS = [
  "whisper-large-v3-turbo",
  "whisper-large-v3",
] as const;

export const ALLOWED_CLOUDFLARE_CHAT_MODELS = [
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  "@cf/meta/llama-3.1-8b-instruct",
  "@cf/qwen/qwen2.5-coder-32b-instruct",
  "@cf/google/gemma-3-12b-it",
] as const;

export const ALLOWED_CLOUDFLARE_VISION_MODELS = [
  "@cf/meta/llama-4-scout-17b-16e-instruct",
  "@cf/google/gemma-3-12b-it",
] as const;

export const ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS = [
  "@cf/openai/whisper-large-v3-turbo",
  "@cf/openai/whisper",
] as const;

export const ALLOWED_OPENROUTER_CHAT_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-lightning:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "meta/muse-ember-1.1:free",
  "openrouter/free",
] as const;

export const ALLOWED_OPENROUTER_VISION_MODELS = [
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3.5-super-vl:free",
  "meta/muse-ember-1.1:free",
  "openrouter/free",
] as const;

export function getDefaultOwnerEmail(): string {
  let envEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (
    (envEmail.startsWith('"') && envEmail.endsWith('"')) ||
    (envEmail.startsWith("'") && envEmail.endsWith("'"))
  ) {
    envEmail = envEmail.slice(1, -1).trim().toLowerCase();
  }
  return envEmail || "xurshidbeksaydaliyev61@gmail.com";
}

function createInitialStore(): SynexServerStore {
  const ownerEmail = getDefaultOwnerEmail();
  const now = Date.now();
  return {
    ownerEmail,
    adminCredential: null,
    limitsMigratedToV2: true,
    pricingMigratedToV2: true,
    tierLimits: {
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
    },
    pricing: {
      currency: "USD",
      freeMonthly: 0,
      proMonthly: 5,
      proAnnual: 50,
      proDurationDays: 30,
      billingEnabled: false,
      billingNote: "Manual preview mode — paid checkout is disabled.",
    },
    aiConfig: {
      chatModel: "gemini-4-hydrogen",
      fallbackChatModel: "gemini-3.1-flash-lite",
      titleModel: "gemini-3.1-flash-lite",
      transcriptionModel: "gemini-4-hydrogen",
      ttsEnabled: true,
      voiceChatEnabled: true,
      temperature: 0.7,
      maxOutputTokens: 4096,
      globalSystemPromptAppend: "",
      groqBackupEnabled: true,
      groqChatModel: "openai/gpt-oss-120b",
      groqVisionModel: "qwen/qwen3.8-27b",
      groqTranscriptionModel: "whisper-large-v3-turbo",
      openrouterBackupEnabled: true,
      openrouterChatModel: "google/gemma-4-31b-it:free",
      openrouterVisionModel: "google/gemma-4-31b-it:free",
      cloudflareBackupEnabled: true,
      cloudflareChatModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      cloudflareVisionModel: "@cf/meta/llama-4-scout-17b-16e-instruct",
      cloudflareTranscriptionModel: "@cf/openai/whisper-large-v3-turbo",
    },
    adminSettings: {
      maintenanceMode: false,
      maintenanceMessage: "SYNEX AI is undergoing scheduled maintenance. Please check back shortly.",
      allowNewUsers: true,
      sessionTtlMinutes: 120,
      auditLogEnabled: true,
    },
    users: [
      {
        id: "owner-admin",
        name: "SYNEX Owner",
        email: ownerEmail,
        role: "admin",
        tier: "pro",
        subscriptionStatus: "active",
        status: "active",
        createdAt: now,
        lastActiveAt: now,
        totalMessages: 0,
        totalImageAnalyses: 0,
        totalVoiceActions: 0,
        tierLockedByAdmin: true,
        dailyUsage: {},
      },
    ],
    payments: [],
    checkoutOrders: [],
    dailyStats: {},
    auditLogs: [],
    providerErrorLogs: [],
    lastGroqStatus: null,
    lastOpenRouterStatus: null,
    lastCloudflareStatus: null,
    userSessions: {},
    adminSessions: {},
  };
}

let cachedStore: SynexServerStore | null = null;
let cachedStoreDir: string | null = null;
let writableFallbackDir: string | null = null;
let cachedUsersById = new Map<string, RegisteredUserRecord>();
let cachedUsersByEmail = new Map<string, RegisteredUserRecord>();
let indexedUsersRef: RegisteredUserRecord[] | null = null;
let indexedUsersLen = -1;

let storeVersion = 0;
let pendingSaveTimer: NodeJS.Timeout | null = null;
let storeDirty = false;
let writeInFlight: Promise<void> | null = null;
let shutdownHooksRegistered = false;

function rebuildUserIndexes(store: SynexServerStore): void {
  cachedUsersById = new Map<string, RegisteredUserRecord>();
  cachedUsersByEmail = new Map<string, RegisteredUserRecord>();
  for (const user of store.users) {
    cachedUsersById.set(user.id, user);
    cachedUsersByEmail.set(user.email.toLowerCase(), user);
  }
  indexedUsersRef = store.users;
  indexedUsersLen = store.users.length;
}

function ensureUserIndexes(store: SynexServerStore): void {
  if (indexedUsersRef !== store.users || indexedUsersLen !== store.users.length) {
    rebuildUserIndexes(store);
  }
}

export function findUserById(
  store: SynexServerStore,
  userId: string
): RegisteredUserRecord | undefined {
  ensureUserIndexes(store);
  const hit = cachedUsersById.get(userId);
  if (hit) return hit;
  const fallback = store.users.find((u) => u.id === userId);
  if (fallback) rebuildUserIndexes(store);
  return fallback;
}

export function findUserByEmail(
  store: SynexServerStore,
  email: string
): RegisteredUserRecord | undefined {
  const emailLower = email.trim().toLowerCase();
  if (!emailLower) return undefined;
  ensureUserIndexes(store);
  const hit = cachedUsersByEmail.get(emailLower);
  if (hit) return hit;
  const fallback = store.users.find((u) => u.email.toLowerCase() === emailLower);
  if (fallback) rebuildUserIndexes(store);
  return fallback;
}

function getActiveDataDir(): string {
  return writableFallbackDir || resolveDataDir();
}

function ensureDir(): string {
  const primary = getActiveDataDir();
  try {
    if (!fs.existsSync(primary)) {
      fs.mkdirSync(primary, { recursive: true, mode: 0o700 });
    }
    return primary;
  } catch {
    const fallback = path.join(os.tmpdir(), "synex-data");
    writableFallbackDir = fallback;
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true, mode: 0o700 });
    }
    return fallback;
  }
}

function normalizeUserRecord(u: Partial<RegisteredUserRecord>): RegisteredUserRecord {
  const isOwner = u.role === "admin";
  let subscriptionStatus: SubscriptionStatus =
    u.subscriptionStatus === "active" ||
    u.subscriptionStatus === "none" ||
    u.subscriptionStatus === "revoked"
      ? u.subscriptionStatus
      : isOwner || (u.tier === "pro" && u.tierLockedByAdmin)
        ? "active"
        : "none";

  let subscriptionStartedAt =
    typeof u.subscriptionStartedAt === "number" ? u.subscriptionStartedAt : null;
  let subscriptionExpiresAt =
    typeof u.subscriptionExpiresAt === "number" ? u.subscriptionExpiresAt : null;

  let effectiveTier: AccountTier = isOwner
    ? "pro"
    : u.tier === "pro" && subscriptionStatus === "active"
      ? "pro"
      : "free";

  if (!isOwner && effectiveTier === "pro" && subscriptionExpiresAt !== null && Date.now() >= subscriptionExpiresAt) {
    effectiveTier = "free";
    subscriptionStatus = "none";
    subscriptionStartedAt = null;
    subscriptionExpiresAt = null;
  }

  if (effectiveTier === "free" && subscriptionStatus === "active" && !isOwner) {
    subscriptionStatus = "none";
    subscriptionStartedAt = null;
    subscriptionExpiresAt = null;
  }

  return {
    id: String(u.id || `usr_${crypto.randomUUID()}`),
    name: String(u.name || "SYNEX User"),
    email: String(u.email || "").toLowerCase(),
    role: isOwner ? "admin" : "user",
    tier: effectiveTier,
    subscriptionStatus,
    subscriptionStartedAt,
    subscriptionExpiresAt,
    status: u.status === "suspended" ? "suspended" : "active",
    createdAt: typeof u.createdAt === "number" ? u.createdAt : Date.now(),
    lastActiveAt: typeof u.lastActiveAt === "number" ? u.lastActiveAt : Date.now(),
    totalMessages: typeof u.totalMessages === "number" ? u.totalMessages : 0,
    totalImageAnalyses: typeof u.totalImageAnalyses === "number" ? u.totalImageAnalyses : 0,
    totalVoiceActions: typeof u.totalVoiceActions === "number" ? u.totalVoiceActions : 0,
    tierLockedByAdmin: u.tierLockedByAdmin,
    passwordHash: typeof u.passwordHash === "string" ? u.passwordHash : undefined,
    passwordSalt: typeof u.passwordSalt === "string" ? u.passwordSalt : undefined,
    dailyUsage: u.dailyUsage && typeof u.dailyUsage === "object" ? u.dailyUsage : {},
  };
}

export function loadStore(): SynexServerStore {
  const currentDir = resolveDataDir();
  if (cachedStore && cachedStoreDir === currentDir) {
    // Always keep owner email aligned with ADMIN_EMAIL if changed in Secrets
    const envOwner = getDefaultOwnerEmail();
    if (cachedStore.ownerEmail.toLowerCase() !== envOwner) {
      cachedStore.ownerEmail = envOwner;
      const adminUser = cachedStore.users.find((u) => u.role === "admin");
      if (adminUser) {
        adminUser.email = envOwner;
        adminUser.tier = "pro";
        adminUser.subscriptionStatus = "active";
      }
      saveStore(cachedStore);
    }
    return cachedStore;
  }

  const activeDir = ensureDir();
  const storePath = path.join(activeDir, "store.json");
  if (fs.existsSync(storePath)) {
    try {
      const raw = fs.readFileSync(storePath, "utf-8");
      const parsed = JSON.parse(raw) as Partial<SynexServerStore>;
      const defaults = createInitialStore();
      const resolvedOwnerEmail = getDefaultOwnerEmail() || parsed.ownerEmail || defaults.ownerEmail;

      const freeLimits = { ...defaults.tierLimits.free, ...(parsed.tierLimits?.free || {}) };
      const proLimits = { ...defaults.tierLimits.pro, ...(parsed.tierLimits?.pro || {}) };
      if (!parsed.limitsMigratedToV2) {
        if (freeLimits.dailyMessages === 30) freeLimits.dailyMessages = 20;
        if (proLimits.dailyMessages === null) proLimits.dailyMessages = 200;
      }

      const mergedPricing: PricingConfig = {
        ...defaults.pricing,
        ...(parsed.pricing || {}),
      };
      let needsSaveAfterMigration = !parsed.pricingMigratedToV2 || !parsed.limitsMigratedToV2;
      if (!parsed.pricingMigratedToV2) {
        if (mergedPricing.proMonthly === 19) mergedPricing.proMonthly = 5;
        if (mergedPricing.proAnnual === 190) mergedPricing.proAnnual = 50;
        mergedPricing.proDurationDays = 30;
      }
      if (!Number.isFinite(mergedPricing.proDurationDays) || mergedPricing.proDurationDays < 1) {
        mergedPricing.proDurationDays = 30;
      }

      const rawUsers =
        Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : defaults.users;
      const users = rawUsers.map(normalizeUserRecord);
      const durationMs = mergedPricing.proDurationDays * 86_400_000;
      const nowTs = Date.now();
      for (const usr of users) {
        if (usr.role !== "admin" && usr.tier === "pro" && usr.subscriptionStatus === "active" && !usr.subscriptionExpiresAt) {
          usr.subscriptionStartedAt = nowTs;
          usr.subscriptionExpiresAt = nowTs + durationMs;
          needsSaveAfterMigration = true;
        }
      }
      const ownerRecord = users.find((u) => u.role === "admin");
      if (ownerRecord) {
        ownerRecord.email = resolvedOwnerEmail;
        ownerRecord.tier = "pro";
        ownerRecord.subscriptionStatus = "active";
        ownerRecord.tierLockedByAdmin = true;
      }

      cachedStore = {
        ...defaults,
        ...parsed,
        limitsMigratedToV2: true,
        pricingMigratedToV2: true,
        ownerEmail: resolvedOwnerEmail,
        tierLimits: {
          free: freeLimits,
          pro: proLimits,
        },
        pricing: mergedPricing,
        aiConfig: { ...defaults.aiConfig, ...(parsed.aiConfig || {}) },
        adminSettings: { ...defaults.adminSettings, ...(parsed.adminSettings || {}) },
        users,
        payments: Array.isArray(parsed.payments) ? parsed.payments : [],
        checkoutOrders: Array.isArray(parsed.checkoutOrders) ? parsed.checkoutOrders : [],
        dailyStats: parsed.dailyStats && typeof parsed.dailyStats === "object" ? parsed.dailyStats : {},
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        providerErrorLogs: Array.isArray(parsed.providerErrorLogs) ? parsed.providerErrorLogs : [],
        lastGroqStatus: parsed.lastGroqStatus ?? null,
        lastOpenRouterStatus: parsed.lastOpenRouterStatus ?? null,
        lastCloudflareStatus: parsed.lastCloudflareStatus ?? null,
        userSessions:
          parsed.userSessions && typeof parsed.userSessions === "object"
            ? parsed.userSessions
            : {},
        adminSessions:
          parsed.adminSessions && typeof parsed.adminSessions === "object"
            ? parsed.adminSessions
            : {},
      };
      cachedStoreDir = currentDir;
      rebuildUserIndexes(cachedStore);
      if (needsSaveAfterMigration) {
        saveStore(cachedStore);
      }
      return cachedStore;
    } catch {
      // Fall back to fresh store if corrupted
    }
  }
  cachedStore = createInitialStore();
  cachedStoreDir = currentDir;
  rebuildUserIndexes(cachedStore);
  saveStore(cachedStore);
  return cachedStore;
}

function registerShutdownFlush(): void {
  if (shutdownHooksRegistered) return;
  shutdownHooksRegistered = true;
  const onExit = () => {
    flushStoreSync();
  };
  process.once("beforeExit", onExit);
  process.once("SIGINT", () => {
    onExit();
    process.exit(0);
  });
  process.once("SIGTERM", () => {
    onExit();
    process.exit(0);
  });
}

export function flushStoreSync(): void {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  if (!storeDirty || !cachedStore) return;
  storeDirty = false;
  storeVersion++;
  const activeDir = ensureDir();
  const storePath = path.join(activeDir, "store.json");
  const tmpPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(cachedStore), { mode: 0o600 });
  fs.renameSync(tmpPath, storePath);
}

export function saveStore(store: SynexServerStore): void {
  cachedStore = store;
  cachedStoreDir = resolveDataDir();
  rebuildUserIndexes(store);
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  storeDirty = false;
  storeVersion++;
  const activeDir = ensureDir();
  const storePath = path.join(activeDir, "store.json");
  const tmpPath = `${storePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store), { mode: 0o600 });
  fs.renameSync(tmpPath, storePath);
}

export function scheduleStoreSave(store: SynexServerStore): void {
  cachedStore = store;
  cachedStoreDir = resolveDataDir();
  ensureUserIndexes(store);
  storeDirty = true;
  storeVersion++;
  registerShutdownFlush();

  if (pendingSaveTimer) return;
  pendingSaveTimer = setTimeout(() => {
    pendingSaveTimer = null;
    if (!storeDirty || !cachedStore) return;
    const targetStore = cachedStore;
    const snapshotVersion = storeVersion;
    storeDirty = false;

    const runWrite = async () => {
      try {
        const activeDir = ensureDir();
        const storePath = path.join(activeDir, "store.json");
        const tmpPath = `${storePath}.${process.pid}.${snapshotVersion}.async.tmp`;
        await fs.promises.writeFile(tmpPath, JSON.stringify(targetStore), { mode: 0o600 });
        if (storeVersion !== snapshotVersion) {
          await fs.promises.unlink(tmpPath).catch(() => {});
          return;
        }
        await fs.promises.rename(tmpPath, storePath);
      } catch {
        // Non-fatal async persist error; next mutation or flush retries
      }
    };

    const prev = writeInFlight ?? Promise.resolve();
    writeInFlight = prev.then(runWrite, runWrite).finally(() => {
      if (writeInFlight) {
        // allow GC when idle
      }
    });
  }, 250);
  pendingSaveTimer.unref?.();
}

export function appendAuditLog(
  store: SynexServerStore,
  actorEmail: string,
  action: string,
  details: string
): void {
  if (!store.adminSettings.auditLogEnabled) return;
  store.auditLogs.unshift({
    id: crypto.randomUUID(),
    action,
    actorEmail,
    details,
    createdAt: Date.now(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs = store.auditLogs.slice(0, 200);
  }
}

export function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function recordServerUsage(params: {
  clientId?: string;
  userEmail?: string;
  messagesDelta?: number;
  imageAnalysesDelta?: number;
  voiceActionsDelta?: number;
  errorsDelta?: number;
}): void {
  const store = loadStore();
  const date = todayDateKey();
  const existing = store.dailyStats[date] ?? {
    date,
    messages: 0,
    imageAnalyses: 0,
    voiceActions: 0,
    errors: 0,
    activeUserIds: [],
  };

  existing.messages += params.messagesDelta ?? 0;
  existing.imageAnalyses += params.imageAnalysesDelta ?? 0;
  existing.voiceActions += params.voiceActionsDelta ?? 0;
  existing.errors += params.errorsDelta ?? 0;

  const cid = (params.clientId || "").trim().slice(0, 80);
  if (cid && !existing.activeUserIds.includes(cid)) {
    existing.activeUserIds.push(cid);
  }

  store.dailyStats[date] = existing;

  // Update matching registered user totals if known
  const emailLower = (params.userEmail || "").trim().toLowerCase();
  const matchedUser =
    (cid ? findUserById(store, cid) : undefined) ||
    (emailLower ? findUserByEmail(store, emailLower) : undefined);
  if (matchedUser) {
    matchedUser.lastActiveAt = Date.now();
    matchedUser.totalMessages += params.messagesDelta ?? 0;
    matchedUser.totalImageAnalyses += params.imageAnalysesDelta ?? 0;
    matchedUser.totalVoiceActions += params.voiceActionsDelta ?? 0;
  }

  scheduleStoreSave(store);
}

export function isUserSuspended(clientId?: string, userEmail?: string): boolean {
  const store = loadStore();
  const cid = (clientId || "").trim();
  const emailLower = (userEmail || "").trim().toLowerCase();
  const found =
    (cid ? findUserById(store, cid) : undefined) ||
    (emailLower ? findUserByEmail(store, emailLower) : undefined);
  return found?.status === "suspended";
}

export function sanitizeErrorSummary(raw: string): string {
  let cleaned = raw
    .replace(/(AIza[0-9A-Za-z_-]{10,}|gsk_[0-9A-Za-z_-]{10,}|sk-or-[0-9A-Za-z_-]{10,}|sk-[0-9A-Za-z_-]{10,}|cfat_[0-9A-Za-z_-]{10,})/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[0-9A-Za-z._-]+/gi, "Bearer [REDACTED]")
    .replace(/accounts\/[0-9A-Za-z_-]{16,64}\//gi, "accounts/[REDACTED_ACCOUNT]/")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");

  const cfAccount = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  const cfToken = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  const paymeSecret = (process.env.PAYME_SECRET_KEY || "").trim();
  if (cfAccount.length >= 12) {
    cleaned = cleaned.split(cfAccount).join("[REDACTED_ACCOUNT]");
  }
  if (cfToken.length >= 12) {
    cleaned = cleaned.split(cfToken).join("[REDACTED_KEY]");
  }
  if (paymeSecret.length >= 8) {
    cleaned = cleaned.split(paymeSecret).join("[REDACTED_PAYME_SECRET]");
  }

  return cleaned.replace(/\s+/g, " ").trim().slice(0, 180);
}

export function recordProviderError(entry: {
  provider: "gemini" | "groq" | "openrouter" | "cloudflare";
  operation: "chat" | "title" | "transcribe";
  category: string;
  statusCode: number;
  summary: string;
  switchedToBackup: boolean;
}): void {
  const store = loadStore();
  store.providerErrorLogs.unshift({
    id: crypto.randomUUID(),
    provider: entry.provider,
    operation: entry.operation,
    category: entry.category,
    statusCode: entry.statusCode,
    summary: sanitizeErrorSummary(entry.summary),
    switchedToBackup: entry.switchedToBackup,
    createdAt: Date.now(),
  });
  if (store.providerErrorLogs.length > 100) {
    store.providerErrorLogs = store.providerErrorLogs.slice(0, 100);
  }
  scheduleStoreSave(store);
}

export function applyProSubscriptionExpiryIfNeeded(user: RegisteredUserRecord): boolean {
  if (user.role === "admin") return false;
  if (
    user.tier === "pro" &&
    user.subscriptionStatus === "active" &&
    typeof user.subscriptionExpiresAt === "number" &&
    Date.now() >= user.subscriptionExpiresAt
  ) {
    user.tier = "free";
    user.subscriptionStatus = "none";
    user.subscriptionStartedAt = null;
    user.subscriptionExpiresAt = null;
    return true;
  }
  return false;
}

export function activateVerifiedProSubscription(
  user: RegisteredUserRecord,
  durationDays: number,
  now = Date.now()
): { startedAt: number; expiresAt: number } {
  const safeDays = Math.max(1, Math.round(durationDays || 30));
  const durationMs = safeDays * 86_400_000;
  if (user.role === "admin") {
    user.tier = "pro";
    user.subscriptionStatus = "active";
    return { startedAt: now, expiresAt: now + durationMs };
  }
  const hasExistingActiveWindow =
    user.tier === "pro" &&
    user.subscriptionStatus === "active" &&
    typeof user.subscriptionExpiresAt === "number" &&
    user.subscriptionExpiresAt > now;

  const startedAt =
    hasExistingActiveWindow && typeof user.subscriptionStartedAt === "number"
      ? user.subscriptionStartedAt
      : now;
  const baseExpiry = hasExistingActiveWindow ? (user.subscriptionExpiresAt as number) : now;
  const expiresAt = baseExpiry + durationMs;

  user.tier = "pro";
  user.subscriptionStatus = "active";
  user.subscriptionStartedAt = startedAt;
  user.subscriptionExpiresAt = expiresAt;
  user.tierLockedByAdmin = false;
  return { startedAt, expiresAt };
}

export function revokeVerifiedProSubscription(user: RegisteredUserRecord): void {
  if (user.role === "admin") return;
  user.tier = "free";
  user.subscriptionStatus = "revoked";
  user.subscriptionStartedAt = null;
  user.subscriptionExpiresAt = null;
  user.tierLockedByAdmin = false;
}

export function getEffectiveUserTier(user: RegisteredUserRecord): AccountTier {
  if (user.role === "admin") return "pro";
  if (user.tier === "pro" && user.subscriptionStatus === "active") {
    if (typeof user.subscriptionExpiresAt === "number" && Date.now() >= user.subscriptionExpiresAt) {
      return "free";
    }
    return "pro";
  }
  return "free";
}

export function getNextServerResetIso(now = new Date()): string {
  const nextMidnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0)
  );
  return nextMidnight.toISOString();
}

export function getUserDailyUsageEntry(
  user: RegisteredUserRecord,
  date = todayDateKey()
): UserDailyUsageRecord {
  const entry = user.dailyUsage?.[date];
  return {
    messages: entry?.messages ?? 0,
    imageAnalyses: entry?.imageAnalyses ?? 0,
    voiceActions: entry?.voiceActions ?? 0,
  };
}

export interface UserQuotaSnapshot {
  date: string;
  resetAt: string;
  tier: AccountTier;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStartedAt: number | null;
  subscriptionExpiresAt: number | null;
  isOwner: boolean;
  limits: TierLimitsConfig;
  used: UserDailyUsageRecord;
  remaining: {
    messages: number | null;
    imageAnalyses: number | null;
    voiceActions: number | null;
  };
}

export function buildUserQuotaSnapshot(
  user: RegisteredUserRecord,
  store: SynexServerStore,
  date = todayDateKey()
): UserQuotaSnapshot {
  const tier = getEffectiveUserTier(user);
  const limits = store.tierLimits[tier];
  const used = getUserDailyUsageEntry(user, date);
  const activeNonOwner = user.role !== "admin" && tier === "pro";
  return {
    date,
    resetAt: getNextServerResetIso(),
    tier,
    subscriptionStatus:
      user.role === "admin" ? "active" : tier === "pro" ? "active" : user.subscriptionStatus === "revoked" ? "revoked" : "none",
    subscriptionStartedAt: activeNonOwner ? (user.subscriptionStartedAt ?? null) : null,
    subscriptionExpiresAt: activeNonOwner ? (user.subscriptionExpiresAt ?? null) : null,
    isOwner: user.role === "admin",
    limits: { ...limits },
    used,
    remaining: {
      messages:
        limits.dailyMessages === null ? null : Math.max(0, limits.dailyMessages - used.messages),
      imageAnalyses:
        limits.dailyImageAnalyses === null
          ? null
          : Math.max(0, limits.dailyImageAnalyses - used.imageAnalyses),
      voiceActions:
        limits.dailyVoiceActions === null
          ? null
          : Math.max(0, limits.dailyVoiceActions - used.voiceActions),
    },
  };
}

export function getUserQuotaSnapshot(
  userId: string,
  date = todayDateKey()
): UserQuotaSnapshot | null {
  const store = loadStore();
  const user = findUserById(store, userId);
  if (!user) return null;
  if (applyProSubscriptionExpiryIfNeeded(user)) {
    scheduleStoreSave(store);
  }
  return buildUserQuotaSnapshot(user, store, date);
}

export interface ConsumeQuotaResult {
  allowed: boolean;
  statusCode: number;
  code?: "SUSPENDED" | "AUTH_INVALID" | "DAILY_LIMIT_REACHED" | "IMAGE_COUNT_EXCEEDED";
  limitType?: "messages" | "imageAnalyses" | "voiceActions" | "imagesPerMessage";
  used?: number;
  limit?: number;
  resetAt?: string;
  error?: string;
  quota?: UserQuotaSnapshot;
}

export function checkAndConsumeUserQuota(
  userId: string,
  opts: {
    messages?: number;
    imageAnalyses?: number;
    voiceActions?: number;
    imageCountInMessage?: number;
    dateOverride?: string;
  }
): ConsumeQuotaResult {
  const store = loadStore();
  const user = findUserById(store, userId);
  if (!user) {
    return {
      allowed: false,
      statusCode: 401,
      code: "AUTH_INVALID",
      error: "User account not found. Please sign in again.",
    };
  }
  if (user.status === "suspended") {
    return {
      allowed: false,
      statusCode: 403,
      code: "SUSPENDED",
      error: "Your account has been suspended by an administrator.",
    };
  }

  const expiredNow = applyProSubscriptionExpiryIfNeeded(user);
  if (expiredNow) {
    scheduleStoreSave(store);
  }

  const date = opts.dateOverride || todayDateKey();
  const resetAt = getNextServerResetIso();
  const tier = getEffectiveUserTier(user);
  const limits = store.tierLimits[tier];
  const current = getUserDailyUsageEntry(user, date);

  const msgDelta = Math.max(0, opts.messages ?? 0);
  const imgDelta = Math.max(0, opts.imageAnalyses ?? 0);
  const voiceDelta = Math.max(0, opts.voiceActions ?? 0);
  const imgCount = Math.max(0, opts.imageCountInMessage ?? 0);

  if (imgCount > limits.maxImagesPerMessage) {
    return {
      allowed: false,
      statusCode: 400,
      code: "IMAGE_COUNT_EXCEEDED",
      limitType: "imagesPerMessage",
      used: imgCount,
      limit: limits.maxImagesPerMessage,
      resetAt,
      error: `${tier.toUpperCase()} plan supports up to ${limits.maxImagesPerMessage} image(s) per message.`,
      quota: buildUserQuotaSnapshot(user, store, date),
    };
  }

  if (
    msgDelta > 0 &&
    limits.dailyMessages !== null &&
    current.messages + msgDelta > limits.dailyMessages
  ) {
    return {
      allowed: false,
      statusCode: 429,
      code: "DAILY_LIMIT_REACHED",
      limitType: "messages",
      used: current.messages,
      limit: limits.dailyMessages,
      resetAt,
      error: `Daily message limit reached (${current.messages}/${limits.dailyMessages} on ${tier.toUpperCase()} plan).`,
      quota: buildUserQuotaSnapshot(user, store, date),
    };
  }

  if (
    imgDelta > 0 &&
    limits.dailyImageAnalyses !== null &&
    current.imageAnalyses + imgDelta > limits.dailyImageAnalyses
  ) {
    return {
      allowed: false,
      statusCode: 429,
      code: "DAILY_LIMIT_REACHED",
      limitType: "imageAnalyses",
      used: current.imageAnalyses,
      limit: limits.dailyImageAnalyses,
      resetAt,
      error: `Daily image analysis limit reached (${current.imageAnalyses}/${limits.dailyImageAnalyses} on ${tier.toUpperCase()} plan).`,
      quota: buildUserQuotaSnapshot(user, store, date),
    };
  }

  if (
    voiceDelta > 0 &&
    limits.dailyVoiceActions !== null &&
    current.voiceActions + voiceDelta > limits.dailyVoiceActions
  ) {
    return {
      allowed: false,
      statusCode: 429,
      code: "DAILY_LIMIT_REACHED",
      limitType: "voiceActions",
      used: current.voiceActions,
      limit: limits.dailyVoiceActions,
      resetAt,
      error: `Daily voice usage limit reached (${current.voiceActions}/${limits.dailyVoiceActions} on ${tier.toUpperCase()} plan).`,
      quota: buildUserQuotaSnapshot(user, store, date),
    };
  }

  if (!user.dailyUsage) user.dailyUsage = {};
  user.dailyUsage[date] = {
    messages: current.messages + msgDelta,
    imageAnalyses: current.imageAnalyses + imgDelta,
    voiceActions: current.voiceActions + voiceDelta,
  };

  // Prune per-user usage history older than 40 dates to keep store lean
  const dateKeys = Object.keys(user.dailyUsage).sort();
  if (dateKeys.length > 40) {
    for (const staleKey of dateKeys.slice(0, dateKeys.length - 40)) {
      delete user.dailyUsage[staleKey];
    }
  }

  user.lastActiveAt = Date.now();
  user.totalMessages += msgDelta;
  user.totalImageAnalyses += imgDelta;
  user.totalVoiceActions += voiceDelta;

  const dayStat = store.dailyStats[date] ?? {
    date,
    messages: 0,
    imageAnalyses: 0,
    voiceActions: 0,
    errors: 0,
    activeUserIds: [],
  };
  dayStat.messages += msgDelta;
  dayStat.imageAnalyses += imgDelta;
  dayStat.voiceActions += voiceDelta;
  if (!dayStat.activeUserIds.includes(user.id)) {
    dayStat.activeUserIds.push(user.id);
  }
  store.dailyStats[date] = dayStat;

  scheduleStoreSave(store);

  return {
    allowed: true,
    statusCode: 200,
    quota: buildUserQuotaSnapshot(user, store, date),
  };
}

export function refundUserQuota(
  userId: string,
  opts: { messages?: number; imageAnalyses?: number; voiceActions?: number; dateOverride?: string }
): void {
  const store = loadStore();
  const user = findUserById(store, userId);
  if (!user) return;
  const date = opts.dateOverride || todayDateKey();
  const entry = user.dailyUsage?.[date];
  if (entry) {
    entry.messages = Math.max(0, entry.messages - (opts.messages ?? 0));
    entry.imageAnalyses = Math.max(0, entry.imageAnalyses - (opts.imageAnalyses ?? 0));
    entry.voiceActions = Math.max(0, entry.voiceActions - (opts.voiceActions ?? 0));
  }
  user.totalMessages = Math.max(0, user.totalMessages - (opts.messages ?? 0));
  user.totalImageAnalyses = Math.max(0, user.totalImageAnalyses - (opts.imageAnalyses ?? 0));
  user.totalVoiceActions = Math.max(0, user.totalVoiceActions - (opts.voiceActions ?? 0));

  const dayStat = store.dailyStats[date];
  if (dayStat) {
    dayStat.messages = Math.max(0, dayStat.messages - (opts.messages ?? 0));
    dayStat.imageAnalyses = Math.max(0, dayStat.imageAnalyses - (opts.imageAnalyses ?? 0));
    dayStat.voiceActions = Math.max(0, dayStat.voiceActions - (opts.voiceActions ?? 0));
  }
  scheduleStoreSave(store);
}

export function sanitizeUserForClient(
  user: RegisteredUserRecord,
  date = todayDateKey()
): Omit<RegisteredUserRecord, "passwordHash" | "passwordSalt" | "dailyUsage"> & {
  todayUsage: UserDailyUsageRecord;
  isOwner: boolean;
} {
  const effectiveTier = getEffectiveUserTier(user);
  const activeNonOwner = user.role !== "admin" && effectiveTier === "pro";
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    tier: effectiveTier,
    subscriptionStatus:
      user.role === "admin" ? "active" : effectiveTier === "pro" ? "active" : user.subscriptionStatus === "revoked" ? "revoked" : "none",
    subscriptionStartedAt: activeNonOwner ? (user.subscriptionStartedAt ?? null) : null,
    subscriptionExpiresAt: activeNonOwner ? (user.subscriptionExpiresAt ?? null) : null,
    status: user.status,
    createdAt: user.createdAt,
    lastActiveAt: user.lastActiveAt,
    totalMessages: user.totalMessages,
    totalImageAnalyses: user.totalImageAnalyses,
    totalVoiceActions: user.totalVoiceActions,
    tierLockedByAdmin: user.tierLockedByAdmin,
    todayUsage: getUserDailyUsageEntry(user, date),
    isOwner: user.role === "admin",
  };
}


