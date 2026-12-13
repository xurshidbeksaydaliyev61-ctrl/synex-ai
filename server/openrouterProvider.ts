import crypto from "crypto";
import {
  ALLOWED_OPENROUTER_CHAT_MODELS,
  ALLOWED_OPENROUTER_VISION_MODELS,
  sanitizeErrorSummary,
} from "./adminStore";
import type { BackupChatMessage } from "./groqProvider";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

const OPENROUTER_PLACEHOLDER_VALUES = new Set([
  "MY_OPENROUTER_API_KEY",
  "YOUR_OPENROUTER_API_KEY",
  "OPENROUTER_API_KEY",
  "REPLACE_ME",
  "MY_API_KEY",
  "YOUR_API_KEY",
  "INSERT_OPENROUTER_API_KEY",
]);

function readNormalizedOpenRouterApiKey(): string {
  let key = (process.env.OPENROUTER_API_KEY || "").replace(/[\r\n]+/g, "").trim();
  if (/^openrouter_api_key\s*=/i.test(key)) {
    key = key.replace(/^openrouter_api_key\s*=\s*/i, "").trim();
  }
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }
  if (key.toLowerCase().startsWith("bearer ")) {
    key = key.slice(7).trim();
  }
  if (!key || OPENROUTER_PLACEHOLDER_VALUES.has(key.toUpperCase())) {
    return "";
  }
  return key;
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(readNormalizedOpenRouterApiKey());
}

export function getOpenRouterKeyFingerprint(): string | null {
  const key = readNormalizedOpenRouterApiKey();
  if (!key) return null;
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 12);
}

function getOpenRouterApiKey(): string {
  const key = readNormalizedOpenRouterApiKey();
  if (!key) {
    throw new Error("OPENROUTER_API_KEY is not configured in server Secrets.");
  }
  return key;
}

function getOpenRouterHeaders(apiKey: string, includeJsonContentType = true): Record<string, string> {
  const referer = (process.env.APP_URL || "").trim() || "https://synex.ai";
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": referer,
    "X-Title": "SYNEX AI",
  };
  if (includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }
  return headers;
}

export function isStrictlyFreeOpenRouterModelId(modelId: string): boolean {
  const trimmed = modelId.trim();
  return trimmed === "openrouter/free" || trimmed.endsWith(":free");
}

function assertAllowedFreeModel(modelId: string, kind: "chat" | "vision"): string {
  const allowSet = new Set<string>(
    kind === "vision" ? ALLOWED_OPENROUTER_VISION_MODELS : ALLOWED_OPENROUTER_CHAT_MODELS
  );
  if (!allowSet.has(modelId) || !isStrictlyFreeOpenRouterModelId(modelId)) {
    throw new Error(
      `OpenRouter 400: Selected model "${modelId}" is not an allowed free model. Paid models are disabled.`
    );
  }
  return modelId;
}

// Short-lived cache of OpenRouter zero-cost models so live failover never routes to a paid model
let cachedFreeCatalog: { ids: Set<string>; fetchedAt: number } | null = null;

