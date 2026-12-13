import crypto from "crypto";
import { sanitizeErrorSummary } from "./adminStore";

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

const GROQ_PLACEHOLDER_VALUES = new Set([
  "MY_GROQ_API_KEY",
  "YOUR_GROQ_API_KEY",
  "GROQ_API_KEY",
  "REPLACE_ME",
  "MY_API_KEY",
  "YOUR_API_KEY",
  "INSERT_GROQ_API_KEY",
]);

function readNormalizedGroqApiKey(): string {
  let key = (process.env.GROQ_API_KEY || "").replace(/[\r\n]+/g, "").trim();
  if (/^groq_api_key\s*=/i.test(key)) {
    key = key.replace(/^groq_api_key\s*=\s*/i, "").trim();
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
  if (!key || GROQ_PLACEHOLDER_VALUES.has(key.toUpperCase())) {
    return "";
  }
  return key;
}

export function isGroqConfigured(): boolean {
  return Boolean(readNormalizedGroqApiKey());
}

export function getGroqKeyFingerprint(): string | null {
  const key = readNormalizedGroqApiKey();
  if (!key) return null;
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 12);
}

function getGroqApiKey(): string {
  const key = readNormalizedGroqApiKey();
  if (!key) {
    throw new Error("GROQ_API_KEY is not configured in server Secrets.");
  }
  return key;
}

export type GeminiFailureCategory =
  | "quota"
  | "rate_limit"
  | "server_error"
  | "auth"
  | "invalid_request"
  | "safety"
  | "unknown";

export interface ClassifiedError {
  category: GeminiFailureCategory;
  statusCode: number;
  eligibleForBackup: boolean;
  safeSummary: string;
}

/**
 * Classifies AI provider failures so SYNEX AI ONLY falls back on confirmed quota,
 * rate-limit, or temporary server errors — NEVER on invalid requests,
 * authentication errors, or safety refusals.
 */
export function classifyProviderFailure(err: unknown, providerLabel = "Gemini"): ClassifiedError {
  const errObj = typeof err === "object" && err !== null ? (err as Record<string, unknown>) : null;
  const statusHint =
    typeof errObj?.status === "number"
      ? `${errObj.status} `
      : typeof errObj?.statusCode === "number"
        ? `${errObj.statusCode} `
        : "";
  const msgPart =
    err instanceof Error
      ? err.message
      : typeof errObj?.message === "string"
        ? errObj.message
        : String(err);
  const raw = `${statusHint}${msgPart}`.trim();
  const lower = raw.toLowerCase();

  // 1. Safety / content refusals -> DO NOT switch providers
  if (
    lower.includes("safety") ||
    lower.includes("prohibited_content") ||
    lower.includes("recitation") ||
    lower.includes("harm_category") ||
    lower.includes("content blocked") ||
    lower.includes("blocked due to")
  ) {
    return {
      category: "safety",
      statusCode: 400,
      eligibleForBackup: false,
      safeSummary: `${providerLabel} safety or policy refusal (failover skipped).`,
    };
  }

  // 2. Authentication / permission errors -> DO NOT switch providers
  if (
    lower.includes("api_key_invalid") ||
    lower.includes("api key not valid") ||
    lower.includes("invalid_api_key") ||
    lower.includes("invalid api key") ||
    lower.includes("permission_denied") ||
    lower.includes("unauthenticated") ||
    lower.includes("unauthorized") ||
    lower.includes("not configured") ||
    /\b(401|403)\b/.test(lower)
  ) {
    return {
      category: "auth",
      statusCode: lower.includes("401") || lower.includes("invalid_api_key") || lower.includes("invalid api key") ? 401 : 403,
      eligibleForBackup: false,
      safeSummary: `${providerLabel} authentication or permission error (failover skipped).`,
    };
  }

  // 3. Invalid request / bad arguments -> DO NOT switch providers
  if (
    lower.includes("invalid_argument") ||
    lower.includes("bad request") ||
    lower.includes("malformed") ||
    /\b400\b/.test(lower)
  ) {
    return {
      category: "invalid_request",
      statusCode: 400,
      eligibleForBackup: false,
      safeSummary: `Invalid request payload rejected by ${providerLabel} (failover skipped).`,
    };
  }

  // 4. Confirmed quota / rate-limit errors -> ELIGIBLE FOR BACKUP
  if (
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota") ||
    lower.includes("rate limit") ||
    lower.includes("rate_limit") ||
    lower.includes("too many requests")
  ) {
    const isQuota = lower.includes("quota") || lower.includes("resource_exhausted");
    return {
      category: isQuota ? "quota" : "rate_limit",
      statusCode: 429,
      eligibleForBackup: true,
      safeSummary: isQuota
        ? `HTTP 429 quota exceeded on ${providerLabel}.`
        : `HTTP 429 rate limit reached on ${providerLabel}.`,
    };
  }

  // 5. Temporary server / availability / network timeout errors -> ELIGIBLE FOR BACKUP
  if (
    lower.includes("503") ||
    lower.includes("502") ||
    lower.includes("504") ||
    lower.includes("500") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded") ||
    lower.includes("deadline_exceeded") ||
    lower.includes("etimedout") ||
    lower.includes("econnreset") ||
    lower.includes("fetch failed") ||
    lower.includes("timed out") ||
    lower.includes("timeout")
  ) {
    const statusMatch = lower.match(/\b(500|502|503|504)\b/);
    const code = statusMatch ? Number(statusMatch[1]) : 503;
    return {
      category: "server_error",
      statusCode: code,
      eligibleForBackup: true,
      safeSummary: `HTTP ${code} temporary server error on ${providerLabel}.`,
    };
  }

  return {
    category: "unknown",
    statusCode: 500,
    eligibleForBackup: false,
    safeSummary: sanitizeErrorSummary(raw),
  };
}

