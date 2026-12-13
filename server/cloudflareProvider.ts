import crypto from "crypto";
import {
  ALLOWED_CLOUDFLARE_CHAT_MODELS,
  ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS,
  ALLOWED_CLOUDFLARE_VISION_MODELS,
  sanitizeErrorSummary,
} from "./adminStore";
import {
  classifyProviderFailure,
  type BackupChatMessage,
  type GeminiFailureCategory,
} from "./groqProvider";

const CLOUDFLARE_API_ROOT = "https://api.cloudflare.com/client/v4";
const ACCOUNT_ID_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;

const CLOUDFLARE_ACCOUNT_PLACEHOLDERS = new Set([
  "MY_CLOUDFLARE_ACCOUNT_ID",
  "YOUR_CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_ACCOUNT_ID",
  "REPLACE_ME",
  "ACCOUNT_ID",
]);

const CLOUDFLARE_TOKEN_PLACEHOLDERS = new Set([
  "MY_CLOUDFLARE_API_TOKEN",
  "YOUR_CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_API_TOKEN",
  "REPLACE_ME",
  "MY_API_TOKEN",
  "YOUR_API_TOKEN",
  "API_TOKEN",
]);

function readNormalizedEnvSecret(
  rawValue: string | undefined,
  prefixRegex: RegExp,
  placeholders: Set<string>,
  stripBearer = false
): string {
  let val = (rawValue || "").replace(/[\r\n]+/g, "").trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (prefixRegex.test(val)) {
    val = val.replace(prefixRegex, "").trim();
  }
  if (stripBearer) {
    val = val.replace(/^authorization\s*:\s*/i, "").trim();
    val = val.replace(/^bearer\s+/i, "").trim();
    val = val.replace(/^token\s*:\s*/i, "").trim();
  }
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  // Cloudflare Account IDs and API Tokens never contain whitespace
  val = val.replace(/\s+/g, "").trim();
  if (!val || placeholders.has(val.toUpperCase())) {
    return "";
  }
  return val;
}

function readNormalizedCloudflareAccountId(): string {
  let val = readNormalizedEnvSecret(
    process.env.CLOUDFLARE_ACCOUNT_ID,
    /^(?:cloudflare_account_id|account_id)\s*=\s*/i,
    CLOUDFLARE_ACCOUNT_PLACEHOLDERS,
    false
  );
  if (!val) return "";

  // Extract 32-hex Account ID cleanly if a Cloudflare R2/API/Dashboard URL was pasted
  const r2HostMatch = val.match(/^https?:\/\/([a-f0-9]{32})\.r2\.cloudflarestorage\.com(?:\/|$)/i);
  if (r2HostMatch) {
    return r2HostMatch[1].toLowerCase();
  }
  const pathAccountMatch = val.match(/cloudflare\.com\/(?:client\/v4\/)?accounts\/([a-f0-9]{32})(?:\/|$)/i);
  if (pathAccountMatch) {
    return pathAccountMatch[1].toLowerCase();
  }
  const dashMatch = val.match(/^https?:\/\/dash\.cloudflare\.com\/([a-f0-9]{32})(?:\/|$)/i);
  if (dashMatch) {
    return dashMatch[1].toLowerCase();
  }

  return val;
}

function readNormalizedCloudflareApiToken(): string {
  return readNormalizedEnvSecret(
    process.env.CLOUDFLARE_API_TOKEN,
    /^(?:cloudflare_api_token|api_token)\s*=\s*/i,
    CLOUDFLARE_TOKEN_PLACEHOLDERS,
    true
  );
}

export function getCloudflareCredentialsStatus(): {
  configured: boolean;
  accountIdConfigured: boolean;
  apiTokenConfigured: boolean;
} {
  const accountId = readNormalizedCloudflareAccountId();
  const apiToken = readNormalizedCloudflareApiToken();
  return {
    configured: Boolean(accountId && apiToken),
    accountIdConfigured: Boolean(accountId),
    apiTokenConfigured: Boolean(apiToken),
  };
}

export function isCloudflareConfigured(): boolean {
  return getCloudflareCredentialsStatus().configured;
}

