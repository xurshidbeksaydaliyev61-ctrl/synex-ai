import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import {
  findUserById,
  loadStore,
  saveStore,
  scheduleStoreSave,
  type UserRole,
} from "./adminStore";
import {
  parseCookies,
  USER_SESSION_COOKIE,
  verifyCookieMutationCsrf,
} from "./cookies";

export const USER_SESSION_TTL_DAYS = 30;
export const USER_SESSION_TTL_MS = USER_SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const USER_SESSION_TTL_SECONDS = USER_SESSION_TTL_DAYS * 24 * 60 * 60;

const IN_MEMORY_USER_SECRET = crypto.randomBytes(32).toString("hex");

function getUserSigningSecret(): string {
  const configured = (
    process.env.USER_SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    ""
  ).trim();
  return configured.length >= 16 ? configured : IN_MEMORY_USER_SECRET;
}

export interface UserTokenPayload {
  type: "user";
  sub: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input: string): Buffer {
  const padded =
    input.replace(/-/g, "+").replace(/_/g, "/") +
    "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

function pruneUserSessions(userId: string): void {
  const store = loadStore();
  const now = Date.now();
  const userEntries: Array<[string, number]> = [];
  for (const [key, sess] of Object.entries(store.userSessions)) {
    if (!sess || typeof sess.expiresAt !== "number" || sess.expiresAt <= now) {
      delete store.userSessions[key];
    } else if (sess.userId === userId) {
      userEntries.push([key, sess.lastSeenAt || sess.createdAt || 0]);
    }
  }
  // Cap active sessions per user at 12 most recent
  if (userEntries.length > 12) {
    userEntries.sort((a, b) => a[1] - b[1]);
    for (const [staleKey] of userEntries.slice(0, userEntries.length - 12)) {
      delete store.userSessions[staleKey];
    }
  }
}

/**
 * Creates a server-managed opaque persistent session stored by SHA-256 hash.
 * The raw token is placed ONLY in an HttpOnly cookie (never persisted in plaintext or returned in JSON).
 */
export function createPersistedUserSession(params: {
  userId: string;
  email: string;
  role: UserRole;
  ttlMs?: number;
}): { rawToken: string; expiresAt: number } {
  const store = loadStore();
  const now = Date.now();
  const expiresAt = now + Math.max(60_000, params.ttlMs ?? USER_SESSION_TTL_MS);
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(rawToken);

  pruneUserSessions(params.userId);
  store.userSessions[tokenHash] = {
    tokenHash,
    userId: params.userId,
    email: params.email,
    role: params.role,
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
  };
  saveStore(store);

  return { rawToken, expiresAt };
}

export function revokePersistedUserSession(rawToken: string): void {
  if (!rawToken) return;
  const store = loadStore();
  const tokenHash = hashSessionToken(rawToken);
  if (store.userSessions[tokenHash]) {
    delete store.userSessions[tokenHash];
    saveStore(store);
  }
}

export function revokeAllSessionsForUser(userId: string): void {
  const store = loadStore();
  let changed = false;
  for (const [hash, sess] of Object.entries(store.userSessions)) {
    if (sess.userId === userId) {
      delete store.userSessions[hash];
      changed = true;
    }
  }
  if (changed) {
    saveStore(store);
  }
}

export function signUserToken(params: {
  userId: string;
  email: string;
  role: UserRole;
  ttlMinutes?: number;
}): { token: string; expiresAt: number } {
  const now = Date.now();
  const ttl = Math.max(30, params.ttlMinutes ?? 60 * 24 * USER_SESSION_TTL_DAYS);
  const exp = now + ttl * 60 * 1000;
  const payload: UserTokenPayload = {
    type: "user",
    sub: params.userId,
    email: params.email,
    role: params.role,
    iat: now,
    exp,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", getUserSigningSecret())
    .update(encodedPayload)
    .digest();
  return {
    token: `${encodedPayload}.${toBase64Url(sig)}`,
    expiresAt: exp,
  };
}

export function verifyUserToken(token: string, touchSession = false): UserTokenPayload | null {
  try {
    if (!token) return null;
    const store = loadStore();
    const now = Date.now();

    // 1. Server-managed opaque session lookup (primary)
    const tokenHash = hashSessionToken(token);
    const persisted = store.userSessions[tokenHash];
    if (persisted) {
      if (persisted.expiresAt <= now) {
        delete store.userSessions[tokenHash];
        scheduleStoreSave(store);
        return null;
      }
      const user = findUserById(store, persisted.userId);
      if (!user || user.status === "suspended") {
        delete store.userSessions[tokenHash];
        scheduleStoreSave(store);
        return null;
      }
      if (touchSession) {
        persisted.lastSeenAt = now;
        // Sliding renewal if less than half of 30-day lifetime remains
        if (persisted.expiresAt - now < USER_SESSION_TTL_MS / 2) {
          persisted.expiresAt = now + USER_SESSION_TTL_MS;
        }
        scheduleStoreSave(store);
      }
      return {
        type: "user",
        sub: user.id,
        email: user.email,
        role: user.role,
        iat: persisted.createdAt,
        exp: persisted.expiresAt,
      };
    }

    // 2. Fallback signed Bearer token verification
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encodedPayload, encodedSig] = parts;
    if (!encodedPayload || !encodedSig) return null;

    const expectedSig = crypto
      .createHmac("sha256", getUserSigningSecret())
      .update(encodedPayload)
      .digest();
    const providedSig = fromBase64Url(encodedSig);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const parsed = JSON.parse(
      fromBase64Url(encodedPayload).toString("utf-8")
    ) as UserTokenPayload;
    if (
      parsed.type !== "user" ||
      !parsed.sub ||
      !parsed.email ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (now > parsed.exp) return null;

    const user = findUserById(store, parsed.sub);
    if (!user || user.status === "suspended") {
      return null;
    }

    return {
      ...parsed,
      role: user.role,
      email: user.email,
    };
  } catch {
    return null;
  }
}

export function extractUserAuthFromRequest(
  req: Request,
  touchSession = false
): { payload: UserTokenPayload | null; authSource: "cookie" | "bearer" | null; rawToken: string | null } {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    const payload = verifyUserToken(bearer, touchSession);
    return { payload, authSource: payload ? "bearer" : null, rawToken: bearer };
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[USER_SESSION_COOKIE] || "").trim();
  if (cookieToken) {
    const payload = verifyUserToken(cookieToken, touchSession);
    return { payload, authSource: payload ? "cookie" : null, rawToken: cookieToken };
  }

  return { payload: null, authSource: null, rawToken: null };
}

export interface UserAuthenticatedRequest extends Request {
  userSession?: UserTokenPayload;
}

export function requireUserAuth(
  req: UserAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const { payload, authSource } = extractUserAuthFromRequest(req, false);
  if (!payload) {
    res.status(401).json({
      error: "Authentication required. Please sign in to continue.",
      code: "AUTH_INVALID",
    });
    return;
  }
  if (authSource === "cookie" && !verifyCookieMutationCsrf(req)) {
    res.status(403).json({
      error: "Cross-site request blocked.",
      code: "CSRF_FORBIDDEN",
    });
    return;
  }
  req.userSession = payload;
  next();
}