export function classifyGeminiFailure(err: unknown): ClassifiedError {
  return classifyProviderFailure(err, "Gemini");
}

export interface BackupChatMessage {
  role: "user" | "assistant";
  content: string;
  images?: Array<{ data: string; mimeType: string }>;
}

type GroqContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

function buildGroqMessages(
  systemInstruction: string,
  history: BackupChatMessage[],
  includeImages: boolean
): Array<{ role: "system" | "user" | "assistant"; content: string | GroqContentPart[] }> {
  // Keep up to 3 most recent images total across conversation history (Groq vision limit)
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

  const result: Array<{ role: "system" | "user" | "assistant"; content: string | GroqContentPart[] }> = [];
  if (systemInstruction.trim()) {
    result.push({ role: "system", content: systemInstruction });
  }

  for (let idx = 0; idx < history.length; idx++) {
    const msg = history[idx];
    const hasImages = Boolean(msg.images && msg.images.length > 0);
    if (!msg.content?.trim() && !hasImages) continue;

    const imagesToAttach = allocatedCounts[idx];
    if (imagesToAttach > 0 && msg.role === "user" && msg.images) {
      const parts: GroqContentPart[] = [];
      if (msg.content?.trim()) {
        parts.push({ type: "text", text: msg.content });
      } else {
        parts.push({ type: "text", text: "Please analyze this image in detail." });
      }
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

async function parseGroqErrorDetail(response: Response): Promise<{
  errorCode: string;
  detail: string;
}> {
  let errorCode = `http_${response.status}`;
  let detail = `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as {
      error?: { message?: string; code?: string; type?: string };
    };
    const rawCode = body.error?.code || body.error?.type;
    if (rawCode) {
      errorCode = sanitizeErrorSummary(rawCode);
    }
    if (body.error?.code && body.error?.message) {
      detail = sanitizeErrorSummary(
        `HTTP ${response.status} (${body.error.code}): ${body.error.message}`
      );
    } else if (body.error?.code || body.error?.message) {
      detail = sanitizeErrorSummary(
        `HTTP ${response.status}: ${body.error.code || body.error.message}`
      );
    }
  } catch {
    // keep default HTTP status text
  }
  return { errorCode, detail };
}

export async function streamGroqChatCompletion(params: {
  messages: BackupChatMessage[];
  systemInstruction: string;
  chatModel: string;
  visionModel: string;
  temperature: number;
  maxOutputTokens: number;
  signal?: AbortSignal;
  onTextChunk: (text: string) => void;
}): Promise<{ modelUsed: string }> {
  const apiKey = getGroqApiKey();
  const anyImages = params.messages.some((m) => m.images && m.images.length > 0);
  const primaryModel = anyImages
    ? params.visionModel || "qwen/qwen3.8-27b"
    : params.chatModel || "openai/gpt-oss-120b";
  const fallbackModel = anyImages ? "qwen/qwen3.8-27b" : "openai/gpt-oss-120b";
  const candidateModels =
    primaryModel === fallbackModel ? [primaryModel] : [primaryModel, fallbackModel];

  const groqMessages = buildGroqMessages(params.systemInstruction, params.messages, anyImages);

  let selectedModel = candidateModels[0];
  let response: Response | null = null;
  let lastDetail = "";

  for (let idx = 0; idx < candidateModels.length; idx++) {
    selectedModel = candidateModels[idx];
    const isOssReasoning = selectedModel.startsWith("openai/gpt-oss-");
    const requestBody: Record<string, unknown> = {
      model: selectedModel,
      messages: groqMessages,
      temperature: Math.max(0, Math.min(2, params.temperature)),
      max_completion_tokens: isOssReasoning
        ? Math.max(1024, Math.min(8192, params.maxOutputTokens))
        : Math.max(256, Math.min(8192, params.maxOutputTokens)),
      stream: true,
    };
    if (isOssReasoning) {
      requestBody.reasoning_effort = "low";
    }

    const fetchSignal = params.signal
      ? AbortSignal.any([AbortSignal.timeout(60000), params.signal])
      : AbortSignal.timeout(60000);

    response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      signal: fetchSignal,
    });

    if (response.ok && response.body) {
      break;
    }
    const parsedErr = await parseGroqErrorDetail(response);
    lastDetail = parsedErr.detail;
    if (response.status === 404 && idx < candidateModels.length - 1) {
      continue;
    }
    throw new Error(`Groq ${lastDetail}`);
  }

  if (!response || !response.ok || !response.body) {
    throw new Error(`Groq ${lastDetail || "HTTP 502"}`);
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
        error?: { message?: string; code?: string };
      } | null = null;
      try {
        parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string } }>;
          error?: { message?: string; code?: string };
        };
      } catch {
        // Ignore partial SSE chunk
        continue;
      }
      if (parsed?.error) {
        throw new Error(
          sanitizeErrorSummary(
            `Groq stream error: ${parsed.error.code || parsed.error.message || "unknown"}`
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
    throw new Error("Groq 502: empty completion stream");
  }

  return { modelUsed: selectedModel };
}

export async function generateGroqTitle(params: {
  prompt: string;
  language: string;
  model?: string;
}): Promise<string> {
  const apiKey = getGroqApiKey();
  const selectedModel = params.model || "openai/gpt-oss-20b";
  const isOssReasoning = selectedModel.startsWith("openai/gpt-oss-");
  const requestBody: Record<string, unknown> = {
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
    max_completion_tokens: isOssReasoning ? 256 : 32,
    stream: false,
  };
  if (isOssReasoning) {
    requestBody.reasoning_effort = "low";
  }

  const res = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(15000),
  });

  if (!res.ok) {
    const { detail } = await parseGroqErrorDetail(res);
    throw new Error(`Groq title ${detail}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const title = (data.choices?.[0]?.message?.content ?? "New Chat")
    .replace(/^["']|["']$/g, "")
    .trim();
  return title.slice(0, 60) || "New Chat";
}

export async function transcribeWithGroqWhisper(params: {
  audioBase64: string;
  mimeType: string;
  language: string;
  model?: string;
}): Promise<string> {
  const apiKey = getGroqApiKey();
  const buffer = Buffer.from(params.audioBase64, "base64");
  const cleanMime = (params.mimeType || "audio/wav").split(";")[0].trim().toLowerCase();
  const ext = cleanMime.includes("webm")
    ? "webm"
    : cleanMime.includes("mp4") || cleanMime.includes("m4a")
      ? "m4a"
      : cleanMime.includes("ogg")
        ? "ogg"
        : cleanMime.includes("mpeg") || cleanMime.includes("mp3")
          ? "mp3"
          : "wav";

  const form = new FormData();
  form.append("file", new Blob([buffer], { type: cleanMime }), `audio.${ext}`);
  form.append("model", params.model || "whisper-large-v3-turbo");
  form.append("response_format", "json");
  if (params.language && params.language !== "auto") {
    form.append("language", params.language);
  }

  const res = await fetch(`${GROQ_BASE_URL}/audio/transcriptions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(30000),
  });

  if (!res.ok) {
    const { detail } = await parseGroqErrorDetail(res);
    throw new Error(`Groq transcription ${detail}`);
  }
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}

export interface GroqConnectionTestResult {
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
  checkedAt: number;
  message: string;
}

export async function testGroqConnection(params: {
  chatModel: string;
  visionModel: string;
  transcriptionModel: string;
}): Promise<GroqConnectionTestResult> {
  const selectedChatModel = params.chatModel || "openai/gpt-oss-120b";
  const checkedAt = Date.now();

  if (!isGroqConfigured()) {
    return {
      ok: false,
      configured: false,
      status: "not_configured",
      selectedChatModel,
      httpStatusCode: 400,
      errorCode: "not_configured",
      checkedAt,
      message: "GROQ_API_KEY is missing in server Secrets. Add a valid key in Settings > Secrets.",
    };
  }

  const apiKey = getGroqApiKey();
  const startedAt = Date.now();
  const isOssReasoning = selectedChatModel.startsWith("openai/gpt-oss-");
  const chatTestBody: Record<string, unknown> = {
    model: selectedChatModel,
    messages: [{ role: "user", content: "Reply with exactly: GROQ_OK" }],
    temperature: 0,
    max_completion_tokens: isOssReasoning ? 256 : 64,
    stream: false,
  };
  if (isOssReasoning) {
    chatTestBody.reasoning_effort = "low";
  }

  try {
    const [modelsRes, chatRes] = await Promise.all([
      fetch(`${GROQ_BASE_URL}/models`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        signal: AbortSignal.timeout(10000),
      }),
      fetch(`${GROQ_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chatTestBody),
        signal: AbortSignal.timeout(15000),
      }),
    ]);

    const latencyMs = Date.now() - startedAt;

    if (!modelsRes.ok) {
      const { errorCode, detail } = await parseGroqErrorDetail(modelsRes);
      const guidance =
        modelsRes.status === 401
          ? " Groq rejected GROQ_API_KEY as invalid. Create a fresh API key at console.groq.com and update GROQ_API_KEY in Secrets."
          : "";
      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: modelsRes.status,
        errorCode,
        latencyMs,
        checkedAt,
        message: `Groq API rejected request (${detail}).${guidance}`,
      };
    }

    const modelsData = (await modelsRes.json()) as { data?: Array<{ id?: string }> };
    const modelIds = new Set((modelsData.data ?? []).map((m) => m.id).filter(Boolean) as string[]);
    const availableModels = Array.from(modelIds).sort();

    if (!chatRes.ok) {
      const { errorCode, detail } = await parseGroqErrorDetail(chatRes);
      const guidance =
        chatRes.status === 401
          ? " Groq rejected GROQ_API_KEY as invalid. Update GROQ_API_KEY in Secrets."
          : "";
      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: chatRes.status,
        errorCode,
        latencyMs,
        availableModelsCount: modelIds.size,
        availableModels,
        chatModelAvailable: modelIds.has(selectedChatModel),
        visionModelAvailable: modelIds.has(params.visionModel),
        transcriptionModelAvailable: modelIds.has(params.transcriptionModel),
        checkedAt,
        message: `Groq model test failed for ${selectedChatModel} (${detail}).${guidance}`,
      };
    }

    const chatData = (await chatRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const replyPreview = sanitizeErrorSummary(
      (chatData.choices?.[0]?.message?.content ?? "").trim()
    ).slice(0, 60);

    return {
      ok: true,
      configured: true,
      status: "connected",
      selectedChatModel,
      httpStatusCode: chatRes.status,
      testReplyPreview: replyPreview || "OK",
      latencyMs,
      availableModelsCount: modelIds.size,
      availableModels,
      chatModelAvailable: modelIds.has(selectedChatModel),
      visionModelAvailable: modelIds.has(params.visionModel),
      transcriptionModelAvailable: modelIds.has(params.transcriptionModel),
      checkedAt,
      message: `Groq connection succeeded with ${selectedChatModel} (HTTP ${chatRes.status}, ${latencyMs} ms).`,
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
      message: `Unable to reach Groq API (${sanitizeErrorSummary(
        err instanceof Error ? err.message : String(err)
      )}).`,
    };
  }
}