export function getCloudflareCredentialsFingerprint(): string | null {
  const accountId = readNormalizedCloudflareAccountId();
  const apiToken = readNormalizedCloudflareApiToken();
  if (!accountId || !apiToken) return null;
  return crypto
    .createHash("sha256")
    .update(`${accountId}:${apiToken}`)
    .digest("hex")
    .slice(0, 12);
}

function getCloudflareCredentials(): { accountId: string; apiToken: string } {
  const accountId = readNormalizedCloudflareAccountId();
  const apiToken = readNormalizedCloudflareApiToken();
  if (!accountId || !apiToken) {
    const missing: string[] = [];
    if (!accountId) missing.push("CLOUDFLARE_ACCOUNT_ID");
    if (!apiToken) missing.push("CLOUDFLARE_API_TOKEN");
    throw new Error(
      `${missing.join(" and ")} must be configured in server Secrets.`
    );
  }
  if (!ACCOUNT_ID_REGEX.test(accountId)) {
    throw new Error("CLOUDFLARE_ACCOUNT_ID format is invalid (400).");
  }
  return { accountId, apiToken };
}

type CfContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

function buildCloudflareMessages(
  systemInstruction: string,
  history: BackupChatMessage[],
  includeImages: boolean
): Array<{ role: "system" | "user" | "assistant"; content: string | CfContentPart[] }> {
  // Keep up to 3 most recent images across conversation history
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

  const result: Array<{ role: "system" | "user" | "assistant"; content: string | CfContentPart[] }> = [];
  if (systemInstruction.trim()) {
    result.push({ role: "system", content: systemInstruction });
  }

  for (let idx = 0; idx < history.length; idx++) {
    const msg = history[idx];
    const hasImages = Boolean(msg.images && msg.images.length > 0);
    if (!msg.content?.trim() && !hasImages) continue;

    const imagesToAttach = allocatedCounts[idx];
    if (imagesToAttach > 0 && msg.role === "user" && msg.images) {
      const parts: CfContentPart[] = [];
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

async function parseCloudflareErrorDetail(response: Response): Promise<{
  errorCode: string;
  detail: string;
}> {
  let errorCode = `http_${response.status}`;
  let detail = `HTTP ${response.status}`;
  try {
    const body = (await response.json()) as {
      errors?: Array<{ message?: string; code?: number | string }>;
      error?: { message?: string; code?: string | number };
    };
    const rawCode = body.errors?.[0]?.code ?? body.error?.code;
    if (rawCode !== undefined && rawCode !== null && String(rawCode).trim()) {
      errorCode = sanitizeErrorSummary(String(rawCode));
    }
    const firstMsg = body.errors?.[0]?.message || body.error?.message;
    if (firstMsg) {
      detail = sanitizeErrorSummary(`HTTP ${response.status}: ${firstMsg}`);
    }
  } catch {
    // keep default status text
  }
  return { errorCode, detail };
}

export async function streamCloudflareChatCompletion(params: {
  messages: BackupChatMessage[];
  systemInstruction: string;
  chatModel: string;
  visionModel: string;
  temperature: number;
  maxOutputTokens: number;
  onTextChunk: (text: string) => void;
}): Promise<{ modelUsed: string }> {
  const { accountId, apiToken } = getCloudflareCredentials();
  const anyImages = params.messages.some((m) => m.images && m.images.length > 0);
  const selectedModel = anyImages
    ? new Set<string>(ALLOWED_CLOUDFLARE_VISION_MODELS).has(params.visionModel)
      ? params.visionModel
      : "@cf/meta/llama-4-scout-17b-16e-instruct"
    : new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(params.chatModel)
      ? params.chatModel
      : "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

  const cfMessages = buildCloudflareMessages(params.systemInstruction, params.messages, anyImages);

  const response = await fetch(
    `${CLOUDFLARE_API_ROOT}/accounts/${accountId}/ai/v1/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: cfMessages,
        temperature: Math.max(0, Math.min(2, params.temperature)),
        max_tokens: Math.max(256, Math.min(4096, params.maxOutputTokens)),
        stream: true,
      }),
      signal: AbortSignal.timeout(60000),
    }
  );

  if (!response.ok || !response.body) {
    const { detail } = await parseCloudflareErrorDetail(response);
    throw new Error(`Cloudflare ${detail}`);
  }

  const contentType = (response.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("application/json") && !contentType.includes("text/event-stream")) {
    const jsonBody = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      result?: { response?: string };
    };
    const fullText = jsonBody.choices?.[0]?.message?.content || jsonBody.result?.response || "";
    if (!fullText.trim()) {
      throw new Error("Cloudflare 502: empty completion response");
    }
    params.onTextChunk(fullText);
    return { modelUsed: selectedModel };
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
        choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
        response?: string;
        error?: { message?: string; code?: string | number };
      } | null = null;
      try {
        parsed = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string }; message?: { content?: string } }>;
          response?: string;
          error?: { message?: string; code?: string | number };
        };
      } catch {
        continue;
      }

      if (parsed?.error) {
        throw new Error(
          sanitizeErrorSummary(
            `Cloudflare stream error: ${parsed.error.code || parsed.error.message || "unknown"}`
          )
        );
      }

      const delta =
        parsed?.choices?.[0]?.delta?.content ??
        parsed?.choices?.[0]?.message?.content ??
        parsed?.response;
      if (delta) {
        emittedCount += delta.length;
        params.onTextChunk(delta);
      }
    }
  }

  if (emittedCount === 0) {
    throw new Error("Cloudflare 502: empty completion stream");
  }

  return { modelUsed: selectedModel };
}

export async function generateCloudflareTitle(params: {
  prompt: string;
  language: string;
  model?: string;
}): Promise<string> {
  const { accountId, apiToken } = getCloudflareCredentials();
  const selectedModel =
    params.model && new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(params.model)
      ? params.model
      : "@cf/meta/llama-3.1-8b-instruct";

  const res = await fetch(
    `${CLOUDFLARE_API_ROOT}/accounts/${accountId}/ai/v1/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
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
    }
  );

  if (!res.ok) {
    const { detail } = await parseCloudflareErrorDetail(res);
    throw new Error(`Cloudflare title ${detail}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    result?: { response?: string };
  };
  const rawTitle =
    data.choices?.[0]?.message?.content ?? data.result?.response ?? "New Chat";
  const title = rawTitle.replace(/^["']|["']$/g, "").trim();
  return title.slice(0, 60) || "New Chat";
}

export async function transcribeWithCloudflareWhisper(params: {
  audioBase64: string;
  language: string;
  model?: string;
}): Promise<string> {
  const { accountId, apiToken } = getCloudflareCredentials();
  const selectedModel =
    params.model && new Set<string>(ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS).has(params.model)
      ? params.model
      : "@cf/openai/whisper-large-v3-turbo";

  const audioInput =
    selectedModel === "@cf/openai/whisper"
      ? Array.from(Buffer.from(params.audioBase64, "base64"))
      : params.audioBase64;

  const payload: Record<string, unknown> = {
    audio: audioInput,
    task: "transcribe",
    vad_filter: true,
  };
  if (params.language && params.language !== "auto") {
    payload.language = params.language;
  }

  const res = await fetch(
    `${CLOUDFLARE_API_ROOT}/accounts/${accountId}/ai/run/${selectedModel}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    }
  );

  if (!res.ok) {
    const { detail } = await parseCloudflareErrorDetail(res);
    throw new Error(`Cloudflare transcription ${detail}`);
  }

  const data = (await res.json()) as {
    result?: { text?: string };
    text?: string;
  };
  return (data.result?.text ?? data.text ?? "").trim();
}

export interface CloudflareConnectionTestResult {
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
  checkedAt: number;
  message: string;
}

export async function testCloudflareConnection(params: {
  chatModel: string;
  visionModel: string;
  transcriptionModel: string;
}): Promise<CloudflareConnectionTestResult> {
  const selectedChatModel =
    params.chatModel && new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(params.chatModel)
      ? params.chatModel
      : "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const selectedVisionModel =
    params.visionModel && new Set<string>(ALLOWED_CLOUDFLARE_VISION_MODELS).has(params.visionModel)
      ? params.visionModel
      : "@cf/meta/llama-4-scout-17b-16e-instruct";
  const selectedTranscriptionModel =
    params.transcriptionModel &&
    new Set<string>(ALLOWED_CLOUDFLARE_TRANSCRIPTION_MODELS).has(params.transcriptionModel)
      ? params.transcriptionModel
      : "@cf/openai/whisper-large-v3-turbo";

  const checkedAt = Date.now();
  const creds = getCloudflareCredentialsStatus();
  if (!creds.configured) {
    const missing: string[] = [];
    if (!creds.accountIdConfigured) missing.push("CLOUDFLARE_ACCOUNT_ID");
    if (!creds.apiTokenConfigured) missing.push("CLOUDFLARE_API_TOKEN");
    return {
      ok: false,
      configured: false,
      status: "not_configured",
      selectedChatModel,
      httpStatusCode: 400,
      errorCode: "not_configured",
      checkedAt,
      message: `${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} missing in server Secrets. Configure both in Settings > Secrets.`,
    };
  }

  const accountId = readNormalizedCloudflareAccountId();
  const apiToken = readNormalizedCloudflareApiToken();
  const accountLooksHex32 = /^[a-f0-9]{32}$/i.test(accountId);
  const tokenLooksHex32 = /^[a-f0-9]{32}$/i.test(apiToken);

  if (!ACCOUNT_ID_REGEX.test(accountId) || !accountLooksHex32) {
    const swappedHint =
      tokenLooksHex32 && accountId.length >= 36
        ? " CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN appear to be swapped."
        : "";
    return {
      ok: false,
      configured: true,
      status: "error",
      selectedChatModel,
      httpStatusCode: 400,
      errorCode: tokenLooksHex32 && accountId.length >= 36 ? "swapped_credentials" : "invalid_account_id",
      checkedAt,
      message: `CLOUDFLARE_ACCOUNT_ID must be your 32-character hexadecimal Cloudflare Account ID.${swappedHint}`,
    };
  }

  const startedAt = Date.now();
  try {
    const fetchPage = async (page: number) =>
      fetch(
        `${CLOUDFLARE_API_ROOT}/accounts/${accountId}/ai/models/search?per_page=100&page=${page}`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${apiToken}`,
          },
          signal: AbortSignal.timeout(10000),
        }
      );

    // Run real chat completion inference + catalog discovery in parallel.
    // Catalog is optional enrichment; real chat inference determines connection health.
    const [chatRes, modelsRes] = await Promise.all([
      fetch(`${CLOUDFLARE_API_ROOT}/accounts/${accountId}/ai/v1/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: selectedChatModel,
          messages: [{ role: "user", content: "Reply with exactly: CLOUDFLARE_OK" }],
          temperature: 0,
          max_tokens: 32,
          stream: false,
        }),
        signal: AbortSignal.timeout(20000),
      }),
      fetchPage(1).catch(() => null),
    ]);

    const latencyMs = Date.now() - startedAt;

    let availableModelsCount: number | undefined;
    let chatModelAvailable: boolean | undefined;
    let visionModelAvailable: boolean | undefined;
    let transcriptionModelAvailable: boolean | undefined;
    let catalogDetail: { errorCode: string; detail: string; status: number } | null = null;

    if (modelsRes && modelsRes.ok) {
      try {
        const modelsData = (await modelsRes.json()) as {
          success?: boolean;
          result?: Array<{ name?: string }>;
          result_info?: { total_count?: number; total_pages?: number };
        };
        if (modelsData.success !== false) {
          const modelNames = new Set(
            (modelsData.result ?? []).map((m) => m.name).filter(Boolean) as string[]
          );
          const totalPages = Math.min(3, modelsData.result_info?.total_pages ?? 1);
          if (totalPages > 1) {
            const extraPages = await Promise.all(
              Array.from({ length: totalPages - 1 }, (_, idx) => fetchPage(idx + 2).catch(() => null))
            );
            for (const extraRes of extraPages) {
              if (extraRes && extraRes.ok) {
                const extraData = (await extraRes.json()) as { result?: Array<{ name?: string }> };
                for (const item of extraData.result ?? []) {
                  if (item.name) modelNames.add(item.name);
                }
              }
            }
          }
          availableModelsCount = modelsData.result_info?.total_count ?? modelNames.size;
          chatModelAvailable = modelNames.has(selectedChatModel);
          visionModelAvailable = modelNames.has(selectedVisionModel);
          transcriptionModelAvailable = modelNames.has(selectedTranscriptionModel);
        }
      } catch {
        // Optional catalog parse failure should not mask inference status
      }
    } else if (modelsRes && !modelsRes.ok) {
      const parsedCatalogErr = await parseCloudflareErrorDetail(modelsRes);
      catalogDetail = { ...parsedCatalogErr, status: modelsRes.status };
    }

    if (!chatRes.ok) {
      const { errorCode, detail } = await parseCloudflareErrorDetail(chatRes);

      // Probe Cloudflare's token verification endpoint (safe, no secret values returned)
      let tokenVerifyHint = "";
      let resolvedHttpStatus = chatRes.status;
      let resolvedErrorCode = errorCode;

      try {
        const verifyRes = await fetch(`${CLOUDFLARE_API_ROOT}/user/tokens/verify`, {
          method: "GET",
          headers: { Authorization: `Bearer ${apiToken}` },
          signal: AbortSignal.timeout(5000),
        });
        const verifyJson = (await verifyRes.json().catch(() => ({}))) as {
          success?: boolean;
          result?: { status?: string };
          errors?: Array<{ code?: number; message?: string; error_chain?: Array<{ code?: number; message?: string }> }>;
        };
        const chainCode = verifyJson.errors?.[0]?.error_chain?.[0]?.code ?? verifyJson.errors?.[0]?.code;
        if (verifyRes.ok && verifyJson.success && verifyJson.result?.status === "active") {
          tokenVerifyHint =
            " Your API token is active, so it likely lacks 'Account > Workers AI > Read & Edit' permissions or does not match CLOUDFLARE_ACCOUNT_ID.";
        } else if (chainCode === 6111 || chainCode === 6003 || catalogDetail?.errorCode === "9106") {
          resolvedErrorCode = String(chainCode || catalogDetail?.errorCode || errorCode);
          if (/^[a-f0-9]{37}$/i.test(apiToken)) {
            tokenVerifyHint =
              " CLOUDFLARE_API_TOKEN matches the 37-hex format of a Global API Key. Workers AI requires a scoped Cloudflare API Token (My Profile > API Tokens > Create Token with Workers AI Read + Edit), not a Global API Key.";
          } else if (/^[a-f0-9]{32}$/i.test(apiToken) || /^[a-f0-9]{64}$/i.test(apiToken)) {
            tokenVerifyHint =
              " CLOUDFLARE_API_TOKEN appears to be an R2 S3 key or Account ID rather than a Cloudflare Workers AI API Token. Workers AI does not use R2 buckets; create a Workers AI API Token in My Profile > API Tokens.";
          } else {
            tokenVerifyHint =
              " Cloudflare rejected CLOUDFLARE_API_TOKEN format (code 9106/6111: Invalid Authorization header format). Workers AI does not use R2 buckets; create a Cloudflare API Token (40+ chars) under My Profile > API Tokens with Account > Workers AI (Read + Edit) permissions, and paste only the raw token.";
          }
        } else if (chainCode === 1000 || chatRes.status === 401 || chatRes.status === 403) {
          tokenVerifyHint =
            " Cloudflare rejected CLOUDFLARE_API_TOKEN as invalid or missing Workers AI Read + Edit permissions for CLOUDFLARE_ACCOUNT_ID.";
        }
      } catch {
        if (chatRes.status === 401 || chatRes.status === 403) {
          tokenVerifyHint =
            " Verify CLOUDFLARE_API_TOKEN has Workers AI Read + Edit permissions and matches CLOUDFLARE_ACCOUNT_ID.";
        }
      }

      if (catalogDetail && catalogDetail.status === 400 && chatRes.status !== 400 && !resolvedErrorCode) {
        resolvedHttpStatus = catalogDetail.status;
        resolvedErrorCode = catalogDetail.errorCode;
      }

      return {
        ok: false,
        configured: true,
        status: "error",
        selectedChatModel,
        httpStatusCode: resolvedHttpStatus,
        errorCode: resolvedErrorCode,
        latencyMs,
        availableModelsCount,
        chatModelAvailable,
        visionModelAvailable,
        transcriptionModelAvailable,
        checkedAt,
        message: `Cloudflare Workers AI rejected request (${detail}${
          catalogDetail ? `; catalog HTTP ${catalogDetail.status} (${catalogDetail.errorCode})` : ""
        }).${tokenVerifyHint}`,
      };
    }

    const chatData = (await chatRes.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      result?: { response?: string };
    };
    const replyPreview = sanitizeErrorSummary(
      (chatData.choices?.[0]?.message?.content ?? chatData.result?.response ?? "").trim()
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
        availableModelsCount,
        chatModelAvailable,
        visionModelAvailable,
        transcriptionModelAvailable,
        checkedAt,
        message: `Cloudflare returned HTTP ${chatRes.status} with an empty reply from ${selectedChatModel}.`,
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
      availableModelsCount,
      chatModelAvailable: chatModelAvailable ?? true,
      visionModelAvailable,
      transcriptionModelAvailable,
      checkedAt,
      message: `Cloudflare Workers AI connected with ${selectedChatModel} (HTTP ${chatRes.status}, ${latencyMs} ms).`,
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
      message: `Unable to reach Cloudflare Workers AI (${sanitizeErrorSummary(
        err instanceof Error ? err.message : String(err)
      )}).`,
    };
  }
}