async function fetchVerifiedFreeCatalog(apiKey?: string): Promise<Set<string>> {
  const headers: Record<string, string> = apiKey
    ? getOpenRouterHeaders(apiKey, false)
    : { "X-Title": "SYNEX AI" };

  const res = await fetch(`${OPENROUTER_BASE_URL}/models`, {
    method: "GET",
    headers,
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`OpenRouter models HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    data?: Array<{
      id?: string;
      pricing?: { prompt?: string | number; completion?: string | number };
    }>;
  };

  const freeIds = new Set<string>();
  for (const m of data.data ?? []) {
    if (!m.id) continue;
    const promptCost = Number(m.pricing?.prompt ?? 1);
    const completionCost = Number(m.pricing?.completion ?? 1);
    if (
      isStrictlyFreeOpenRouterModelId(m.id) &&
      Number.isFinite(promptCost) &&
      Number.isFinite(completionCost) &&
      promptCost === 0 &&
      completionCost === 0
    ) {
      freeIds.add(m.id);
    }
  }

  cachedFreeCatalog = { ids: freeIds, fetchedAt: Date.now() };
  return freeIds;
}

async function ensureModelVerifiedFreeOnline(modelId: string, apiKey: string): Promise<void> {
  assertAllowedFreeModel(modelId, ALLOWED_OPENROUTER_VISION_MODELS.includes(modelId as never) ? "vision" : "chat");
  const now = Date.now();
  if (!cachedFreeCatalog || now - cachedFreeCatalog.fetchedAt > 5 * 60 * 1000) {
    await fetchVerifiedFreeCatalog(apiKey);
  }
  if (!cachedFreeCatalog?.ids.has(modelId)) {
    throw new Error(
      `OpenRouter 404: Free model "${modelId}" is not currently available at $0 pricing on OpenRouter.`
    );
  }
}

type OpenRouterContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

function buildOpenRouterMessages(
  systemInstruction: string,
  history: BackupChatMessage[],
  includeImages: boolean
): Array<{ role: "system" | "user" | "assistant"; content: string | OpenRouterContentPart[] }> {
  let remainingImagesBudget = includeImages ? 3 : 0;
  const allocatedCounts = new Array<number>(history.length).fill(0);
  if (remainingImagesBudget > 0) {
    for (let idx = history.length - 1; idx >= 0 && remainingImagesBudget > 0; idx--) {
      const msg = history[idx];
      if (msg.role === "user" && msg.images && msg.images.length > 0) {
        const take = Math.min(msg.images.length, remainingImagesBudget);
        allocatedCounts[idx] = take;
        remainingImagesBudget -= take;
      }
    }
  }

  const result: Array<{
    role: "system" | "user" | "assistant";
    content: string | OpenRouterContentPart[];
  }> = [];

  if (systemInstruction.trim()) {
    result.push({ role: "system", content: systemInstruction });
  }

  for (let idx = 0; idx < history.length; idx++) {
    const msg = history[idx];
    const hasImages = Boolean(msg.images && msg.images.length > 0);
    if (!msg.content?.trim() && !hasImages) continue;

    const imagesToAttach = allocatedCounts[idx];
    if (imagesToAttach > 0 && msg.role === "user" && msg.images) {
      const parts: OpenRouterContentPart[] = [];
      parts.push({
        type: "text",
        text: msg.content?.trim() ? msg.content : "Please analyze this image in detail.",
      });
      for (const img of msg.images.slice(-imagesToAttach)) {
        const mime = (img.mimeType || "image/png").split(";")[0].trim();
        const dataUrl = img.data.startsWith("data:")
          ? img.data
          : `data:${mime};base64,${img.data}`;
        parts.push({ type: "image_url", image_url: { url: dataUrl } });
      }
      result.push({ role: "user", content: parts });
    } else {
      const fallbackText = msg.content?.trim()
        ? hasImages && includeImages
          ? `${msg.content}\n[Earlier image attachment omitted due to per-request image cap]`
          : msg.content
        : "[User attached an image]";
      result.push({
        role: msg.role === "assistant" ? "assistant" : "user",
        content: fallbackText,
      });
    }
  }

  return result;
}

async function parseOpenRouterErrorDetail(response: Response): Promise<{
  errorCode: string;
  detail: string;
}> {
  let errorCode = `http_${response.status}`;
  let detail = `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as {
      error?: { message?: string; code?: string | number; metadata?: { raw?: string } };
    };
    const rawCode = body.error?.code ? String(body.error.code) : "";
    if (rawCode) {
      errorCode = sanitizeErrorSummary(rawCode);
    }
    const msg = body.error?.metadata?.raw || body.error?.message || "";
    if (rawCode && msg) {
      detail = sanitizeErrorSummary(`HTTP ${response.status} (${rawCode}): ${msg}`);
    } else if (rawCode || msg) {
      detail = sanitizeErrorSummary(`HTTP ${response.status}: ${rawCode || msg}`);
    }
  } catch {
    // keep default HTTP status text
  }
  return { errorCode, detail };
}

export async function streamOpenRouterChatCompletion(params: {
  messages: BackupChatMessage[];
  systemInstruction: string;
  chatModel: string;
  visionModel: string;
  temperature: number;
  maxOutputTokens: number;
  signal?: AbortSignal;
  onTextChunk: (text: string) => void;
}): Promise<{ modelUsed: string }> {
  const apiKey = getOpenRouterApiKey();
  const anyImages = params.messages.some((m) => m.images && m.images.length > 0);
  const selectedModel = anyImages
    ? assertAllowedFreeModel(params.visionModel || "google/gemma-4-31b-it:free", "vision")
    : assertAllowedFreeModel(params.chatModel || "google/gemma-4-31b-it:free", "chat");

  // Verify the selected model is still listed as $0 free in OpenRouter's live catalog
  await ensureModelVerifiedFreeOnline(selectedModel, apiKey);

  const orMessages = buildOpenRouterMessages(params.systemInstruction, params.messages, anyImages);

  const fetchSignal = params.signal
    ? AbortSignal.any([AbortSignal.timeout(60000), params.signal])
    : AbortSignal.timeout(60000);

  const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: getOpenRouterHeaders(apiKey, true),
    body: JSON.stringify({
      model: selectedModel,
      messages: orMessages,
      temperature: Math.max(0, Math.min(2, params.temperature)),
      max_tokens: Math.max(256, Math.min(8192, params.maxOutputTokens)),
      stream: true,
    }),
    signal: fetchSignal,
  });

  if (!response.ok || !response.body) {
    const { detail } = await parseOpenRouterErrorDetail(response);
    throw new Error(`OpenRouter ${detail}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let emittedCount = 0;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;

      let parsed: {
        choices?: Array<{ delta?: { content?: string } }>;
        error?: { message?: string; code?: string | number };
      } | null = null;
      try {
        parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
          error?: { message?: string; code?: string | number };
        };
      } catch {
        continue;
      }

      if (parsed?.error) {
        throw new Error(
          sanitizeErrorSummary(
            `OpenRouter stream error: ${parsed.error.code || parsed.error.message || "unknown"}`
          )
        );
      }

      const delta = parsed?.choices?.[0]?.delta?.content;
      if (delta) {
        emittedCount += delta.length;
        params.onTextChunk(delta);
      }
    }
  }

  if (emittedCount === 0) {
    throw new Error("OpenRouter 502: empty completion stream");
  }

  return { modelUsed: selectedModel };
}

export async function generateOpenRouterTitle(params: {
  prompt: string;
  language: string;
  model?: string;
}): Promise<string> {
  const apiKey = getOpenRouterApiKey();
  const selectedModel = assertAllowedFreeModel(
    params.model || "google/gemma-4-26b-a4b-it:free",
    "chat"
  );
  await ensureModelVerifiedFreeOnline(selectedModel, apiKey);

  const res = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: getOpenRouterHeaders(apiKey, true),
    body: JSON.stringify({
      model: selectedModel,
      messages: [
        {
          role: "system",
          content:
            params.language === "auto"
              ? "Return only a concise 3-to-5 word chat title in the same language as the prompt, with no quotes or trailing punctuation."
              : `Return only a concise 3-to-5 word chat title in ${params.language}, with no quotes or trailing punctuation.`,
        },
        { role: "user", content: params.prompt.slice(0, 300) },
      ],
      temperature: 0.3,
      max_tokens: 32,
      stream: false,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const { detail } = await parseOpenRouterErrorDetail(res);
    throw new Error(`OpenRouter title ${detail}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const title = (data.choices?.[0]?.message?.content ?? "New Chat")
    .replace(/^["']|["']$/g, "")
    .trim();
  return title.slice(0, 60) || "New Chat";
}

export interface OpenRouterConnectionTestResult {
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
  checkedAt: number;
  message: string;
}

export async function testOpenRouterConnection(params: {
  chatModel: string;
  visionModel: string;
}): Promise<OpenRouterConnectionTestResult> {
  const selectedChatModel = params.chatModel || "google/gemma-4-31b-it:free";
  const selectedVisionModel = params.visionModel || "google/gemma-4-31b-it:free";
  const checkedAt = Date.now();

  try {
    assertAllowedFreeModel(selectedChatModel, "chat");
  } catch (err) {
    return {
      ok: false,
      configured: isOpenRouterConfigured(),
      status: "error",
      selectedChatModel,
      httpStatusCode: 400,
      errorCode: "paid_model_blocked",
      checkedAt,
      message: err instanceof Error ? err.message : "Only verified free OpenRouter models are allowed.",
    };
  }

  if (!isOpenRouterConfigured()) {
    return {
      ok: false,
      configured: false,
      status: "not_configured",
      selectedChatModel,
      httpStatusCode: 400,
      errorCode: "not_configured",
      checkedAt,
      message:
        "OPENROUTER_API_KEY is missing in server Secrets. Add a free OpenRouter key in Settings > Secrets.",
    };
  }

  const apiKey = getOpenRouterApiKey();
  const startedAt = Date.now();

  try {
    // 1. Verify API key validity (/key) AND fetch verified $0 free catalog (/models)
    const [keyRes, freeIds] = await Promise.all([
      fetch(`${OPENROUTER_BASE_URL}/key`, {
        method: "GET",
        headers: getOpenRouterHeaders(apiKey, false),
        signal: AbortSignal.timeout(10000),
      }),
      fetchVerifiedFreeCatalog(apiKey),
    ]);

    if (!keyRes.ok) {
      const latencyMs = Date.now() - startedAt;
      const { errorCode, detail } = await parseOpenRouterErrorDetail(keyRes);
      const guidance =
        keyRes.status === 401
          ? " OpenRouter rejected OPENROUTER_API_KEY as invalid. Create a fresh API key at openrouter.ai/keys and update OPENROUTER_API_KEY in Secrets."
          : "";
      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: keyRes.status,
        errorCode,
        latencyMs,
        availableModelsCount: freeIds.size,
        availableModels: Array.from(freeIds).sort(),
        chatModelAvailable: freeIds.has(selectedChatModel),
        visionModelAvailable: freeIds.has(selectedVisionModel),
        checkedAt,
        message: `OpenRouter API key verification failed (${detail}).${guidance}`,
      };
    }

    const availableModels = Array.from(freeIds).sort();
    const chatModelAvailable = freeIds.has(selectedChatModel);
    const visionModelAvailable = freeIds.has(selectedVisionModel);

    // 2. Enforce model availability & $0 pricing BEFORE calling completions
    if (!chatModelAvailable) {
      const latencyMs = Date.now() - startedAt;
      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: 404,
        errorCode: "free_model_unavailable",
        latencyMs,
        availableModelsCount: freeIds.size,
        availableModels,
        chatModelAvailable: false,
        visionModelAvailable,
        checkedAt,
        message: `Selected free model "${selectedChatModel}" is not currently listed in OpenRouter's free $0 catalog (${freeIds.size} free models found).`,
      };
    }

    // 3. Send a real completion request to the verified free model
    const chatRes = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: getOpenRouterHeaders(apiKey, true),
      body: JSON.stringify({
        model: selectedChatModel,
        messages: [{ role: "user", content: "Reply with exactly: OPENROUTER_OK" }],
        temperature: 0,
        max_tokens: 32,
        stream: false,
      }),
      signal: AbortSignal.timeout(20000),
    });

    const latencyMs = Date.now() - startedAt;

    if (!chatRes.ok) {
      const { errorCode, detail } = await parseOpenRouterErrorDetail(chatRes);
      const guidance =
        chatRes.status === 401
          ? " OpenRouter rejected OPENROUTER_API_KEY as invalid."
          : chatRes.status === 402
            ? " OpenRouter reported insufficient free allowance or credits — paid billing remains disabled."
            : "";
      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: chatRes.status,
        errorCode,
        latencyMs,
        availableModelsCount: freeIds.size,
        availableModels,
        chatModelAvailable,
        visionModelAvailable,
        checkedAt,
        message: `OpenRouter free model test failed for ${selectedChatModel} (${detail}).${guidance}`,
      };
    }

    const chatData = (await chatRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const replyPreview = sanitizeErrorSummary(
      (chatData.choices?.[0]?.message?.content ?? "").trim()
    ).slice(0, 60);

    if (!replyPreview) {
      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: 502,
        errorCode: "empty_response",
        latencyMs,
        availableModelsCount: freeIds.size,
        availableModels,
        chatModelAvailable,
        visionModelAvailable,
        checkedAt,
        message: `OpenRouter returned HTTP ${chatRes.status} with an empty reply for ${selectedChatModel}.`,
      };
    }

    return {
      ok: true,
      configured: true,
      status: "connected",
      selectedChatModel,
      httpStatusCode: chatRes.status,
      testReplyPreview: replyPreview,
      latencyMs,
      availableModelsCount: freeIds.size,
      availableModels,
      chatModelAvailable,
      visionModelAvailable,
      checkedAt,
      message: `OpenRouter connected with free model ${selectedChatModel} (HTTP ${chatRes.status}, ${latencyMs} ms).`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    return {
      ok: false,
      configured: true,
      status: "error",
      selectedChatModel,
      httpStatusCode: 502,
      errorCode: "network_error",
      latencyMs,
      checkedAt,
      message: `Unable to reach OpenRouter API (${sanitizeErrorSummary(
        err instanceof Error ? err.message : String(err)
      )}).`,
    };
  }
}
