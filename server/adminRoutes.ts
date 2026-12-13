import crypto from "crypto";
import express, { type Express } from "express";
import {
  ALLOWED_CLOUDFLARE_CHAT_MODELS,
  ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS,
  ALLOWED_CLOUDFLARE_VISION_MODELS,
  ALLOWED_GROQ_CHAT_MODELS,
  ALLOWED_GROQ_TRANSCRIPTION_MODELS,
  ALLOWED_GROQ_VISION_MODELS,
  ALLOWED_MODELS,
  ALLOWED_OPENROUTER_CHAT_MODELS,
  ALLOWED_OPENROUTER_VISION_MODELS,
  appendAuditLog,
  buildUserQuotaSnapshot,
  checkAndConsumeUserQuota,
  findUserByEmail,
  findUserById,
  loadStore,
  sanitizeUserForClient,
  saveStore,
  scheduleStoreSave,
  todayDateKey,
  type AccountTier,
  type PaymentRecord,
  type SubscriptionStatus,
  type TierLimitsConfig,
  type UserStatus,
} from "./adminStore";
import {
  checkAdminAuthRateLimit,
  createPersistedAdminSession,
  extractAdminAuthFromRequest,
  hashPasswordWithSalt,
  isEnvPasscodeConfigured,
  requireAdminAuth,
  revokePersistedAdminSession,
  verifyEnvPasscode,
  verifyPasswordAgainstHash,
  type AdminAuthenticatedRequest,
} from "./adminAuth";
import {
  createPersistedUserSession,
  extractUserAuthFromRequest,
  requireUserAuth,
  revokeAllSessionsForUser,
  revokePersistedUserSession,
  USER_SESSION_TTL_SECONDS,
  type UserAuthenticatedRequest,
} from "./userAuth";
import {
  ADMIN_SESSION_COOKIE,
  buildClearSessionCookie,
  buildSessionCookie,
  parseCookies,
  USER_SESSION_COOKIE,
  verifyCookieMutationCsrf,
} from "./cookies";
import {
  getGroqKeyFingerprint,
  isGroqConfigured,
  testGroqConnection,
  testGroqFailover,
} from "./groqProvider";
import {
  getOpenRouterKeyFingerprint,
  isOpenRouterConfigured,
  testOpenRouterConnection,
} from "./openrouterProvider";
import {
  getCloudflareCredentialsFingerprint,
  getCloudflareCredentialsStatus,
  testCloudflareConnection,
  testCloudflareFailover,
} from "./cloudflareProvider";
import { getPaymeGatewayConfig } from "./paymeProvider";