export interface CloudflareFailoverTestResult {
  ok: boolean;
  configured: boolean;
  simulatedChain: Array<"gemini" | "groq" | "openrouter">;
  simulatedErrorStatusCode: number;
  simulatedErrorCategory: GeminiFailureCategory;
  simulatedErrorSummary: string;
  failoverTriggered: boolean;
  handledByProvider: "cloudflare" | null;
  modelUsed?: string;
  responsePreview?: string;
  latencyMs?: number;
  httpStatusCode?: number;
  errorCode?: string;
  checkedAt: number;
  message: string;
}

export async function testCloudflareFailover(params: {
  cloudflareBackupEnabled: boolean;
  chatModel: string;
  visionModel: string;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<CloudflareFailoverTestResult> {
  const checkedAt = Date.now();
  const simulatedErrors = [
    classifyProviderFailure(
      Object.assign(new Error("503 UNAVAILABLE: Simulated temporary Gemini outage."), { status: 503 }),
      "Gemini"
    ),
    classifyProviderFailure(
      Object.assign(new Error("503 UNAVAILABLE: Simulated temporary Groq outage."), { status: 503 }),
      "Groq"
    ),
    classifyProviderFailure(
      Object.assign(new Error("503 UNAVAILABLE: Simulated temporary OpenRouter outage."), { status: 503 }),
      "OpenRouter"
    ),
  ];

  const selectedChatModel =
    params.chatModel && new Set<string>(ALLOWED_CLOUDFLARE_CHAT_MODELS).has(params.chatModel)
      ? params.chatModel
      : "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

  const creds = getCloudflareCredentialsStatus();

  if (!params.cloudflareBackupEnabled) {
    return {
      ok: false,
      configured: creds.configured,
      simulatedChain: ["gemini", "groq", "openrouter"],
      simulatedErrorStatusCode: 503,
      simulatedErrorCategory: simulatedErrors[0].category,
      simulatedErrorSummary:
        "Simulated HTTP 503 temporary errors across Gemini, Groq, and OpenRouter.",
      failoverTriggered: false,
      handledByProvider: null,
      httpStatusCode: 400,
      errorCode: "failover_disabled",
      checkedAt,
      message:
        "Automatic Cloudflare failover is currently turned off in AI Model Settings. Enable it to test failover.",
    };
  }

  if (!creds.configured) {
    const missing: string[] = [];
    if (!creds.accountIdConfigured) missing.push("CLOUDFLARE_ACCOUNT_ID");
    if (!creds.apiTokenConfigured) missing.push("CLOUDFLARE_API_TOKEN");
    return {
      ok: false,
      configured: false,
      simulatedChain: ["gemini", "groq", "openrouter"],
      simulatedErrorStatusCode: 503,
      simulatedErrorCategory: simulatedErrors[0].category,
      simulatedErrorSummary:
        "Simulated HTTP 503 temporary errors across Gemini, Groq, and OpenRouter.",
      failoverTriggered: false,
      handledByProvider: null,
      httpStatusCode: 400,
      errorCode: "not_configured",
      checkedAt,
      message: `${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} missing in server Secrets. Configure both before testing Cloudflare failover.`,
    };
  }

  const allEligible = simulatedErrors.every((c) => c.eligibleForBackup);
  if (!allEligible) {
    return {
      ok: false,
      configured: true,
      simulatedChain: ["gemini", "groq", "openrouter"],
      simulatedErrorStatusCode: 503,
      simulatedErrorCategory: "unknown",
      simulatedErrorSummary: "Simulated chain failed eligibility check.",
      failoverTriggered: false,
      handledByProvider: null,
      httpStatusCode: 500,
      errorCode: "classification_failed",
      checkedAt,
      message: "Failover simulation did not qualify for third backup routing.",
    };
  }

  const startedAt = Date.now();
  let collected = "";

  try {
    const { modelUsed } = await streamCloudflareChatCompletion({
      messages: [
        { role: "user", content: "My Cloudflare failover verification token is SYNEX-CF-99." },
        { role: "assistant", content: "Noted. Your Cloudflare failover verification token is SYNEX-CF-99." },
        {
          role: "user",
          content: "Confirm failover works by repeating my verification token and saying READY.",
        },
      ],
      systemInstruction:
        "You are SYNEX AI. Reply briefly in plain text using the exact context from the conversation.",
      chatModel: selectedChatModel,
      visionModel: params.visionModel || "@cf/meta/llama-4-scout-17b-16e-instruct",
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
        simulatedChain: ["gemini", "groq", "openrouter"],
        simulatedErrorStatusCode: 503,
        simulatedErrorCategory: simulatedErrors[0].category,
        simulatedErrorSummary:
          "Simulated HTTP 503 temporary errors across Gemini, Groq, and OpenRouter.",
        failoverTriggered: true,
        handledByProvider: null,
        modelUsed,
        latencyMs,
        httpStatusCode: 502,
        errorCode: "empty_response",
        checkedAt,
        message: "Failover routed to Cloudflare, but Cloudflare returned an empty response.",
      };
    }

    return {
      ok: true,
      configured: true,
      simulatedChain: ["gemini", "groq", "openrouter"],
      simulatedErrorStatusCode: 503,
      simulatedErrorCategory: simulatedErrors[0].category,
      simulatedErrorSummary:
        "Simulated HTTP 503 temporary errors across Gemini, Groq, and OpenRouter.",
      failoverTriggered: true,
      handledByProvider: "cloudflare",
      modelUsed,
      responsePreview,
      latencyMs,
      httpStatusCode: 200,
      checkedAt,
      message: `Failover verified: simulated Gemini/Groq/OpenRouter 503 automatically routed to Cloudflare Workers AI (${modelUsed}, ${latencyMs} ms).`,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const rawMsg = err instanceof Error ? err.message : String(err);
    const cfClass = classifyProviderFailure(err, "Cloudflare");
    const statusMatch = rawMsg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    const httpStatusCode = statusMatch ? Number(statusMatch[1]) : cfClass.statusCode;

    return {
      ok: false,
      configured: true,
      simulatedChain: ["gemini", "groq", "openrouter"],
      simulatedErrorStatusCode: 503,
      simulatedErrorCategory: simulatedErrors[0].category,
      simulatedErrorSummary:
        "Simulated HTTP 503 temporary errors across Gemini, Groq, and OpenRouter.",
      failoverTriggered: true,
      handledByProvider: null,
      modelUsed: selectedChatModel,
      latencyMs,
      httpStatusCode,
      errorCode: cfClass.category,
      checkedAt,
      message: `Failover triggered on simulated Gemini/Groq/OpenRouter 503, but Cloudflare failed (${sanitizeErrorSummary(rawMsg)}).`,
    };
  }
}
