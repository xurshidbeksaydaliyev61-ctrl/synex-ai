import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";
import { loadStore, saveStore, scheduleStoreSave } from "./adminStore";
import {
  ADMIN_SESSION_COOKIE,
  parseCookies,
  verifyCookieMutationCsrf,
} from "./cookies";

const IN_MEMORY_SESSION_SECRET = crypto.randomBytes(32).toString("hex");

function getSigningSecret(): string {
  const configured = (process.env.ADMIN_SESSION_SECRET || "").trim();
  return configured.length >= 16 ? configured : IN_MEMORY_SESSION_SECRET;
}

function getNormalizedEnvPasscode(): string {
  let pass = (process.env.ADMIN_PASSCODE || "").trim();
  if (
    (pass.startsWith('"') && pass.endsWith('"')) ||
    (pass.startsWith("'") && pass.endsWith("'"))
  ) {
    pass = pass.slice(1, -1).trim();
  }
  return pass;
}

export function isEnvPasscodeConfigured(): boolean {
  return Boolean(getNormalizedEnvPasscode());
}

export function hashPasswordWithSalt(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, usedSalt, 64).toString("hex");
  return { hash: derived, salt: usedSalt };
}

export function verifyPasswordAgainstHash(password: string, hashHex: string, salt: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hashHex, "hex");
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

export function verifyEnvPasscode(candidate: string): boolean {
  const envPass = getNormalizedEnvPasscode();
  if (!envPass) return false;
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(envPass).digest();
  return crypto.timingSafeEqual(a, b);
}

export interface AdminTokenPayload {
  sub: string;
  email: string;
  role: "admin";
  iat: number;
  exp: number;
}

function hashAdminSessionToken(rawToken: string): string {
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
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, "base64");
}

export function createPersistedAdminSession(
  email: string,
  ttlMinutes: number
): { rawToken: string; expiresAt: number; ttlSeconds: number } {
  const store = loadStore();
  const now = Date.now();
  const ttlMs = Math.max(5, ttlMinutes) * 60 * 1000;
  const expiresAt = now + ttlMs;
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashAdminSessionToken(rawToken);

  for (const [key, sess] of Object.entries(store.adminSessions)) {
    if (!sess || typeof sess.expiresAt !== "number" || sess.expiresAt <= now) {
      delete store.adminSessions[key];
    }
  }
  const activeHashes = Object.entries(store.adminSessions).sort(
    (a, b) => (a[1].lastSeenAt || 0) - (b[1].lastSeenAt || 0)
  );
  if (activeHashes.length >= 10) {
    for (const [staleKey] of activeHashes.slice(0, activeHashes.length - 9)) {
      delete store.adminSessions[staleKey];
    }
  }

  store.adminSessions[tokenHash] = {
    tokenHash,
    email,
    role: "admin",
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
  };
  saveStore(store);

  return { rawToken, expiresAt, ttlSeconds: Math.floor(ttlMs / 1000) };
}

export function revokePersistedAdminSession(rawToken: string): void {
  if (!rawToken) return;
  const store = loadStore();
  const tokenHash = hashAdminSessionToken(rawToken);
  if (store.adminSessions[tokenHash]) {
    delete store.adminSessions[tokenHash];
    saveStore(store);
  }
}

export function signAdminToken(email: string, ttlMinutes: number): { token: string; expiresAt: number } {
  const now = Date.now();
  const exp = now + Math.max(5, ttlMinutes) * 60 * 1000;
  const payload: AdminTokenPayload = {
    sub: "owner-admin",
    email,
    role: "admin",
    iat: now,
    exp,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encodedPayload)
    .digest();
  return {
    token: `${encodedPayload}.${toBase64Url(sig)}`,
    expiresAt: exp,
  };
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    if (!token) return null;
    const store = loadStore();
    const now = Date.now();

    // 1. Server-managed opaque admin session lookup (primary)
    const tokenHash = hashAdminSessionToken(token);
    const persisted = store.adminSessions[tokenHash];
    if (persisted) {
      if (persisted.expiresAt <= now || persisted.email.toLowerCase() !== store.ownerEmail.toLowerCase()) {
        delete store.adminSessions[tokenHash];
        scheduleStoreSave(store);
        return null;
      }
      return {
        sub: "owner-admin",
        email: store.ownerEmail,
        role: "admin",
        iat: persisted.createdAt,
        exp: persisted.expiresAt,
      };
    }

    // 2. Signed Bearer fallback
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [encodedPayload, encodedSig] = parts;
    if (!encodedPayload || !encodedSig) return null;

    const expectedSig = crypto
      .createHmac("sha256", getSigningSecret())
      .update(encodedPayload)
      .digest();
    const providedSig = fromBase64Url(encodedSig);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const parsed = JSON.parse(fromBase64Url(encodedPayload).toString("utf-8")) as AdminTokenPayload;
    if (parsed.role !== "admin" || !parsed.email || typeof parsed.exp !== "number") {
      return null;
    }
    if (now > parsed.exp) return null;

    if (parsed.email.toLowerCase() !== store.ownerEmail.toLowerCase()) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function extractAdminAuthFromRequest(
  req: Request
): { payload: AdminTokenPayload | null; authSource: "cookie" | "bearer" | null; rawToken: string | null } {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    const payload = verifyAdminToken(bearer);
    return { payload, authSource: payload ? "bearer" : null, rawToken: bearer };
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = (cookies[ADMIN_SESSION_COOKIE] || "").trim();
  if (cookieToken) {
    const payload = verifyAdminToken(cookieToken);
    return { payload, authSource: payload ? "cookie" : null, rawToken: cookieToken };
  }

  return { payload: null, authSource: null, rawToken: null };
}

export interface AdminAuthenticatedRequest extends Request {
  adminSession?: AdminTokenPayload;
}

export function requireAdminAuth(
  req: AdminAuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const { payload, authSource } = extractAdminAuthFromRequest(req);
  if (!payload) {
    res.status(401).json({ error: "Admin authentication is required." });
    return;
  }
  if (authSource === "cookie" && !verifyCookieMutationCsrf(req)) {
    res.status(403).json({ error: "Cross-site request blocked." });
    return;
  }
  req.adminSession = payload;
  next();
}

// In-memory sliding-window rate limiter for admin login/claim endpoints
const authAttempts = new Map<string, number[]>();

export function checkAdminAuthRateLimit(ipKey: string, maxAttempts = 10, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const existing = (authAttempts.get(ipKey) ?? []).filter((t) => now - t < windowMs);
  if (existing.length >= maxAttempts) {
    authAttempts.set(ipKey, existing);
    return false;
  }
  existing.push(now);
  authAttempts.set(ipKey, existing);
  return true;
}