function sanitizeLimitValue(val: unknown, min = 0, max = 100000): number | null {
  if (val === null || val === "" || val === undefined) return null;
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizePositiveInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function registerAdminAndPublicRoutes(app: Express): void {
  // Public safe runtime config for SYNEX AI users (NEVER includes secrets, hashes, or user data)
  app.get("/api/config/public", (_req, res) => {
    const store = loadStore();
    res.json({
      tierLimits: store.tierLimits,
      pricing: store.pricing,
      features: {
        ttsEnabled: store.aiConfig.ttsEnabled,
        voiceChatEnabled: store.aiConfig.voiceChatEnabled,
      },
      activeModelLabel: store.aiConfig.chatModel,
      maintenanceMode: store.adminSettings.maintenanceMode,
      maintenanceMessage: store.adminSettings.maintenanceMessage,
      allowNewUsers: store.adminSettings.allowNewUsers,
    });
  });

  // ---------------------------------------------------------------------------
  // User Authentication & Server-Backed Per-User Quota APIs
  // ---------------------------------------------------------------------------
  app.post("/api/auth/register", (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkAdminAuthRateLimit(`register:${ip}`, 12)) {
      res.status(429).json({ error: "Too many registration attempts. Please try again later." });
      return;
    }

    const store = loadStore();
    if (!store.adminSettings.allowNewUsers) {
      res.status(403).json({ error: "New user registrations are currently paused by the administrator." });
      return;
    }

    const { name, email, password } = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };

    const cleanName = typeof name === "string" ? name.trim().slice(0, 80) : "";
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase().slice(0, 120) : "";
    const cleanPassword = typeof password === "string" ? password : "";

    if (!cleanName || cleanName.length < 2) {
      res.status(400).json({ error: "Please enter your display name (at least 2 characters)." });
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: "Please enter a valid email address." });
      return;
    }
    if (cleanPassword.length < 6) {
      res.status(400).json({ error: "Password must be at least 6 characters long." });
      return;
    }

    if (cleanEmail === store.ownerEmail.toLowerCase()) {
      res.status(403).json({
        error: "This email belongs to the platform owner. Please use Sign In instead.",
      });
      return;
    }

    const existing = findUserByEmail(store, cleanEmail);
    if (existing && existing.passwordHash) {
      res.status(409).json({ error: "An account with this email already exists. Please sign in." });
      return;
    }

    const { hash, salt } = hashPasswordWithSalt(cleanPassword);
    const now = Date.now();

    let user = existing;
    if (!user) {
      user = {
        id: `usr_${crypto.randomUUID()}`,
        name: cleanName,
        email: cleanEmail,
        role: "user",
        tier: "free",
        subscriptionStatus: "none",
        status: "active",
        createdAt: now,
        lastActiveAt: now,
        totalMessages: 0,
        totalImageAnalyses: 0,
        totalVoiceActions: 0,
        passwordHash: hash,
        passwordSalt: salt,
        dailyUsage: {},
      };
      store.users.unshift(user);
    } else {
      if (user.status === "suspended") {
        res.status(403).json({ error: "Your account has been suspended by an administrator." });
        return;
      }
      user.name = cleanName || user.name;
      user.passwordHash = hash;
      user.passwordSalt = salt;
      user.lastActiveAt = now;
    }

    saveStore(store);
    const session = createPersistedUserSession({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.setHeader(
      "Set-Cookie",
      buildSessionCookie(req, USER_SESSION_COOKIE, session.rawToken, USER_SESSION_TTL_SECONDS)
    );
    res.status(201).json({
      authenticated: true,
      expiresAt: session.expiresAt,
      adminAuthenticated: false,
      user: sanitizeUserForClient(user),
      quota: buildUserQuotaSnapshot(user, store),
    });
  });

  app.post("/api/auth/login", (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkAdminAuthRateLimit(`user-login:${ip}`, 15)) {
      res.status(429).json({ error: "Too many sign-in attempts. Please try again later." });
      return;
    }

    const store = loadStore();
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    const cleanPassword = typeof password === "string" ? password : "";

    if (!cleanEmail || !cleanPassword) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    // Owner account verification: accepts ADMIN_PASSCODE, stored adminCredential, or owner passwordHash
    if (cleanEmail === store.ownerEmail.toLowerCase()) {
      let ownerVerified = false;
      let verifiedWithAdminSecret = false;
      if (isEnvPasscodeConfigured() && verifyEnvPasscode(cleanPassword)) {
        ownerVerified = true;
        verifiedWithAdminSecret = true;
      } else if (
        store.adminCredential &&
        verifyPasswordAgainstHash(
          cleanPassword,
          store.adminCredential.hash,
          store.adminCredential.salt
        )
      ) {
        ownerVerified = true;
        verifiedWithAdminSecret = true;
      } else {
        const ownerRec = store.users.find((u) => u.role === "admin");
        if (
          ownerRec?.passwordHash &&
          ownerRec.passwordSalt &&
          verifyPasswordAgainstHash(cleanPassword, ownerRec.passwordHash, ownerRec.passwordSalt)
        ) {
          ownerVerified = true;
        }
      }

      if (!ownerVerified) {
        res.status(401).json({ error: "Invalid email or password." });
        return;
      }

      const ownerUser = store.users.find((u) => u.role === "admin");
      if (!ownerUser) {
        res.status(500).json({ error: "Owner account configuration missing." });
        return;
      }
      ownerUser.lastActiveAt = Date.now();
      scheduleStoreSave(store);

      const session = createPersistedUserSession({
        userId: ownerUser.id,
        email: ownerUser.email,
        role: "admin",
      });
      const adminSess = verifiedWithAdminSecret
        ? createPersistedAdminSession(ownerUser.email, store.adminSettings.sessionTtlMinutes)
        : null;
      const cookiesToSet = [
        buildSessionCookie(req, USER_SESSION_COOKIE, session.rawToken, USER_SESSION_TTL_SECONDS),
      ];
      if (adminSess) {
        cookiesToSet.push(
          buildSessionCookie(req, ADMIN_SESSION_COOKIE, adminSess.rawToken, adminSess.ttlSeconds)
        );
      }
      res.setHeader("Set-Cookie", cookiesToSet);
      res.json({
        authenticated: true,
        expiresAt: session.expiresAt,
        adminAuthenticated: Boolean(adminSess),
        user: sanitizeUserForClient(ownerUser),
        quota: buildUserQuotaSnapshot(ownerUser, store),
      });
      return;
    }

    const user = findUserByEmail(store, cleanEmail);
    if (!user || !user.passwordHash || !user.passwordSalt) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    if (!verifyPasswordAgainstHash(cleanPassword, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    if (user.status === "suspended") {
      res.status(403).json({ error: "Your account has been suspended by an administrator." });
      return;
    }

    user.lastActiveAt = Date.now();
    scheduleStoreSave(store);

    const session = createPersistedUserSession({
      userId: user.id,
      email: user.email,
      role: user.role,
    });

    res.setHeader(
      "Set-Cookie",
      buildSessionCookie(req, USER_SESSION_COOKIE, session.rawToken, USER_SESSION_TTL_SECONDS)
    );
    res.json({
      authenticated: true,
      expiresAt: session.expiresAt,
      adminAuthenticated: false,
      user: sanitizeUserForClient(user),
      quota: buildUserQuotaSnapshot(user, store),
    });
  });

  // Restore existing persistent session silently without requiring re-login
  app.get("/api/auth/session", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const { payload } = extractUserAuthFromRequest(req, true);
    if (!payload) {
      res.json({
        authenticated: false,
        adminAuthenticated: false,
        user: null,
        quota: null,
      });
      return;
    }
    const store = loadStore();
    const user = findUserById(store, payload.sub);
    if (!user || user.status === "suspended") {
      res.setHeader("Set-Cookie", [
        buildClearSessionCookie(req, USER_SESSION_COOKIE),
        buildClearSessionCookie(req, ADMIN_SESSION_COOKIE),
      ]);
      res.json({
        authenticated: false,
        adminAuthenticated: false,
        user: null,
        quota: null,
      });
      return;
    }
    const adminAuth = extractAdminAuthFromRequest(req);
    res.json({
      authenticated: true,
      expiresAt: payload.exp,
      adminAuthenticated: Boolean(adminAuth.payload),
      user: sanitizeUserForClient(user),
      quota: buildUserQuotaSnapshot(user, store),
    });
  });

  // Explicit logout revoking server-side session and clearing HttpOnly cookies
  app.post("/api/auth/logout", (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    if ((cookies[USER_SESSION_COOKIE] || cookies[ADMIN_SESSION_COOKIE]) && !verifyCookieMutationCsrf(req)) {
      res.status(403).json({ error: "Cross-site request blocked." });
      return;
    }
    if (cookies[USER_SESSION_COOKIE]) {
      revokePersistedUserSession(cookies[USER_SESSION_COOKIE]);
    }
    if (cookies[ADMIN_SESSION_COOKIE]) {
      revokePersistedAdminSession(cookies[ADMIN_SESSION_COOKIE]);
    }
    res.setHeader("Set-Cookie", [
      buildClearSessionCookie(req, USER_SESSION_COOKIE),
      buildClearSessionCookie(req, ADMIN_SESSION_COOKIE),
    ]);
    res.json({ ok: true });
  });

  app.get("/api/auth/me", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    const store = loadStore();
    const user = findUserById(store, req.userSession!.sub);
    if (!user) {
      res.status(401).json({ error: "User session no longer exists." });
      return;
    }
    if (user.status === "suspended") {
      res.status(403).json({ error: "Your account has been suspended by an administrator." });
      return;
    }
    res.json({
      user: sanitizeUserForClient(user),
      quota: buildUserQuotaSnapshot(user, store),
    });
  });

  app.patch("/api/auth/profile", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    const store = loadStore();
    const user = findUserById(store, req.userSession!.sub);
    if (!user) {
      res.status(401).json({ error: "User session not found." });
      return;
    }
    const { name } = req.body as { name?: string };
    if (typeof name === "string" && name.trim().length >= 2) {
      user.name = name.trim().slice(0, 80);
      saveStore(store);
    }
    res.json({
      user: sanitizeUserForClient(user),
      quota: buildUserQuotaSnapshot(user, store),
    });
  });

  // Backend-enforced quota consumption for browser-only voice actions (TTS/STT)
  app.post("/api/quota/voice", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    const check = checkAndConsumeUserQuota(req.userSession!.sub, { voiceActions: 1 });
    if (!check.allowed) {
      res.status(check.statusCode).json({
        error: check.error,
        code: check.code,
        limitType: check.limitType,
        used: check.used,
        limit: check.limit,
        resetAt: check.resetAt,
        quota: check.quota,
      });
      return;
    }
    res.json({ ok: true, quota: check.quota });
  });

  // Legacy passive sync endpoint (read-only tier reflection; never grants PRO from client state)
  app.post("/api/users/sync", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    const store = loadStore();
    const user = findUserById(store, req.userSession!.sub);
    if (!user) {
      res.status(401).json({ error: "User not found." });
      return;
    }
    user.lastActiveAt = Date.now();
    scheduleStoreSave(store);
    res.json({
      user: sanitizeUserForClient(user),
      quota: buildUserQuotaSnapshot(user, store),
    });
  });

  // Admin auth status (reveals only whether initial setup is needed and whether current cookie session is active)
  app.get("/api/admin/auth/status", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const store = loadStore();
    const envConfigured = isEnvPasscodeConfigured();
    const hasClaimedHash = Boolean(store.adminCredential?.hash);
    const adminAuth = extractAdminAuthFromRequest(req);
    res.json({
      configured: envConfigured || hasClaimedHash,
      needsSetup: !envConfigured && !hasClaimedHash,
      envPasscodeActive: envConfigured,
      authenticated: Boolean(adminAuth.payload),
      adminEmail: adminAuth.payload ? adminAuth.payload.email : null,
    });
  });

  // One-time bootstrap claim when ADMIN_PASSCODE env var is unset and no credential exists yet
  app.post("/api/admin/auth/claim", (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkAdminAuthRateLimit(`claim:${ip}`, 8)) {
      res.status(429).json({ error: "Too many attempts. Please wait before trying again." });
      return;
    }

    const store = loadStore();
    if (isEnvPasscodeConfigured() || store.adminCredential) {
      res.status(409).json({ error: "Admin password is already configured. Please sign in." });
      return;
    }

    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPassword = typeof password === "string" ? password : "";

    if (!cleanEmail || cleanEmail !== store.ownerEmail.toLowerCase()) {
      res.status(403).json({ error: "Only the verified owner email can claim admin access." });
      return;
    }

    if (cleanPassword.length < 8) {
      res.status(400).json({ error: "Admin password must be at least 8 characters long." });
      return;
    }

    const { hash, salt } = hashPasswordWithSalt(cleanPassword);
    store.adminCredential = {
      hash,
      salt,
      claimedAt: Date.now(),
    };
    appendAuditLog(store, store.ownerEmail, "ADMIN_CLAIMED", "Owner claimed initial admin credentials.");
    saveStore(store);

    const session = createPersistedAdminSession(store.ownerEmail, store.adminSettings.sessionTtlMinutes);
    res.setHeader(
      "Set-Cookie",
      buildSessionCookie(req, ADMIN_SESSION_COOKIE, session.rawToken, session.ttlSeconds)
    );
    res.json({
      authenticated: true,
      expiresAt: session.expiresAt,
      admin: {
        email: store.ownerEmail,
        name: "SYNEX Owner",
        role: "admin",
      },
    });
  });

  // Server-verified owner/admin sign-in
  app.post("/api/admin/auth/login", (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    if (!checkAdminAuthRateLimit(`login:${ip}`, 10)) {
      res.status(429).json({ error: "Too many sign-in attempts. Please try again later." });
      return;
    }

    const store = loadStore();
    const { email, password } = req.body as { email?: string; password?: string };
    const cleanEmail = (email || "").trim().toLowerCase();
    const cleanPassword = typeof password === "string" ? password : "";

    if (!cleanEmail || !cleanPassword) {
      res.status(400).json({ error: "Owner email and password are required." });
      return;
    }

    if (cleanEmail !== store.ownerEmail.toLowerCase()) {
      res.status(401).json({ error: "Invalid owner credentials." });
      return;
    }

    const envConfigured = isEnvPasscodeConfigured();
    let verified = false;
    if (envConfigured) {
      verified = verifyEnvPasscode(cleanPassword);
    } else if (store.adminCredential) {
      verified = verifyPasswordAgainstHash(
        cleanPassword,
        store.adminCredential.hash,
        store.adminCredential.salt
      );
    } else {
      res.status(409).json({ error: "Admin access has not been initialized yet." });
      return;
    }

    if (!verified) {
      res.status(401).json({ error: "Invalid owner credentials." });
      return;
    }

    appendAuditLog(store, store.ownerEmail, "ADMIN_LOGIN", "Verified owner signed into Admin Dashboard.");
    saveStore(store);

    const session = createPersistedAdminSession(store.ownerEmail, store.adminSettings.sessionTtlMinutes);
    res.setHeader(
      "Set-Cookie",
      buildSessionCookie(req, ADMIN_SESSION_COOKIE, session.rawToken, session.ttlSeconds)
    );
    res.json({
      authenticated: true,
      expiresAt: session.expiresAt,
      admin: {
        email: store.ownerEmail,
        name: "SYNEX Owner",
        role: "admin",
      },
    });
  });

  app.post("/api/admin/auth/logout", (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[ADMIN_SESSION_COOKIE] && !verifyCookieMutationCsrf(req)) {
      res.status(403).json({ error: "Cross-site request blocked." });
      return;
    }
    if (cookies[ADMIN_SESSION_COOKIE]) {
      revokePersistedAdminSession(cookies[ADMIN_SESSION_COOKIE]);
    }
    res.setHeader("Set-Cookie", buildClearSessionCookie(req, ADMIN_SESSION_COOKIE));
    res.json({ ok: true });
  });

  // All /api/admin/* routes below require a valid verified admin Bearer token
  const adminRouter = express.Router();
  adminRouter.use(requireAdminAuth);

  adminRouter.get("/me", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    res.json({
      admin: {
        email: req.adminSession!.email,
        role: req.adminSession!.role,
        expiresAt: req.adminSession!.exp,
      },
      envPasscodeActive: isEnvPasscodeConfigured(),
      geminiConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
      ownerEmail: store.ownerEmail,
    });
  });

  adminRouter.get("/overview", (_req, res) => {
    const store = loadStore();
    const totalUsers = store.users.length;
    const activeUsers = store.users.filter((u) => u.status === "active");
    const activeFreeSubscribers = activeUsers.filter((u) => u.tier === "free").length;
    const activeProSubscribers = activeUsers.filter((u) => u.tier === "pro").length;
    const suspendedUsers = store.users.filter((u) => u.status === "suspended").length;

    const completedPayments = store.payments.filter(
      (p) => p.status === "completed" && p.mode !== "test" && p.method !== "payme_test"
    );
    const refundedPayments = store.payments.filter(
      (p) => p.status === "refunded" && p.mode !== "test" && p.method !== "payme_test"
    );
    const testPaymentsCount = store.payments.filter(
      (p) => p.mode === "test" || p.method === "payme_test"
    ).length;
    const testOrdersCount = store.checkoutOrders.filter((o) => o.mode === "test").length;
    const totalRevenue = completedPayments.reduce((sum, p) => sum + p.amount, 0);

    const dailyStatsList = Object.values(store.dailyStats)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-30)
      .map((entry) => ({
        date: entry.date,
        messages: entry.messages,
        imageAnalyses: entry.imageAnalyses,
        voiceActions: entry.voiceActions,
        errors: entry.errors,
        activeUsers: entry.activeUserIds.length,
      }));

    const totalsUsage = dailyStatsList.reduce(
      (acc, d) => ({
        messages: acc.messages + d.messages,
        imageAnalyses: acc.imageAnalyses + d.imageAnalyses,
        voiceActions: acc.voiceActions + d.voiceActions,
        errors: acc.errors + d.errors,
      }),
      { messages: 0, imageAnalyses: 0, voiceActions: 0, errors: 0 }
    );

    const currentGroqFingerprint = getGroqKeyFingerprint();
    const validGroqHealth =
      store.lastGroqStatus &&
      currentGroqFingerprint &&
      store.lastGroqStatus.keyFingerprint === currentGroqFingerprint
        ? {
            ok: store.lastGroqStatus.ok,
            configured: store.lastGroqStatus.configured,
            status: store.lastGroqStatus.status,
            selectedChatModel: store.lastGroqStatus.selectedChatModel,
            httpStatusCode: store.lastGroqStatus.httpStatusCode,
            errorCode: store.lastGroqStatus.errorCode,
            testReplyPreview: store.lastGroqStatus.testReplyPreview,
            latencyMs: store.lastGroqStatus.latencyMs,
            availableModelsCount: store.lastGroqStatus.availableModelsCount,
            availableModels: store.lastGroqStatus.availableModels,
            chatModelAvailable: store.lastGroqStatus.chatModelAvailable,
            visionModelAvailable: store.lastGroqStatus.visionModelAvailable,
            transcriptionModelAvailable: store.lastGroqStatus.transcriptionModelAvailable,
            checkedAt: store.lastGroqStatus.checkedAt,
            message: store.lastGroqStatus.message,
          }
        : null;

    const currentOpenRouterFingerprint = getOpenRouterKeyFingerprint();
    const validOpenRouterHealth =
      store.lastOpenRouterStatus &&
      currentOpenRouterFingerprint &&
      store.lastOpenRouterStatus.keyFingerprint === currentOpenRouterFingerprint
        ? {
            ok: store.lastOpenRouterStatus.ok,
            configured: store.lastOpenRouterStatus.configured,
            status: store.lastOpenRouterStatus.status,
            selectedChatModel: store.lastOpenRouterStatus.selectedChatModel,
            httpStatusCode: store.lastOpenRouterStatus.httpStatusCode,
            errorCode: store.lastOpenRouterStatus.errorCode,
            testReplyPreview: store.lastOpenRouterStatus.testReplyPreview,
            latencyMs: store.lastOpenRouterStatus.latencyMs,
            availableModelsCount: store.lastOpenRouterStatus.availableModelsCount,
            availableModels: store.lastOpenRouterStatus.availableModels,
            chatModelAvailable: store.lastOpenRouterStatus.chatModelAvailable,
            visionModelAvailable: store.lastOpenRouterStatus.visionModelAvailable,
            checkedAt: store.lastOpenRouterStatus.checkedAt,
            message: store.lastOpenRouterStatus.message,
          }
        : null;

    const currentCloudflareFingerprint = getCloudflareCredentialsFingerprint();
    const validCloudflareHealth =
      store.lastCloudflareStatus &&
      currentCloudflareFingerprint &&
      store.lastCloudflareStatus.credentialsFingerprint === currentCloudflareFingerprint
        ? {
            ok: store.lastCloudflareStatus.ok,
            configured: store.lastCloudflareStatus.configured,
            status: store.lastCloudflareStatus.status,
            selectedChatModel: store.lastCloudflareStatus.selectedChatModel,
            httpStatusCode: store.lastCloudflareStatus.httpStatusCode,
            errorCode: store.lastCloudflareStatus.errorCode,
            testReplyPreview: store.lastCloudflareStatus.testReplyPreview,
            latencyMs: store.lastCloudflareStatus.latencyMs,
            availableModelsCount: store.lastCloudflareStatus.availableModelsCount,
            chatModelAvailable: store.lastCloudflareStatus.chatModelAvailable,
            visionModelAvailable: store.lastCloudflareStatus.visionModelAvailable,
            transcriptionModelAvailable: store.lastCloudflareStatus.transcriptionModelAvailable,
            checkedAt: store.lastCloudflareStatus.checkedAt,
            message: store.lastCloudflareStatus.message,
          }
        : null;

    res.json({
      summary: {
        totalUsers,
        activeFreeSubscribers,
        activeProSubscribers,
        suspendedUsers,
        totalRevenue,
        completedPaymentsCount: completedPayments.length,
        refundedPaymentsCount: refundedPayments.length,
        testPaymentsCount,
        testOrdersCount,
        totalsUsage,
      },
      dailyStats: dailyStatsList,
      tierLimits: store.tierLimits,
      pricing: store.pricing,
      aiConfig: store.aiConfig,
      adminSettings: store.adminSettings,
      auditLogs: store.auditLogs.slice(0, 50),
      providerErrorLogs: store.providerErrorLogs.slice(0, 50),
      groqHealth: validGroqHealth,
      openrouterHealth: validOpenRouterHealth,
      cloudflareHealth: validCloudflareHealth,
      securityStatus: {
        envPasscodeActive: isEnvPasscodeConfigured(),
        geminiKeyConfigured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
        groqKeyConfigured: isGroqConfigured(),
        openrouterKeyConfigured: isOpenRouterConfigured(),
        cloudflareConfigured: getCloudflareCredentialsStatus().configured,
        cloudflareAccountIdConfigured: getCloudflareCredentialsStatus().accountIdConfigured,
        cloudflareApiTokenConfigured: getCloudflareCredentialsStatus().apiTokenConfigured,
        paymeConfigured: getPaymeGatewayConfig().paymeConfigured,
        paymeMerchantIdConfigured: getPaymeGatewayConfig().merchantIdConfigured,
        paymeSecretKeyConfigured: getPaymeGatewayConfig().secretKeyConfigured,
        paymentSetupStatus: getPaymeGatewayConfig().paymentSetupStatus,
        paymentMode: getPaymeGatewayConfig().paymentMode,
        ownerEmail: store.ownerEmail,
      },
    });
  });

  // Users management
  adminRouter.get("/users", (req, res) => {
    const store = loadStore();
    const today = todayDateKey();
    const q = String(req.query.q || "").trim().toLowerCase();
    const tierFilter = String(req.query.tier || "all");
    const statusFilter = String(req.query.status || "all");

    const filtered = store.users
      .map((u) => sanitizeUserForClient(u, today))
      .filter((u) => {
        if (tierFilter !== "all" && u.tier !== tierFilter) return false;
        if (statusFilter !== "all" && u.status !== statusFilter) return false;
        if (q) {
          return (
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.id.toLowerCase().includes(q)
          );
        }
        return true;
      });

    res.json({ users: filtered });
  });

  adminRouter.post("/users", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const { name, email, tier = "free", status = "active" } = req.body as {
      name?: string;
      email?: string;
      tier?: AccountTier;
      status?: UserStatus;
    };

    const cleanName = (name || "").trim().slice(0, 80);
    const cleanEmail = (email || "").trim().toLowerCase().slice(0, 120);
    if (!cleanName || !cleanEmail || !cleanEmail.includes("@")) {
      res.status(400).json({ error: "Valid user name and email are required." });
      return;
    }

    if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({ error: "A user with this email already exists." });
      return;
    }

    const now = Date.now();
    const assignedTier: AccountTier = tier === "pro" ? "pro" : "free";
    const durationDays = Math.max(1, store.pricing.proDurationDays || 30);
    const created = {
      id: `usr_${crypto.randomUUID()}`,
      name: cleanName,
      email: cleanEmail,
      role: "user" as const,
      tier: assignedTier,
      subscriptionStatus: (assignedTier === "pro" ? "active" : "none") as SubscriptionStatus,
      subscriptionStartedAt: assignedTier === "pro" ? now : null,
      subscriptionExpiresAt: assignedTier === "pro" ? now + durationDays * 86_400_000 : null,
      status: (status === "suspended" ? "suspended" : "active") as UserStatus,
      createdAt: now,
      lastActiveAt: now,
      totalMessages: 0,
      totalImageAnalyses: 0,
      totalVoiceActions: 0,
      tierLockedByAdmin: true,
      dailyUsage: {},
    };

    store.users.unshift(created);
    appendAuditLog(
      store,
      req.adminSession!.email,
      "USER_CREATED",
      `Registered ${cleanEmail} (${created.tier.toUpperCase()}, ${created.status}).`
    );
    saveStore(store);
    res.status(201).json({ user: sanitizeUserForClient(created) });
  });

  adminRouter.patch("/users/:id", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const user = store.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    const { tier, status, name, tierLockedByAdmin, subscriptionStatus } = req.body as {
      tier?: AccountTier;
      status?: UserStatus;
      name?: string;
      tierLockedByAdmin?: boolean;
      subscriptionStatus?: SubscriptionStatus;
    };

    if (user.role === "admin" && status === "suspended") {
      res.status(400).json({ error: "Cannot suspend the owner admin account." });
      return;
    }

    const changes: string[] = [];
    const durationDays = Math.max(1, store.pricing.proDurationDays || 30);
    if (tier === "free" || tier === "pro") {
      if (user.tier !== tier) changes.push(`tier=${tier}`);
      user.tier = user.role === "admin" ? "pro" : tier;
      user.subscriptionStatus =
        user.role === "admin" || user.tier === "pro" ? "active" : "none";
      if (user.role !== "admin") {
        if (user.tier === "pro") {
          const startedAt = Date.now();
          user.subscriptionStartedAt = startedAt;
          user.subscriptionExpiresAt = startedAt + durationDays * 86_400_000;
        } else {
          user.subscriptionStartedAt = null;
          user.subscriptionExpiresAt = null;
        }
      }
      user.tierLockedByAdmin = tierLockedByAdmin !== undefined ? Boolean(tierLockedByAdmin) : true;
    }
    if (
      subscriptionStatus === "active" ||
      subscriptionStatus === "none" ||
      subscriptionStatus === "revoked"
    ) {
      if (user.role !== "admin") {
        user.subscriptionStatus = subscriptionStatus;
        if (subscriptionStatus === "active") {
          user.tier = "pro";
          const startedAt = Date.now();
          user.subscriptionStartedAt = startedAt;
          user.subscriptionExpiresAt = startedAt + durationDays * 86_400_000;
        } else {
          user.tier = "free";
          user.subscriptionStartedAt = null;
          user.subscriptionExpiresAt = null;
        }
        changes.push(`subscription=${subscriptionStatus}`);
      }
    }
    if (status === "active" || status === "suspended") {
      if (user.status !== status) changes.push(`status=${status}`);
      user.status = status;
    }
    if (typeof name === "string" && name.trim()) {
      user.name = name.trim().slice(0, 80);
      changes.push("name updated");
    }

    appendAuditLog(
      store,
      req.adminSession!.email,
      "USER_UPDATED",
      `Updated ${user.email}: ${changes.join(", ") || "no change"}.`
    );
    saveStore(store);
    if (user.status === "suspended") {
      revokeAllSessionsForUser(user.id);
    }
    res.json({ user: sanitizeUserForClient(user) });
  });

  adminRouter.delete("/users/:id", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const idx = store.users.findIndex((u) => u.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    if (store.users[idx].role === "admin") {
      res.status(400).json({ error: "Cannot delete the owner admin account." });
      return;
    }
    const removed = store.users.splice(idx, 1)[0];
    revokeAllSessionsForUser(removed.id);
    appendAuditLog(
      store,
      req.adminSession!.email,
      "USER_DELETED",
      `Removed user ${removed.email}.`
    );
    saveStore(store);
    res.json({ ok: true });
  });

  // Payments & Revenue (strictly separates Production vs Test Mode records)
  adminRouter.get("/payments", (_req, res) => {
    const store = loadStore();
    const isTestPayment = (p: PaymentRecord) =>
      p.mode === "test" || p.method === "payme_test";
    const productionPayments = store.payments.filter((p) => !isTestPayment(p));
    const testPayments = store.payments.filter(isTestPayment);
    const testOrders = store.checkoutOrders
      .filter((o) => o.mode === "test")
      .slice(0, 50)
      .map((o) => ({
        id: o.id,
        userEmail: o.userEmail,
        method: o.method,
        amountUsd: o.amountUsd,
        amountUzs: o.amountUzs,
        currency: o.currency,
        status: o.status,
        mode: o.mode,
        paymeTransactionId: o.paymeTransactionId ?? null,
        failureReason: o.failureReason ?? null,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      }));
    res.json({
      payments: productionPayments,
      productionPayments,
      testPayments,
      testOrders,
      gateway: getPaymeGatewayConfig(),
      pricing: store.pricing,
    });
  });

  adminRouter.post("/payments", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const {
      userEmail,
      plan = "pro_monthly",
      amount,
      currency,
      method = "manual_invoice",
      note = "",
      upgradeUserToPro = true,
    } = req.body as {
      userEmail?: string;
      plan?: PaymentRecord["plan"];
      amount?: number;
      currency?: "USD" | "UZS" | "EUR";
      method?: PaymentRecord["method"];
      note?: string;
      upgradeUserToPro?: boolean;
    };

    const cleanEmail = (userEmail || "").trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      res.status(400).json({ error: "Valid subscriber email is required." });
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      res.status(400).json({ error: "Payment amount must be a valid non-negative number." });
      return;
    }

    const allowedPlans = new Set(["pro_monthly", "pro_annual", "custom"]);
    const safePlan = allowedPlans.has(plan) ? plan : "pro_monthly";
    const allowedCurrencies = new Set(["USD", "UZS", "EUR"]);
    const safeCurrency: "USD" | "UZS" | "EUR" =
      currency && allowedCurrencies.has(currency) ? currency : store.pricing.currency;
    const safeMethod: PaymentRecord["method"] =
      method === "admin_grant" ? "admin_grant" : "manual_invoice";

    const matchedUser = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
    const record: PaymentRecord = {
      id: `pay_${crypto.randomUUID().slice(0, 12)}`,
      userId: matchedUser?.id ?? "external",
      userEmail: cleanEmail,
      plan: safePlan,
      amount: Math.round(numericAmount * 100) / 100,
      currency: safeCurrency,
      status: "completed",
      method: safeMethod,
      mode: "live",
      note: String(note || "").trim().slice(0, 200),
      createdAt: Date.now(),
    };

    if (matchedUser && upgradeUserToPro) {
      matchedUser.tier = "pro";
      matchedUser.subscriptionStatus = "active";
      matchedUser.tierLockedByAdmin = true;
      if (matchedUser.role !== "admin") {
        const startedAt = Date.now();
        const durationDays = Math.max(1, store.pricing.proDurationDays || 30);
        matchedUser.subscriptionStartedAt = startedAt;
        matchedUser.subscriptionExpiresAt = startedAt + durationDays * 86_400_000;
      }
    }

    store.payments.unshift(record);
    appendAuditLog(
      store,
      req.adminSession!.email,
      "PAYMENT_RECORDED",
      `Recorded ${record.amount} ${record.currency} (${record.plan}) for ${cleanEmail}.`
    );
    saveStore(store);
    res.status(201).json({ payment: record });
  });

  adminRouter.patch("/payments/:id", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const record = store.payments.find((p) => p.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: "Payment record not found." });
      return;
    }
    const { status } = req.body as { status?: "completed" | "refunded" };
    if (status !== "completed" && status !== "refunded") {
      res.status(400).json({ error: "Invalid payment status." });
      return;
    }
    record.status = status;
    appendAuditLog(
      store,
      req.adminSession!.email,
      "PAYMENT_STATUS_CHANGED",
      `Marked payment ${record.id} (${record.userEmail}) as ${status}.`
    );
    saveStore(store);
    res.json({ payment: record });
  });

  // Tier daily limits
  adminRouter.put("/limits", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const { free, pro } = req.body as {
      free?: Partial<TierLimitsConfig>;
      pro?: Partial<TierLimitsConfig>;
    };

    if (free) {
      store.tierLimits.free = {
        dailyMessages: sanitizeLimitValue(free.dailyMessages, 1, 100000),
        dailyImageAnalyses: sanitizeLimitValue(free.dailyImageAnalyses, 0, 10000),
        dailyVoiceActions: sanitizeLimitValue(free.dailyVoiceActions, 0, 10000),
        maxImagesPerMessage: sanitizePositiveInt(free.maxImagesPerMessage, 1, 1, 8),
        maxSavedChats: sanitizeLimitValue(free.maxSavedChats, 1, 10000),
      };
    }

    if (pro) {
      store.tierLimits.pro = {
        dailyMessages: sanitizeLimitValue(pro.dailyMessages, 1, 100000),
        dailyImageAnalyses: sanitizeLimitValue(pro.dailyImageAnalyses, 0, 10000),
        dailyVoiceActions: sanitizeLimitValue(pro.dailyVoiceActions, 0, 10000),
        maxImagesPerMessage: sanitizePositiveInt(pro.maxImagesPerMessage, 4, 1, 8),
        maxSavedChats: sanitizeLimitValue(pro.maxSavedChats, 1, 10000),
      };
    }

    appendAuditLog(
      store,
      req.adminSession!.email,
      "LIMITS_UPDATED",
      `Updated FREE/PRO daily limits (Free msgs: ${store.tierLimits.free.dailyMessages ?? "Unlimited"}, Pro msgs: ${store.tierLimits.pro.dailyMessages ?? "Unlimited"}).`
    );
    saveStore(store);
    res.json({ tierLimits: store.tierLimits });
  });

  // Subscription pricing
  adminRouter.put("/pricing", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const {
      currency,
      freeMonthly,
      proMonthly,
      proAnnual,
      proDurationDays,
      billingEnabled,
      billingNote,
    } = req.body as {
      currency?: "USD" | "UZS" | "EUR";
      freeMonthly?: number;
      proMonthly?: number;
      proAnnual?: number;
      proDurationDays?: number;
      billingEnabled?: boolean;
      billingNote?: string;
    };

    const allowedCurrencies = new Set(["USD", "UZS", "EUR"]);
    if (currency && allowedCurrencies.has(currency)) {
      store.pricing.currency = currency;
    }
    if (freeMonthly !== undefined && Number.isFinite(Number(freeMonthly))) {
      store.pricing.freeMonthly = Math.max(0, Number(freeMonthly));
    }
    if (proMonthly !== undefined && Number.isFinite(Number(proMonthly))) {
      store.pricing.proMonthly = Math.max(0, Number(proMonthly));
    }
    if (proAnnual !== undefined && Number.isFinite(Number(proAnnual))) {
      store.pricing.proAnnual = Math.max(0, Number(proAnnual));
    }
    if (proDurationDays !== undefined && Number.isFinite(Number(proDurationDays))) {
      store.pricing.proDurationDays = sanitizePositiveInt(proDurationDays, 30, 1, 3650);
    }
    if (typeof billingEnabled === "boolean") {
      store.pricing.billingEnabled = billingEnabled;
    }
    if (typeof billingNote === "string") {
      store.pricing.billingNote = billingNote.trim().slice(0, 240);
    }

    appendAuditLog(
      store,
      req.adminSession!.email,
      "PRICING_UPDATED",
      `Updated plan pricing: PRO ${store.pricing.proMonthly} ${store.pricing.currency} / ${store.pricing.proDurationDays} days.`
    );
    saveStore(store);
    res.json({ pricing: store.pricing });
  });

  // AI model settings
  adminRouter.put("/models", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = req.body as Partial<typeof store.aiConfig>;
    const allowed = new Set<string>(ALLOWED_MODELS);

    if (body.chatModel && allowed.has(body.chatModel)) {
      store.aiConfig.chatModel = body.chatModel;
    }
    if (body.fallbackChatModel && allowed.has(body.fallbackChatModel)) {
      store.aiConfig.fallbackChatModel = body.fallbackChatModel;
    }
    if (body.titleModel && allowed.has(body.titleModel)) {
      store.aiConfig.titleModel = body.titleModel;
    }
    if (body.transcriptionModel && allowed.has(body.transcriptionModel)) {
      store.aiConfig.transcriptionModel = body.transcriptionModel;
    }
    if (typeof body.ttsEnabled === "boolean") {
      store.aiConfig.ttsEnabled = body.ttsEnabled;
    }
    if (typeof body.voiceChatEnabled === "boolean") {
      store.aiConfig.voiceChatEnabled = body.voiceChatEnabled;
    }
    if (body.temperature !== undefined && Number.isFinite(Number(body.temperature))) {
      store.aiConfig.temperature = Math.max(0, Math.min(2, Math.round(Number(body.temperature) * 100) / 100));
    }
    if (body.maxOutputTokens !== undefined) {
      store.aiConfig.maxOutputTokens = sanitizePositiveInt(body.maxOutputTokens, 4096, 256, 8192);
    }
    if (typeof body.globalSystemPromptAppend === "string") {
      store.aiConfig.globalSystemPromptAppend = body.globalSystemPromptAppend.trim().slice(0, 800);
    }
    if (typeof body.groqBackupEnabled === "boolean") {
      store.aiConfig.groqBackupEnabled = body.groqBackupEnabled;
    }
    if (body.groqChatModel && new Set<string>(ALLOWED_GROQ_CHAT_MODELS).has(body.groqChatModel)) {
      store.aiConfig.groqChatModel = body.groqChatModel;
    }
    if (body.groqVisionModel && new Set<string>(ALLOWED_GROQ_VISION_MODELS).has(body.groqVisionModel)) {
      store.aiConfig.groqVisionModel = body.groqVisionModel;
    }
    if (
      body.groqTranscriptionModel &&
      new Set<string>(ALLOWED_GROQ_TRANSCRIPTION_MODELS).has(body.groqTranscriptionModel)
    ) {
      store.aiConfig.groqTranscriptionModel = body.groqTranscriptionModel;
    }
    if (typeof body.openrouterBackupEnabled === "boolean") {
      store.aiConfig.openrouterBackupEnabled = body.openrouterBackupEnabled;
    }
    if (
      body.openrouterChatModel &&
      new Set<string>(ALLOWED_OPENROUTER_CHAT_MODELS).has(body.openrouterChatModel)
    ) {
      store.aiConfig.openrouterChatModel = body.openrouterChatModel;
    }
    if (
      body.openrouterVisionModel &&
      new Set<string>(ALLOWED_OPENROUTER_VISION_MODELS).has(body.openrouterVisionModel)
    ) {
      store.aiConfig.openrouterVisionModel = body.openrouterVisionModel;
    }
    if (typeof body.cloudflareBackupEnabled === "boolean") {
      store.aiConfig.cloudflareBackupEnabled = body.cloudflareBackupEnabled;
    }
    if (
      body.cloudflareChatModel &&
      new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(body.cloudflareChatModel)
    ) {
      store.aiConfig.cloudflareChatModel = body.cloudflareChatModel;
    }
    if (
      body.cloudflareVisionModel &&
      new Set<string>(ALLOWED_CLOUDFLARE_VISION_MODELS).has(body.cloudflareVisionModel)
    ) {
      store.aiConfig.cloudflareVisionModel = body.cloudflareVisionModel;
    }
    if (
      body.cloudflareTranscriptionModel &&
      new Set<string>(ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS).has(body.cloudflareTranscriptionModel)
    ) {
      store.aiConfig.cloudflareTranscriptionModel = body.cloudflareTranscriptionModel;
    }

    appendAuditLog(
      store,
      req.adminSession!.email,
      "AI_MODELS_UPDATED",
      `Chat=${store.aiConfig.chatModel}, Fallback=${store.aiConfig.fallbackChatModel}, GroqBackup=${store.aiConfig.groqBackupEnabled ? store.aiConfig.groqChatModel : "off"}, OpenRouterBackup=${store.aiConfig.openrouterBackupEnabled ? store.aiConfig.openrouterChatModel : "off"}, CloudflareBackup=${store.aiConfig.cloudflareBackupEnabled ? store.aiConfig.cloudflareChatModel : "off"}.`
    );
    saveStore(store);
    res.json({ aiConfig: store.aiConfig });
  });

  // Live Groq backup provider connection test (admin-only, never exposes API key)
  adminRouter.post("/providers/groq/test", async (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = (req.body || {}) as { chatModel?: string };
    const requestedModel =
      body.chatModel && new Set<string>(ALLOWED_GROQ_CHAT_MODELS).has(body.chatModel)
        ? body.chatModel
        : store.aiConfig.groqChatModel;

    const result = await testGroqConnection({
      chatModel: requestedModel,
      visionModel: store.aiConfig.groqVisionModel,
      transcriptionModel: store.aiConfig.groqTranscriptionModel,
    });
    store.lastGroqStatus = {
      ...result,
      keyFingerprint: getGroqKeyFingerprint(),
    };
    appendAuditLog(
      store,
      req.adminSession!.email,
      "GROQ_CONNECTION_TESTED",
      `${result.status.toUpperCase()} (${result.selectedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
    );
    saveStore(store);
    res.status(result.ok ? 200 : result.configured ? 502 : 400).json(result);
  });

  // Safe Admin-only Groq failover simulation test (scoped to this single request; never modifies global Gemini config or real users)
  adminRouter.post("/providers/groq/failover-test", async (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = (req.body || {}) as { chatModel?: string; groqBackupEnabled?: boolean };
    const requestedModel =
      body.chatModel && new Set<string>(ALLOWED_GROQ_CHAT_MODELS).has(body.chatModel)
        ? body.chatModel
        : store.aiConfig.groqChatModel;
    const groqEnabledForTest =
      typeof body.groqBackupEnabled === "boolean"
        ? body.groqBackupEnabled
        : store.aiConfig.groqBackupEnabled;

    const result = await testGroqFailover({
      groqBackupEnabled: groqEnabledForTest,
      chatModel: requestedModel,
      visionModel: store.aiConfig.groqVisionModel,
      temperature: store.aiConfig.temperature,
      maxOutputTokens: store.aiConfig.maxOutputTokens,
    });

    appendAuditLog(
      store,
      req.adminSession!.email,
      "GROQ_FAILOVER_TESTED",
      `${result.ok ? "PASSED" : "FAILED"} (Simulated Gemini ${result.simulatedErrorStatusCode} -> Handled by: ${result.handledByProvider ?? "none"}, Model: ${result.modelUsed ?? requestedModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
    );
    saveStore(store);
    res.status(result.ok ? 200 : result.configured ? 502 : 400).json(result);
  });

  // Live OpenRouter second-backup provider connection test (admin-only, free-only models, never exposes secrets)
  adminRouter.post("/providers/openrouter/test", async (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = (req.body || {}) as { chatModel?: string; visionModel?: string };
    const requestedChatModel =
      body.chatModel && new Set<string>(ALLOWED_OPENROUTER_CHAT_MODELS).has(body.chatModel)
        ? body.chatModel
        : store.aiConfig.openrouterChatModel;
    const requestedVisionModel =
      body.visionModel && new Set<string>(ALLOWED_OPENROUTER_VISION_MODELS).has(body.visionModel)
        ? body.visionModel
        : store.aiConfig.openrouterVisionModel;

    const result = await testOpenRouterConnection({
      chatModel: requestedChatModel,
      visionModel: requestedVisionModel,
    });
    store.lastOpenRouterStatus = {
      ...result,
      keyFingerprint: getOpenRouterKeyFingerprint(),
    };
    appendAuditLog(
      store,
      req.adminSession!.email,
      "OPENROUTER_CONNECTION_TESTED",
      `${result.status.toUpperCase()} (${result.selectedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
    );
    saveStore(store);
    res.status(result.ok ? 200 : result.configured ? 502 : 400).json(result);
  });

  // Live Cloudflare Workers AI third-backup provider connection test (admin-only, never exposes secrets)
  adminRouter.post("/providers/cloudflare/test", async (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = (req.body || {}) as {
      chatModel?: string;
      visionModel?: string;
      transcriptionModel?: string;
    };
    const requestedChatModel =
      body.chatModel && new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(body.chatModel)
        ? body.chatModel
        : store.aiConfig.cloudflareChatModel;
    const requestedVisionModel =
      body.visionModel && new Set<string>(ALLOWED_CLOUDFLARE_VISION_MODELS).has(body.visionModel)
        ? body.visionModel
        : store.aiConfig.cloudflareVisionModel;
    const requestedTranscriptionModel =
      body.transcriptionModel &&
      new Set<string>(ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS).has(body.transcriptionModel)
        ? body.transcriptionModel
        : store.aiConfig.cloudflareTranscriptionModel;

    const result = await testCloudflareConnection({
      chatModel: requestedChatModel,
      visionModel: requestedVisionModel,
      transcriptionModel: requestedTranscriptionModel,
    });
    store.lastCloudflareStatus = {
      ...result,
      credentialsFingerprint: getCloudflareCredentialsFingerprint(),
    };
    appendAuditLog(
      store,
      req.adminSession!.email,
      "CLOUDFLARE_CONNECTION_TESTED",
      `${result.status.toUpperCase()} (${result.selectedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
    );
    saveStore(store);
    res.status(result.ok ? 200 : result.configured ? 502 : 400).json(result);
  });

  // Safe Admin-only Cloudflare failover simulation test (scoped to this single request; never modifies global provider settings or interrupts users)
  adminRouter.post("/providers/cloudflare/failover-test", async (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = (req.body || {}) as {
      chatModel?: string;
      visionModel?: string;
      cloudflareBackupEnabled?: boolean;
    };
    const requestedChatModel =
      body.chatModel && new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(body.chatModel)
        ? body.chatModel
        : store.aiConfig.cloudflareChatModel;
    const requestedVisionModel =
      body.visionModel && new Set<string>(ALLOWED_CLOUDFLARE_VISION_MODELS).has(body.visionModel)
        ? body.visionModel
        : store.aiConfig.cloudflareVisionModel;
    const cloudflareEnabledForTest =
      typeof body.cloudflareBackupEnabled === "boolean"
        ? body.cloudflareBackupEnabled
        : store.aiConfig.cloudflareBackupEnabled;

    const result = await testCloudflareFailover({
      cloudflareBackupEnabled: cloudflareEnabledForTest,
      chatModel: requestedChatModel,
      visionModel: requestedVisionModel,
      temperature: store.aiConfig.temperature,
      maxOutputTokens: store.aiConfig.maxOutputTokens,
    });

    appendAuditLog(
      store,
      req.adminSession!.email,
      "CLOUDFLARE_FAILOVER_TESTED",
      `${result.ok ? "PASSED" : "FAILED"} (Simulated Gemini/Groq/OpenRouter ${result.simulatedErrorStatusCode} -> Handled by: ${result.handledByProvider ?? "none"}, Model: ${result.modelUsed ?? requestedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
    );
    saveStore(store);
    res.status(result.ok ? 200 : result.configured ? 502 : 400).json(result);
  });

  // Admin-only settings & password update
  adminRouter.put("/settings", (req: AdminAuthenticatedRequest, res) => {
    const store = loadStore();
    const body = req.body as Partial<typeof store.adminSettings>;

    if (typeof body.maintenanceMode === "boolean") {
      store.adminSettings.maintenanceMode = body.maintenanceMode;
    }
    if (typeof body.maintenanceMessage === "string") {
      store.adminSettings.maintenanceMessage = body.maintenanceMessage.trim().slice(0, 300);
    }
    if (typeof body.allowNewUsers === "boolean") {
      store.adminSettings.allowNewUsers = body.allowNewUsers;
    }
    if (body.sessionTtlMinutes !== undefined) {
      store.adminSettings.sessionTtlMinutes = sanitizePositiveInt(body.sessionTtlMinutes, 120, 15, 1440);
    }
    if (typeof body.auditLogEnabled === "boolean") {
      store.adminSettings.auditLogEnabled = body.auditLogEnabled;
    }

    appendAuditLog(
      store,
      req.adminSession!.email,
      "ADMIN_SETTINGS_UPDATED",
      `Maintenance=${store.adminSettings.maintenanceMode}, AllowNewUsers=${store.adminSettings.allowNewUsers}.`
    );
    saveStore(store);
    res.json({ adminSettings: store.adminSettings });
  });

  adminRouter.post("/settings/password", (req: AdminAuthenticatedRequest, res) => {
    if (isEnvPasscodeConfigured()) {
      res.status(400).json({
        error: "ADMIN_PASSCODE is configured via server Secrets and overrides stored passwords. Update it in Settings > Secrets.",
      });
      return;
    }

    const store = loadStore();
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!store.adminCredential) {
      res.status(400).json({ error: "No stored credential exists." });
      return;
    }
    if (!currentPassword || !verifyPasswordAgainstHash(currentPassword, store.adminCredential.hash, store.adminCredential.salt)) {
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ error: "New password must be at least 8 characters long." });
      return;
    }

    const next = hashPasswordWithSalt(newPassword);
    store.adminCredential = {
      hash: next.hash,
      salt: next.salt,
      claimedAt: Date.now(),
    };
    appendAuditLog(store, req.adminSession!.email, "ADMIN_PASSWORD_CHANGED", "Owner rotated admin password.");
    saveStore(store);
    res.json({ ok: true });
  });

  app.use("/api/admin", adminRouter);
}