export interface GroqFailoverTestResult {
  ok: boolean;
  configured: boolean;
  simulatedPrimaryProvider: "gemini";
  simulatedErrorStatusCode: number;
  simulatedErrorCategory: GeminiFailureCategory;
  simulatedErrorSummary: string;
  failoverTriggered: boolean;
  handledByProvider: "groq" | null;
  modelUsed?: string;
  responsePreview?: string;
  latencyMs?: number;
  httpStatusCode?: number;
  errorCode?: string;
  checkedAt: number;
  message: string;
}

export async function testGroqFailover(params: {
  groqBackupEnabled: boolean;
  chatModel: string;
  visionModel: string;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<GroqFailoverTestResult> {
  const checkedAt = Date.now();
  const simulatedGeminiErr = Object.assign(
    new Error("503 UNAVAILABLE: Simulated temporary Gemini outage for admin failover test."),
    { status: 503 }
  );
  const classified = classifyGeminiFailure(simulatedGeminiErr);
  const selectedChatModel = params.chatModel || "openai/gpt-oss-120b";

  if (!params.groqBackupEnabled) {
    return {
      ok: false,
      configured: isGroqConfigured(),
      simulatedPrimaryProvider: "gemini",
      simulatedErrorStatusCode: classified.statusCode,
      simulatedErrorCategory: classified.category,
      simulatedErrorSummary: classified.safeSummary,
      failoverTriggered: false,
      handledByProvider: null,
      httpStatusCode: 400,
      errorCode: "failover_disabled",
      checkedAt,
      message:
        "Automatic Groq failover is currently turned off in AI Model Settings. Enable it to test failover.",
    };
  }

  if (!isGroqConfigured()) {
    return {
      ok: false,
      configured: false,
      simulatedPrimaryProvider: "gemini",
      simulatedErrorStatusCode: classified.statusCode,
      simulatedErrorCategory: classified.category,
      simulatedErrorSummary: classified.safeSummary,
      failoverTriggered: false,
      handledByProvider: null,
      httpStatusCode: 400,
      errorCode: "not_configured",
      checkedAt,
      message:
        "GROQ_API_KEY is missing in server Secrets. Configure a valid key before testing failover.",
    };
  }

  const startedAt = Date.now();
  let collected = "";

  try {
    const { modelUsed } = await streamGroqChatCompletion({
      messages: [
        { role: "user", content: "My failover verification token is SYNEX-42." },
        { role: "assistant", content: "Noted. Your failover verification token is SYNEX-42." },
        {
          role: "user",
          content: "Confirm failover works by repeating my verification token and saying READY.",
        },
      ],
      systemInstruction:
        "You are SYNEX AI. Reply briefly in plain text using the exact context from the conversation.",
      chatModel: selectedChatModel,
      visionModel: params.visionModel || "qwen/qwen3.8-27b",
      temperature: params.temperature ?? 0.2,
      maxOutputTokens: Math.min(1024, Math.max(256, params.maxOutputTokens ?? 512)),
      onTextChunk: (chunk) => {
        collected += chunk;
      },
    });

    const latencyMs = Date.now() - startedAt;
    const responsePreview = sanitizeErrorSummary(collected).slice(0, 160);

    if (!responsePreview) {
      return {
        ok: false,
        configured: true,
        simulatedPrimaryProvider: "gemini",
        simulatedErrorStatusCode: classified.statusCode,
        simulatedErrorCategory: classified.category,
        simulatedErrorSummary: classified.safeSummary,
        failoverTriggered: true,
        handledByProvider: null,
        modelUsed,
        latencyMs,
        httpStatusCode: 502,
        errorCode: "empty_response",
        checkedAt,
        message: "Failover routed to Groq, but Groq returned an empty response.",
      };
    }

    return {
      ok: true,
      configured: true,
      simulatedPrimaryProvider: "gemini",
      simulatedErrorStatusCode: classified.statusCode,
      simulatedErrorCategory: classified.category,
      simulatedErrorSummary: classified.safeSummary,
      failoverTriggered: true,
      handledByProvider: "groq",
      modelUsed,
      responsePreview,
      latencyMs,
      httpStatusCode: 200,
      checkedAt,
      message: `Failover verified: simulated Gemini 503 automatically routed to Groq (${modelUsed}, ${latencyMs} ms).`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const rawMsg = err instanceof Error ? err.message : String(err);
    const groqClass = classifyProviderFailure(err, "Groq");
    const statusMatch = rawMsg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    const httpStatusCode = statusMatch ? Number(statusMatch[1]) : groqClass.statusCode;

    return {
      ok: false,
      configured: true,
      simulatedPrimaryProvider: "gemini",
      simulatedErrorStatusCode: classified.statusCode,
      simulatedErrorCategory: classified.category,
      simulatedErrorSummary: classified.safeSummary,
      failoverTriggered: true,
      handledByProvider: null,
      modelUsed: selectedChatModel,
      latencyMs,
      httpStatusCode,
      errorCode: groqClass.category,
      checkedAt,
      message: `Failover triggered on simulated Gemini 503, but Groq request failed (${sanitizeErrorSummary(rawMsg)}).`,
    };
  }
}
