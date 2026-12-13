import type { Request } from "express";
import type { IncomingMessage } from "http";

export const USER_SESSION_COOKIE = "synex_sid";
export const ADMIN_SESSION_COOKIE = "synex_admin_sid";

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  const pairs = cookieHeader.split(";");
  for (const part of pairs) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === "https") return true;
  const origin = String(req.headers.origin || "").trim().toLowerCase();
  if (origin.startsWith("https://")) return true;
  return false;
}

export function buildSessionCookie(
  req: Request,
  name: string,
  value: string,
  maxAgeSeconds: number
): string {
  const safeMaxAge = Math.max(0, Math.floor(maxAgeSeconds));
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${safeMaxAge}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  return parts.join("; ");
}

export function buildClearSessionCookie(req: Request, name: string): string {
  const parts = [
    `${name}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
    "Expires=Thu, 01 Jan 1970 00:00:00 GMT",
  ];
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  return parts.join("; ");
}

export const CAPACITOR_ALLOWED_ORIGINS = new Set([
  "capacitor://localhost",
  "https://localhost",
]);

export function isTrustedRequestOrigin(
  req: IncomingMessage | Request,
  explicitOrigin?: string
): { trusted: boolean; isCapacitor: boolean; origin: string } {
  const origin = String(explicitOrigin ?? req.headers.origin ?? "").trim();
  if (!origin) {
    return { trusted: false, isCapacitor: false, origin: "" };
  }

  if (CAPACITOR_ALLOWED_ORIGINS.has(origin.toLowerCase())) {
    return { trusted: true, isCapacitor: true, origin };
  }

  const forwardedHost = String(req.headers["x-forwarded-host"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const host = forwardedHost || String(req.headers.host || "").trim().toLowerCase();

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { trusted: false, isCapacitor: false, origin };
    }
    const originHost = parsed.host.toLowerCase();
    if (host && originHost === host) {
      return { trusted: true, isCapacitor: false, origin };
    }
  } catch {
    return { trusted: false, isCapacitor: false, origin };
  }

  return { trusted: false, isCapacitor: false, origin };
}

export function verifyCookieMutationCsrf(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const requestedWith = String(req.headers["x-requested-with"] || "").trim();
  const origin = String(req.headers.origin || "").trim();

  if (origin) {
    const check = isTrustedRequestOrigin(req, origin);
    if (!check.trusted) {
      return false;
    }
    if (check.isCapacitor) {
      return requestedWith === "SYNEX-AI";
    }
    return true;
  }

  // Fallback for non-Origin clients: require explicit custom request header
  return requestedWith.length > 0;
}
