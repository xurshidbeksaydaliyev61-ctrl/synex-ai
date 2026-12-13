import { Capacitor } from "@capacitor/core";

const DEFAULT_MOBILE_API_ORIGIN = "https://synex-ai.ai.studio";

export function isCapacitorNativeShell(): boolean {
  try {
    return typeof window !== "undefined" && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getMobileApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || "").trim().replace(/\/+$/, "");
  if (configured.startsWith("https://")) {
    return configured;
  }
  return DEFAULT_MOBILE_API_ORIGIN;
}

export function getLiveWebSocketUrl(aiLanguage: string, voiceName: string): string {
  const query = `lang=${encodeURIComponent(aiLanguage)}&voice=${encodeURIComponent(voiceName)}`;
  if (isCapacitorNativeShell() && typeof window !== "undefined") {
    const isLocalNativeOrigin =
      window.location.protocol === "capacitor:" ||
      window.location.protocol === "ionic:" ||
      window.location.hostname === "localhost";
    if (isLocalNativeOrigin) {
      const apiOrigin = getMobileApiBaseUrl().replace(/^https:\/\//i, "wss://");
      return `${apiOrigin}/api/live?${query}`;
    }
  }
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/live?${query}`;
}

/**
 * When running inside a packaged Capacitor Android/iOS binary (loaded from local dist/),
 * route root-relative `/api/...` calls over HTTPS to the deployed backend with credentials
 * and CSRF header intact. Completely no-op on the regular website & PWA.
 */
export function installNativeApiFetchBridge(): void {
  if (typeof window === "undefined" || !isCapacitorNativeShell()) {
    return;
  }

  const isLocalNativeOrigin =
    window.location.protocol === "capacitor:" ||
    window.location.protocol === "ionic:" ||
    window.location.hostname === "localhost";

  if (!isLocalNativeOrigin) {
    return;
  }

  const w = window as unknown as { __synexFetchPatched?: boolean };
  if (w.__synexFetchPatched) {
    return;
  }
  w.__synexFetchPatched = true;

  const originalFetch = window.fetch.bind(window);
  const apiBase = getMobileApiBaseUrl();

  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    if (typeof input === "string" && input.startsWith("/api/")) {
      const headers = new Headers(init?.headers || {});
      if (!headers.has("X-Requested-With")) {
        headers.set("X-Requested-With", "SYNEX-AI");
      }
      return originalFetch(`${apiBase}${input}`, {
        ...init,
        credentials: init?.credentials ?? "include",
        headers,
      });
    }
    return originalFetch(input, init);
  };
}
