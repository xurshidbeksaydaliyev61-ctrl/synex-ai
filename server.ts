import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import crypto from "crypto";
import {
  appendAuditLog,
  checkAndConsumeUserQuota,
  getUserQuotaSnapshot,
  loadStore,
  recordProviderError,
  recordServerUsage,
  refundUserQuota,
  saveStore,
  scheduleStoreSave,
} from "./server/adminStore";
import { registerAdminAndPublicRoutes } from "./server/adminRoutes";
import { registerPaymentRoutes } from "./server/paymentRoutes";
import { injectSeoHeadTags, registerSeoRoutes } from "./server/seoRoutes";
import {
  requireUserAuth,
  verifyUserToken,
  type UserAuthenticatedRequest,
} from "./server/userAuth";
import {
  CAPACITOR_ALLOWED_ORIGINS,
  isTrustedRequestOrigin,
  parseCookies,
  USER_SESSION_COOKIE,
} from "./server/cookies";
import {
  classifyGeminiFailure,
  classifyProviderFailure,
  generateGroqTitle,
  getGroqKeyFingerprint,
  isGroqConfigured,
  streamGroqChatCompletion,
  testGroqConnection,
  transcribeWithGroqWhisper,
} from "./server/groqProvider";
import {
  generateOpenRouterTitle,
  getOpenRouterKeyFingerprint,
  isOpenRouterConfigured,
  streamOpenRouterChatCompletion,
  testOpenRouterConnection,
} from "./server/openrouterProvider";
import {
  generateCloudflareTitle,
  getCloudflareCredentialsFingerprint,
  isCloudflareConfigured,
  streamCloudflareChatCompletion,
  testCloudflareConnection,
  transcribeWithCloudflareWhisper,
} from "./server/cloudflareProvider";
import {
  detectConversationLanguageSwitch,
  detectDominantLanguage,
  type DetectedLanguageInfo,
} from "./server/languageDetection";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getBetaGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please add it in Settings > Secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const ai = process.env.GEMINI_API_KEY ? getGeminiClient() : null;
const betaAi = process.env.GEMINI_API_KEY ? getBetaGeminiClient() : null;

function ensureAi(): GoogleGenAI {
  return ai ?? getGeminiClient();
}

function ensureBetaAi(): GoogleGenAI {
  return betaAi ?? getBetaGeminiClient();
}

function buildSystemInstruction(
  language: string,
  responseStyle = "balanced",
  customInstructions = "",
  options?: {
    detected?: DetectedLanguageInfo;
    languageSwitched?: boolean;
    fixedMode?: boolean;
  }
): string {
  const fixedLanguageDirective: Record<string, string> = {
    uz: "Respond in natural, modern, grammatically accurate Uzbek (O'zbek tili, Latin script unless the user writes in Cyrillic). Be clear, helpful, and well-structured.",
    ru: "Respond in natural, articulate, grammatically accurate Russian (Русский язык). Be clear, helpful, and well-structured.",
    en: "Respond in clear, articulate, helpful English.",
    tr: "Respond in natural, fluent Turkish (Türkçe).",
    kk: "Respond in natural, fluent Kazakh (Қазақ тілі).",
    ar: "Respond in natural, clear, grammatically accurate Arabic (العربية).",
  };

  const styleDirective: Record<string, string> = {
    balanced: "Provide well-balanced, clear, and practical answers.",
    concise: "Keep answers concise, direct, and easy to scan without unnecessary filler.",
    detailed: "Provide thorough, step-by-step, comprehensive explanations with helpful examples.",
  };

  const isFixed = Boolean(options?.fixedMode && language && language !== "auto");
  const detected = options?.detected;
  const languageSwitched = Boolean(options?.languageSwitched);

  let langRule: string;
  if (isFixed) {
    langRule =
      fixedLanguageDirective[language] ??
      `Respond naturally and fluently in ${language}.`;
    langRule += " Do NOT translate the user's question unless explicitly requested.";
  } else if (detected?.confident) {
    langRule = [
      `STRICT LANGUAGE POLICY: The dominant language of the user's LATEST message is ${detected.label}.`,
      `Always respond in natural, fluent ${detected.label}.`,
      languageSwitched
        ? `CRITICAL SWITCH NOTICE: The user switched languages in their latest message. Immediately switch your response language to ${detected.label} and do NOT keep responding in the language of earlier turns.`
        : "Do NOT default to or stay in a previously used language if it differs from the user's latest message.",
      `If the user's message mixes multiple languages, reply exclusively in the dominant language (${detected.label}).`,
      "Do NOT translate the user's question unless explicitly requested.",
    ].join(" ");
  } else {
    langRule = [
      "STRICT LANGUAGE POLICY: Automatically detect the dominant language of the user's LATEST message (Uzbek, Russian, English, Turkish, Arabic, Kazakh, Spanish, French, German, or any other language) and respond naturally and fluently in that exact same language.",
      "If the user switches languages during a conversation, immediately switch your response language to match their latest message and do NOT keep responding in the previously used language.",
      "If the user mixes multiple languages in one message, respond in the dominant language.",
      "Do NOT translate the user's question unless explicitly requested.",
    ].join(" ");
  }

  const parts = [
    "You are SYNEX AI, a modern, intelligent, multilingual AI assistant.",
    langRule,
    styleDirective[responseStyle] ?? styleDirective.balanced,
    "Format responses cleanly using Markdown when helpful (structured headings, concise lists, and fenced code blocks with language tags for programming code).",
    "When analyzing uploaded images, inspect details carefully and provide accurate, insightful observations.",
    "Never invent fake system metrics or claim capabilities you do not have.",
  ];

  const cleanCustom = customInstructions.trim().slice(0, 600);
  if (cleanCustom) {
    parts.push(`User preferences and context: ${cleanCustom}`);
  }

  if (!isFixed) {
    parts.push(
      detected?.confident
        ? `Final reminder: Write your entire response in ${detected.label}, overriding the language of custom instructions or earlier conversation turns.`
        : "Final reminder: Always match the dominant language of the user's latest message, overriding the language of custom instructions or earlier conversation turns."
    );
  }

  return parts.join(" ");
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes("503") || lower.includes("unavailable") || lower.includes("high demand")) {
    return {
      status: 503,
      message: "The AI service is temporarily busy. Please try again in a few seconds.",
    };
  }
  if (lower.includes("429") || lower.includes("resource_exhausted") || lower.includes("quota")) {
    return {
      status: 429,
      message:
        "API quota exceeded. Please wait a moment or check your API key in Settings > Secrets.",
    };
  }
  if (lower.includes("403") || lower.includes("permission_denied")) {
    return {
      status: 403,
      message:
        "Permission denied for the configured API key. Please verify your API key in Settings > Secrets.",
    };
  }
  if (lower.includes("api_key_invalid") || lower.includes("api key not valid")) {
    return {
      status: 400,
      message: "Invalid Gemini API key. Please check your key in Settings > Secrets.",
    };
  }
  if (lower.includes("not_found") || lower.includes("404")) {
    return {
      status: 404,
      message: "The requested AI model was not found.",
    };
  }
  return {
    status: 500,
    message: raw || "An unexpected error occurred while communicating with SYNEX AI.",
  };
}

function isTransientError(err: unknown): boolean {
  const lower = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("429") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota")
  );
}

interface IncomingChatMessage {
  role: "user" | "assistant";
  content: string;
  images?: Array<{ data: string; mimeType: string }>;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "25mb" }));

  // Trusted native Capacitor WebView CORS support for /api/* (never wildcard)
  app.use("/api", (req, res, next) => {
    res.setHeader("Vary", "Origin");
    const origin = String(req.headers.origin || "").trim();
    if (origin && CAPACITOR_ALLOWED_ORIGINS.has(origin.toLowerCase())) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
      res.setHeader("Access-Control-Max-Age", "600");
      if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
      }
    } else if (req.method === "OPTIONS" && origin && !isTrustedRequestOrigin(req, origin).trusted) {
      res.status(403).end();
      return;
    }
    next();
  });

  // SEO routes (robots.txt, sitemap.xml, GSC verification, X-Robots-Tag for private routes)
  registerSeoRoutes(app);

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "SYNEX AI" });
  });

  // Public runtime config + Admin authentication & management routes
  registerAdminAndPublicRoutes(app);
  registerPaymentRoutes(app);

  // Track active per-user chat streams to prevent accidental duplicate submissions
  const activeChatStreams = new Map<string, { requestId: string; startedAt: number }>();

  // Streaming multilingual chat + multimodal image analysis
  app.post("/api/chat/stream", requireUserAuth, async (req: UserAuthenticatedRequest, res) => {
    const store = loadStore();
    const userId = req.userSession!.sub;
    const {
      messages,
      language = "auto",
      responseLanguageMode,
      responseStyle = "balanced",
      customInstructions = "",
      clientRequestId,
    } = req.body as {
      messages?: IncomingChatMessage[];
      language?: string;
      responseLanguageMode?: "auto" | "fixed";
      responseStyle?: string;
      customInstructions?: string;
      clientRequestId?: string;
    };

    if (store.adminSettings.maintenanceMode && req.userSession!.role !== "admin") {
      res.status(503).json({
        error: store.adminSettings.maintenanceMessage || "SYNEX AI is temporarily in maintenance mode.",
      });
      return;
    }

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: "Messages array is required." });
      return;
    }

    const existingStream = activeChatStreams.get(userId);
    if (existingStream && Date.now() - existingStream.startedAt < 90_000) {
      res.status(409).json({
        error: "A response is already being generated. Please wait for it to finish.",
        code: "DUPLICATE_IN_FLIGHT",
      });
      return;
    }

    const requestId =
      typeof clientRequestId === "string" && clientRequestId.trim()
        ? clientRequestId.trim().slice(0, 80)
        : crypto.randomUUID();
    activeChatStreams.set(userId, { requestId, startedAt: Date.now() });

    const lastMsg = messages[messages.length - 1];
    const imageCountInMessage = Array.isArray(lastMsg?.images) ? lastMsg.images.length : 0;
    const hasImagesInTurn = imageCountInMessage > 0;

    // Atomic backend check & consumption BEFORE processing any AI request
    const quotaCheck = checkAndConsumeUserQuota(userId, {
      messages: 1,
      imageAnalyses: hasImagesInTurn ? 1 : 0,
      imageCountInMessage,
    });
    if (!quotaCheck.allowed) {
      if (activeChatStreams.get(userId)?.requestId === requestId) {
        activeChatStreams.delete(userId);
      }
      res.status(quotaCheck.statusCode).json({
        error: quotaCheck.error,
        code: quotaCheck.code,
        limitType: quotaCheck.limitType,
        used: quotaCheck.used,
        limit: quotaCheck.limit,
        resetAt: quotaCheck.resetAt,
        quota: quotaCheck.quota,
      });
      return;
    }

    req.socket?.setNoDelay(true);
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.write(": stream-open\n\n");

    const upstreamAbort = new AbortController();
    let clientDisconnected = false;
    const onResponseClose = () => {
      if (!res.writableEnded) {
        clientDisconnected = true;
        upstreamAbort.abort();
      }
      if (activeChatStreams.get(userId)?.requestId === requestId) {
        activeChatStreams.delete(userId);
      }
    };
    res.on("close", onResponseClose);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (clientDisconnected || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    let emittedAnyChunk = false;

    let providerErrorAlreadyLogged = false;
    try {
      const client = ensureAi();

      const contents = messages
        .filter((m) => m.content?.trim() || (m.images && m.images.length > 0))
        .map((m) => {
          const parts: Array<
            { text: string } | { inlineData: { data: string; mimeType: string } }
          > = [];

          if (m.images && m.images.length > 0) {
            for (const img of m.images) {
              const cleanBase64 = img.data.includes(",")
                ? img.data.split(",")[1]
                : img.data;
              parts.push({
                inlineData: {
                  data: cleanBase64,
                  mimeType: (img.mimeType || "image/png").split(";")[0],
                },
              });
            }
          }

          if (m.content?.trim()) {
            parts.push({ text: m.content });
          } else if (parts.length > 0) {
            parts.push({ text: "Please analyze this image in detail." });
          }

          return {
            role: m.role === "assistant" ? "model" : "user",
            parts,
          };
        });

      const isFixedLanguage =
        responseLanguageMode === "fixed"
          ? Boolean(language && language !== "auto")
          : responseLanguageMode !== "auto" && Boolean(language && language !== "auto");

      const lastUserText =
        [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
      const detectedLang = !isFixedLanguage
        ? detectDominantLanguage(lastUserText, messages)
        : undefined;
      const languageSwitched =
        !isFixedLanguage && detectedLang
          ? detectConversationLanguageSwitch(messages, detectedLang)
          : false;

      const baseInstruction = buildSystemInstruction(
        language,
        responseStyle,
        customInstructions,
        {
          detected: detectedLang,
          languageSwitched,
          fixedMode: isFixedLanguage,
        }
      );
      const systemInstruction = store.aiConfig.globalSystemPromptAppend
        ? `${baseInstruction} ${store.aiConfig.globalSystemPromptAppend}`
        : baseInstruction;

      const primaryModel = store.aiConfig.chatModel || "gemini-4-hydrogen";
      const fallbackModel = store.aiConfig.fallbackChatModel || "gemini-3.1-flash-lite";
      const groqReady = Boolean(store.aiConfig.groqBackupEnabled && isGroqConfigured());
      // When Groq backup is enabled, avoid redundant secondary Gemini retries after a primary failure/quota error
      const candidateModels =
        primaryModel === fallbackModel || groqReady
          ? [primaryModel]
          : [primaryModel, fallbackModel];
      let streamed = false;
      let lastError: unknown = null;

      for (let i = 0; i < candidateModels.length; i++) {
        if (clientDisconnected) break;
        const model = candidateModels[i];
        emittedAnyChunk = false;
        try {
          const responseStream = await client.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction,
              temperature: store.aiConfig.temperature,
              maxOutputTokens: store.aiConfig.maxOutputTokens,
              abortSignal: upstreamAbort.signal,
            },
          });

          for await (const chunk of responseStream) {
            if (clientDisconnected) break;
            const finishReason = chunk.candidates?.[0]?.finishReason;
            if (
              finishReason === "SAFETY" ||
              finishReason === "PROHIBITED_CONTENT" ||
              finishReason === "RECITATION"
            ) {
              throw new Error(`Response blocked due to safety policy (${finishReason}).`);
            }
            if (chunk.text) {
              emittedAnyChunk = true;
              sendEvent({ text: chunk.text });
            }
          }
          streamed = true;
          break;
        } catch (err) {
          if (clientDisconnected || upstreamAbort.signal.aborted) {
            streamed = true;
            break;
          }
          lastError = err;
          if (emittedAnyChunk) {
            throw err;
          }
          const classified = classifyGeminiFailure(err);
          // Do not retry/switch on invalid requests, auth failures, or safety refusals
          if (!classified.eligibleForBackup) {
            throw err;
          }
          // Skip redundant secondary Gemini retry on confirmed quota/rate-limit errors
          if (classified.category === "quota" || classified.category === "rate_limit") {
            break;
          }
        }
      }

      if (!streamed && lastError && !clientDisconnected) {
        const classified = classifyGeminiFailure(lastError);
        const canTryGroq =
          classified.eligibleForBackup &&
          store.aiConfig.groqBackupEnabled &&
          isGroqConfigured() &&
          !(
            store.lastGroqStatus?.status === "error" &&
            (store.lastGroqStatus.httpStatusCode === 401 ||
              store.lastGroqStatus.httpStatusCode === 403) &&
            store.lastGroqStatus.keyFingerprint === getGroqKeyFingerprint()
          );
        const canTryOpenRouter =
          classified.eligibleForBackup &&
          store.aiConfig.openrouterBackupEnabled &&
          isOpenRouterConfigured() &&
          !(
            store.lastOpenRouterStatus?.status === "error" &&
            (store.lastOpenRouterStatus.httpStatusCode === 401 ||
              store.lastOpenRouterStatus.httpStatusCode === 403) &&
            store.lastOpenRouterStatus.keyFingerprint === getOpenRouterKeyFingerprint()
          );
        const canTryCloudflare =
          classified.eligibleForBackup &&
          store.aiConfig.cloudflareBackupEnabled &&
          isCloudflareConfigured() &&
          !(
            store.lastCloudflareStatus?.status === "error" &&
            (store.lastCloudflareStatus.httpStatusCode === 401 ||
              store.lastCloudflareStatus.httpStatusCode === 403) &&
            store.lastCloudflareStatus.credentialsFingerprint ===
              getCloudflareCredentialsFingerprint()
          );

        recordProviderError({
          provider: "gemini",
          operation: "chat",
          category: classified.category,
          statusCode: classified.statusCode,
          summary: classified.safeSummary,
          switchedToBackup: canTryGroq || canTryOpenRouter || canTryCloudflare,
        });
        providerErrorAlreadyLogged = true;

        if (!canTryGroq && !canTryOpenRouter && !canTryCloudflare) {
          throw lastError;
        }

        let tryOpenRouter = !canTryGroq && canTryOpenRouter;
        let tryCloudflare = !canTryGroq && !canTryOpenRouter && canTryCloudflare;

        if (canTryGroq) {
          try {
            await streamGroqChatCompletion({
              messages,
              systemInstruction,
              chatModel: store.aiConfig.groqChatModel,
              visionModel: store.aiConfig.groqVisionModel,
              temperature: store.aiConfig.temperature,
              maxOutputTokens: store.aiConfig.maxOutputTokens,
              signal: upstreamAbort.signal,
              onTextChunk: (text) => {
                emittedAnyChunk = true;
                sendEvent({ text });
              },
            });
            streamed = true;
          } catch (groqErr) {
            const groqClass = classifyProviderFailure(groqErr, "Groq");
            const fallbackToOpenRouter =
              !emittedAnyChunk && groqClass.eligibleForBackup && canTryOpenRouter;
            const fallbackToCloudflare =
              !emittedAnyChunk &&
              groqClass.eligibleForBackup &&
              !fallbackToOpenRouter &&
              canTryCloudflare;
            recordProviderError({
              provider: "groq",
              operation: "chat",
              category: groqClass.category,
              statusCode: groqClass.statusCode,
              summary: groqClass.safeSummary,
              switchedToBackup: fallbackToOpenRouter || fallbackToCloudflare,
            });
            if (groqClass.category === "auth") {
              const freshStore = loadStore();
              freshStore.lastGroqStatus = {
                ok: false,
                configured: isGroqConfigured(),
                status: "error",
                selectedChatModel: store.aiConfig.groqChatModel,
                httpStatusCode: groqClass.statusCode,
                errorCode: "invalid_api_key",
                message:
                  "Groq rejected GROQ_API_KEY during live failover (HTTP 401/403). Update GROQ_API_KEY in Secrets.",
                checkedAt: Date.now(),
                keyFingerprint: getGroqKeyFingerprint(),
              };
              scheduleStoreSave(freshStore);
            }
            if (!fallbackToOpenRouter && !fallbackToCloudflare) {
              throw lastError;
            }
            tryOpenRouter = fallbackToOpenRouter;
            tryCloudflare = fallbackToCloudflare;
          }
        }

        if (!streamed && tryOpenRouter && !clientDisconnected) {
          try {
            await streamOpenRouterChatCompletion({
              messages,
              systemInstruction,
              chatModel: store.aiConfig.openrouterChatModel,
              visionModel: store.aiConfig.openrouterVisionModel,
              temperature: store.aiConfig.temperature,
              maxOutputTokens: store.aiConfig.maxOutputTokens,
              signal: upstreamAbort.signal,
              onTextChunk: (text) => {
                emittedAnyChunk = true;
                sendEvent({ text });
              },
            });
            streamed = true;
          } catch (orErr) {
            const orClass = classifyProviderFailure(orErr, "OpenRouter");
            const fallbackToCloudflare =
              !emittedAnyChunk && orClass.eligibleForBackup && canTryCloudflare;
            recordProviderError({
              provider: "openrouter",
              operation: "chat",
              category: orClass.category,
              statusCode: orClass.statusCode,
              summary: orClass.safeSummary,
              switchedToBackup: fallbackToCloudflare,
            });
            if (orClass.category === "auth") {
              const freshStore = loadStore();
              freshStore.lastOpenRouterStatus = {
                ok: false,
                configured: isOpenRouterConfigured(),
                status: "error",
                selectedChatModel: store.aiConfig.openrouterChatModel,
                httpStatusCode: orClass.statusCode,
                errorCode: "invalid_api_key",
                message:
                  "OpenRouter rejected OPENROUTER_API_KEY during live failover (HTTP 401/403). Update OPENROUTER_API_KEY in Secrets.",
                checkedAt: Date.now(),
                keyFingerprint: getOpenRouterKeyFingerprint(),
              };
              scheduleStoreSave(freshStore);
            }
            if (!fallbackToCloudflare) {
              throw lastError;
            }
            tryCloudflare = true;
          }
        }

        if (!streamed && tryCloudflare && !clientDisconnected) {
          try {
            await streamCloudflareChatCompletion({
              messages,
              systemInstruction,
              chatModel: store.aiConfig.cloudflareChatModel,
              visionModel: store.aiConfig.cloudflareVisionModel,
              temperature: store.aiConfig.temperature,
              maxOutputTokens: store.aiConfig.maxOutputTokens,
              onTextChunk: (text) => {
                emittedAnyChunk = true;
                sendEvent({ text });
              },
            });
            streamed = true;
          } catch (cfErr) {
            const cfClass = classifyProviderFailure(cfErr, "Cloudflare");
            recordProviderError({
              provider: "cloudflare",
              operation: "chat",
              category: cfClass.category,
              statusCode: cfClass.statusCode,
              summary: cfClass.safeSummary,
              switchedToBackup: false,
            });
            if (cfClass.category === "auth") {
              const freshStore = loadStore();
              freshStore.lastCloudflareStatus = {
                ok: false,
                configured: isCloudflareConfigured(),
                status: "error",
                selectedChatModel: store.aiConfig.cloudflareChatModel,
                httpStatusCode: cfClass.statusCode,
                errorCode: "invalid_credentials",
                message:
                  "Cloudflare rejected CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN during live failover (HTTP 401/403). Update Cloudflare Secrets.",
                checkedAt: Date.now(),
                credentialsFingerprint: getCloudflareCredentialsFingerprint(),
              };
              scheduleStoreSave(freshStore);
            }
            throw lastError;
          }
        }
      }

      if (!clientDisconnected) {
        sendEvent({
          done: true,
          quota: getUserQuotaSnapshot(userId),
          detectedLanguage: detectedLang?.code ?? language,
          detectedLanguageLabel: detectedLang?.label,
        });
        res.end();
      }
    } catch (err) {
      if (clientDisconnected || upstreamAbort.signal.aborted) {
        if (!emittedAnyChunk) {
          refundUserQuota(userId, {
            messages: 1,
            imageAnalyses: hasImagesInTurn ? 1 : 0,
          });
        }
        if (!res.writableEnded) res.end();
      } else {
        if (!emittedAnyChunk) {
          refundUserQuota(userId, {
            messages: 1,
            imageAnalyses: hasImagesInTurn ? 1 : 0,
          });
        }
        if (!providerErrorAlreadyLogged) {
          const classified = classifyGeminiFailure(err);
          recordProviderError({
            provider: "gemini",
            operation: "chat",
            category: classified.category,
            statusCode: classified.statusCode,
            summary: classified.safeSummary,
            switchedToBackup: false,
          });
        }
        recordServerUsage({ errorsDelta: 1 });
        const formatted = formatGeminiError(err);
        sendEvent({
          error: formatted.message,
          status: formatted.status,
          quota: getUserQuotaSnapshot(userId),
        });
        res.end();
      }
    } finally {
      res.off("close", onResponseClose);
      if (activeChatStreams.get(userId)?.requestId === requestId) {
        activeChatStreams.delete(userId);
      }
    }
  });

  // Auto-generate a concise title for a conversation
  app.post("/api/chat/title", requireUserAuth, async (req: UserAuthenticatedRequest, res) => {
    const store = loadStore();
    const { prompt, language = "auto", responseLanguageMode } = req.body as {
      prompt?: string;
      language?: string;
      responseLanguageMode?: "auto" | "fixed";
    };
    if (!prompt?.trim()) {
      res.json({ title: "New Chat" });
      return;
    }
    const useFixedTitleLang =
      responseLanguageMode === "fixed"
        ? Boolean(language && language !== "auto")
        : responseLanguageMode !== "auto" && Boolean(language && language !== "auto");
    const detectedTitleLang = !useFixedTitleLang ? detectDominantLanguage(prompt) : undefined;
    const effectiveTitleLang = useFixedTitleLang
      ? language
      : detectedTitleLang?.confident
        ? detectedTitleLang.label
        : "auto";
    try {
      const client = ensureAi();
      const response = await client.models.generateContent({
        model: store.aiConfig.titleModel || "gemini-3.1-flash-lite",
        contents: `Generate a concise 3-to-5 word chat title in the same language as this prompt (no quotes, no punctuation at the end): "${prompt.slice(0, 300)}"`,
        config: {
          systemInstruction:
            effectiveTitleLang === "auto"
              ? "Return only the short title in the prompt's language."
              : `Return only the short title in ${effectiveTitleLang}.`,
        },
      });
      const title = (response.text ?? "New Chat").replace(/^["']|["']$/g, "").trim();
      res.json({ title: title.slice(0, 60) || "New Chat" });
    } catch (err) {
      const classified = classifyGeminiFailure(err);
      if (classified.eligibleForBackup) {
        let shouldTryOpenRouter =
          store.aiConfig.openrouterBackupEnabled &&
          isOpenRouterConfigured() &&
          !(
            store.lastOpenRouterStatus?.status === "error" &&
            (store.lastOpenRouterStatus.httpStatusCode === 401 ||
              store.lastOpenRouterStatus.httpStatusCode === 403) &&
            store.lastOpenRouterStatus.keyFingerprint === getOpenRouterKeyFingerprint()
          );
        let shouldTryCf =
          store.aiConfig.cloudflareBackupEnabled &&
          isCloudflareConfigured() &&
          !(
            store.lastCloudflareStatus?.status === "error" &&
            (store.lastCloudflareStatus.httpStatusCode === 401 ||
              store.lastCloudflareStatus.httpStatusCode === 403) &&
            store.lastCloudflareStatus.credentialsFingerprint ===
              getCloudflareCredentialsFingerprint()
          );
        if (store.aiConfig.groqBackupEnabled && isGroqConfigured()) {
          try {
            const titleModel =
              store.aiConfig.groqChatModel === "openai/gpt-oss-120b"
                ? "openai/gpt-oss-20b"
                : store.aiConfig.groqChatModel;
            const backupTitle = await generateGroqTitle({
              prompt,
              language: effectiveTitleLang,
              model: titleModel,
            });
            res.json({ title: backupTitle });
            return;
          } catch (groqErr) {
            const groqClass = classifyProviderFailure(groqErr, "Groq");
            shouldTryOpenRouter = shouldTryOpenRouter && groqClass.eligibleForBackup;
            shouldTryCf = shouldTryCf && groqClass.eligibleForBackup;
          }
        }
        if (shouldTryOpenRouter) {
          try {
            const orTitle = await generateOpenRouterTitle({
              prompt,
              language: effectiveTitleLang,
              model: store.aiConfig.openrouterChatModel,
            });
            res.json({ title: orTitle });
            return;
          } catch (orErr) {
            const orClass = classifyProviderFailure(orErr, "OpenRouter");
            shouldTryCf = shouldTryCf && orClass.eligibleForBackup;
          }
        }
        if (shouldTryCf) {
          try {
            const cfTitle = await generateCloudflareTitle({ prompt, language: effectiveTitleLang });
            res.json({ title: cfTitle });
            return;
          } catch {
            // fall through to default title
          }
        }
      }
      res.json({ title: "New Chat" });
    }
  });

  // Pre-recorded audio transcription for voice dictation in chat input
  app.post("/api/transcribe", requireUserAuth, async (req: UserAuthenticatedRequest, res) => {
    const userId = req.userSession!.sub;
    let voiceConsumed = false;
    try {
      const store = loadStore();
      const {
        audioData,
        mimeType = "audio/webm",
        language = "auto",
      } = req.body as {
        audioData?: string;
        mimeType?: string;
        language?: string;
      };

      if (store.adminSettings.maintenanceMode && req.userSession!.role !== "admin") {
        res.status(503).json({
          error: store.adminSettings.maintenanceMessage || "SYNEX AI is temporarily in maintenance mode.",
        });
        return;
      }

      if (!audioData) {
        res.status(400).json({ error: "Audio data is required." });
        return;
      }

      const quotaCheck = checkAndConsumeUserQuota(userId, { voiceActions: 1 });
      if (!quotaCheck.allowed) {
        res.status(quotaCheck.statusCode).json({
          error: quotaCheck.error,
          code: quotaCheck.code,
          limitType: quotaCheck.limitType,
          used: quotaCheck.used,
          limit: quotaCheck.limit,
          resetAt: quotaCheck.resetAt,
          quota: quotaCheck.quota,
        });
        return;
      }
      voiceConsumed = true;

      const cleanBase64 = audioData.includes(",") ? audioData.split(",")[1] : audioData;
      const cleanMime = mimeType.split(";")[0].trim() || "audio/webm";
      const client = ensureAi();

      const langNames: Record<string, string> = {
        uz: "Uzbek",
        ru: "Russian",
        en: "English",
        tr: "Turkish",
        kk: "Kazakh",
      };

      const langHint =
        language === "auto" || !langNames[language]
          ? "Listen carefully to this audio clip. Output ONLY the exact spoken words transcribed as plain text in the spoken language (Uzbek, Russian, English, or other). Do not add commentary or timestamps. If there is only silence or background noise with no spoken words, output exactly: [NO_SPEECH]"
          : `Listen carefully to this audio clip. The speaker is likely speaking ${langNames[language]}. Output ONLY the exact spoken words transcribed as plain text. Do not add commentary or timestamps. If there is only silence or background noise with no spoken words, output exactly: [NO_SPEECH]`;

      const preferredTrans = store.aiConfig.transcriptionModel || "gemini-4-hydrogen";
      const groqTransReady = Boolean(store.aiConfig.groqBackupEnabled && isGroqConfigured());
      const modelsToTry =
        preferredTrans === "gemini-3.1-flash-lite"
          ? groqTransReady
            ? ["gemini-3.1-flash-lite"]
            : ["gemini-3.1-flash-lite", "gemini-4-hydrogen"]
          : groqTransReady
            ? [preferredTrans]
            : [preferredTrans, "gemini-3.1-flash-lite"];
      let transcriptText = "";
      let lastErr: unknown = null;

      for (let i = 0; i < modelsToTry.length; i++) {
        const model = modelsToTry[i];
        try {
          const response = await client.models.generateContent({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMime,
                    data: cleanBase64,
                  },
                },
                { text: langHint },
              ],
            },
          });
          transcriptText = (response.text ?? "").trim();
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
          const classified = classifyGeminiFailure(err);
          if (!classified.eligibleForBackup) {
            throw err;
          }
          if (classified.category === "quota" || classified.category === "rate_limit") {
            break;
          }
        }
      }

      if (lastErr) {
        const classified = classifyGeminiFailure(lastErr);
        const canTryGroq =
          classified.eligibleForBackup &&
          store.aiConfig.groqBackupEnabled &&
          isGroqConfigured();
        const canTryCloudflare =
          classified.eligibleForBackup &&
          store.aiConfig.cloudflareBackupEnabled &&
          isCloudflareConfigured();

        recordProviderError({
          provider: "gemini",
          operation: "transcribe",
          category: classified.category,
          statusCode: classified.statusCode,
          summary: classified.safeSummary,
          switchedToBackup: canTryGroq || canTryCloudflare,
        });

        if (!canTryGroq && !canTryCloudflare) {
          throw lastErr;
        }

        let tryCloudflare = !canTryGroq && canTryCloudflare;
        let transcribed = false;

        if (canTryGroq) {
          try {
            transcriptText = await transcribeWithGroqWhisper({
              audioBase64: cleanBase64,
              mimeType: cleanMime,
              language,
              model: store.aiConfig.groqTranscriptionModel,
            });
            transcribed = true;
          } catch (groqErr) {
            const groqClass = classifyProviderFailure(groqErr, "Groq");
            const fallbackToCloudflare = groqClass.eligibleForBackup && canTryCloudflare;
            recordProviderError({
              provider: "groq",
              operation: "transcribe",
              category: groqClass.category,
              statusCode: groqClass.statusCode,
              summary: groqClass.safeSummary,
              switchedToBackup: fallbackToCloudflare,
            });
            if (groqClass.category === "auth") {
              const freshStore = loadStore();
              freshStore.lastGroqStatus = {
                ok: false,
                configured: isGroqConfigured(),
                status: "error",
                selectedChatModel: store.aiConfig.groqChatModel,
                httpStatusCode: groqClass.statusCode,
                errorCode: "invalid_api_key",
                message:
                  "Groq rejected GROQ_API_KEY during transcription failover (HTTP 401/403). Update GROQ_API_KEY in Secrets.",
                checkedAt: Date.now(),
                keyFingerprint: getGroqKeyFingerprint(),
              };
              saveStore(freshStore);
            }
            if (!fallbackToCloudflare) {
              throw lastErr;
            }
            tryCloudflare = true;
          }
        }

        if (!transcribed && tryCloudflare) {
          try {
            transcriptText = await transcribeWithCloudflareWhisper({
              audioBase64: cleanBase64,
              language,
              model: store.aiConfig.cloudflareTranscriptionModel,
            });
          } catch (cfErr) {
            const cfClass = classifyProviderFailure(cfErr, "Cloudflare");
            recordProviderError({
              provider: "cloudflare",
              operation: "transcribe",
              category: cfClass.category,
              statusCode: cfClass.statusCode,
              summary: cfClass.safeSummary,
              switchedToBackup: false,
            });
            if (cfClass.category === "auth") {
              const freshStore = loadStore();
              freshStore.lastCloudflareStatus = {
                ok: false,
                configured: isCloudflareConfigured(),
                status: "error",
                selectedChatModel: store.aiConfig.cloudflareChatModel,
                httpStatusCode: cfClass.statusCode,
                errorCode: "invalid_credentials",
                message:
                  "Cloudflare rejected credentials during transcription failover (HTTP 401/403). Update Cloudflare Secrets.",
                checkedAt: Date.now(),
                credentialsFingerprint: getCloudflareCredentialsFingerprint(),
              };
              saveStore(freshStore);
            }
            throw lastErr;
          }
        }
      }

      if (transcriptText === "[NO_SPEECH]" || transcriptText.includes("[NO_SPEECH]")) {
        transcriptText = "";
      }

      res.json({ text: transcriptText, quota: getUserQuotaSnapshot(userId) });
    } catch (err) {
      if (voiceConsumed) {
        refundUserQuota(userId, { voiceActions: 1 });
      }
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Text-to-Speech for reading assistant responses aloud
  app.post("/api/tts", requireUserAuth, async (req: UserAuthenticatedRequest, res) => {
    const userId = req.userSession!.sub;
    let voiceConsumed = false;
    try {
      const store = loadStore();
      const {
        text,
        voiceName = "Zephyr",
        voiceStyle = "natural",
      } = req.body as {
        text?: string;
        voiceName?: string;
        voiceStyle?: string;
      };

      if (!store.aiConfig.ttsEnabled) {
        res.status(403).json({ error: "Neural voice synthesis is disabled by the administrator." });
        return;
      }
      if (store.adminSettings.maintenanceMode && req.userSession!.role !== "admin") {
        res.status(503).json({
          error: store.adminSettings.maintenanceMessage || "SYNEX AI is temporarily in maintenance mode.",
        });
        return;
      }

      if (!text?.trim()) {
        res.status(400).json({ error: "Text is required for speech synthesis." });
        return;
      }

      const quotaCheck = checkAndConsumeUserQuota(userId, { voiceActions: 1 });
      if (!quotaCheck.allowed) {
        res.status(quotaCheck.statusCode).json({
          error: quotaCheck.error,
          code: quotaCheck.code,
          limitType: quotaCheck.limitType,
          used: quotaCheck.used,
          limit: quotaCheck.limit,
          resetAt: quotaCheck.resetAt,
          quota: quotaCheck.quota,
        });
        return;
      }
      voiceConsumed = true;

      const client = ensureBetaAi();
      const plainText = text
        .replace(/```[\s\S]*?```/g, " code snippet ")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[#*_~>-]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 1800);

      const stylePrompts: Record<string, string> = {
        natural: "Warm, natural, conversational assistant voice",
        clear: "Clear, crisp, articulate professional presenter",
        calm: "Calm, steady, soothing studio narrator",
        energetic: "Upbeat, expressive, engaging assistant voice",
      };

      const response = await client.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: plainText,
                speechMetadata: {
                  style: stylePrompts[voiceStyle] ?? stylePrompts.natural,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        if (voiceConsumed) {
          refundUserQuota(userId, { voiceActions: 1 });
        }
        res.status(502).json({ error: "Speech synthesis returned no audio." });
        return;
      }

      res.json({
        audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
        quota: getUserQuotaSnapshot(userId),
      });
    } catch (err) {
      if (voiceConsumed) {
        refundUserQuota(userId, { voiceActions: 1 });
      }
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Vite dev middleware or production static build
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });

    app.get("*", async (req, res, next) => {
      const urlPath = (req.originalUrl || "/").split("?")[0] || "/";
      const isStaticOrAsset =
        urlPath.startsWith("/api/") ||
        urlPath.startsWith("/src/") ||
        urlPath.startsWith("/assets/") ||
        urlPath.startsWith("/@") ||
        urlPath.startsWith("/node_modules/") ||
        /\.[a-zA-Z0-9]{1,16}$/.test(urlPath);

      if (isStaticOrAsset) {
        return next();
      }

      try {
        const indexPath = path.resolve(__dirname, "index.html");
        const template = fs.readFileSync(indexPath, "utf8");
        const transformed = await vite.transformIndexHtml(req.originalUrl, template);
        const html = injectSeoHeadTags(transformed, req);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).end(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir, { index: false }));
    app.get("*", (req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        const rawHtml = fs.readFileSync(indexHtml, "utf8");
        const html = injectSeoHeadTags(rawHtml, req);
        res.status(200).set({ "Content-Type": "text/html; charset=utf-8" }).send(html);
      } else {
        res.status(404).send("Build not found. Run npm run build first.");
      }
    });
  }

  const server = http.createServer(app);

  // Real-Time Voice Chat WebSocket (/api/live)
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    let pathname = "/";
    try {
      const parsed = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
      pathname = parsed.pathname;
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== "/api/live") {
      socket.destroy();
      return;
    }

    const origin = String(request.headers.origin || "").trim();
    if (origin && !isTrustedRequestOrigin(request, origin).trusted) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit("connection", ws, request);
    });
  });

  wss.on("connection", async (clientWs: WebSocket, req: http.IncomingMessage) => {
    const store = loadStore();
    const url = new URL(req.url || "/api/live", `http://${req.headers.host || "localhost"}`);
    const language = url.searchParams.get("lang") || "auto";
    const voiceName = url.searchParams.get("voice") || "Zephyr";

    let liveSession: Awaited<ReturnType<GoogleGenAI["live"]["connect"]>> | null = null;
    let closed = false;
    let authedUserId: string | null = null;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    if (!store.aiConfig.voiceChatEnabled) {
      sendSafe({
        error: "Live voice conversation is disabled by the administrator.",
      });
      clientWs.close();
      return;
    }

    const startLiveWithUser = async (userId: string, role: "user" | "admin") => {
      const currentStore = loadStore();
      if (currentStore.adminSettings.maintenanceMode && role !== "admin") {
        sendSafe({
          error:
            currentStore.adminSettings.maintenanceMessage ||
            "SYNEX AI is temporarily in maintenance mode.",
        });
        clientWs.close();
        return;
      }

      const quotaCheck = checkAndConsumeUserQuota(userId, { voiceActions: 1 });
      if (!quotaCheck.allowed) {
        sendSafe({
          error: quotaCheck.error || "Daily voice limit reached.",
          code: quotaCheck.code,
          resetAt: quotaCheck.resetAt,
          quota: quotaCheck.quota,
        });
        clientWs.close();
        return;
      }

      let connected = false;
      try {
        const client = ensureBetaAi();
        const systemInstruction = [
          buildSystemInstruction(language, "balanced", "", {
            fixedMode: Boolean(language && language !== "auto"),
          }),
          "You are in a live spoken voice conversation. Keep replies natural, conversational, concise, and avoid reading raw markdown symbols aloud.",
        ].join(" ");

        liveSession = await client.live.connect({
          model: "gemini-4-live",
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction,
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendSafe({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendSafe({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendSafe({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                sendSafe({ interrupted: true });
              }
              if (content?.turnComplete) {
                sendSafe({ turnComplete: true });
              }
            },
            onerror: (err) => {
              const formatted = formatGeminiError(err);
              sendSafe({ error: formatted.message });
            },
            onclose: () => {
              if (!closed) {
                sendSafe({ closed: true });
              }
            },
          },
        });
        connected = true;
        sendSafe({ ready: true, quota: getUserQuotaSnapshot(userId) });
      } catch (err) {
        if (!connected) {
          refundUserQuota(userId, { voiceActions: 1 });
        }
        const formatted = formatGeminiError(err);
        sendSafe({ error: formatted.message });
        clientWs.close();
      }
    };

    const authTimeout = setTimeout(() => {
      if (!authedUserId && !closed) {
        sendSafe({
          error: "Authentication required. Please sign in to start live voice chat.",
          code: "AUTH_REQUIRED",
        });
        clientWs.close();
      }
    }, 6000);

    // Authenticate automatically from HttpOnly session cookie sent on trusted WebSocket upgrade
    const wsOriginCheck = isTrustedRequestOrigin(req);
    const wsCookies = parseCookies(req.headers.cookie);
    const wsCookieToken = (wsCookies[USER_SESSION_COOKIE] || "").trim();
    if (wsCookieToken && wsOriginCheck.trusted) {
      const cookiePayload = verifyUserToken(wsCookieToken, false);
      if (cookiePayload) {
        authedUserId = cookiePayload.sub;
        clearTimeout(authTimeout);
        void startLiveWithUser(cookiePayload.sub, cookiePayload.role);
      }
    }

    clientWs.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          token?: string;
          audio?: string;
          text?: string;
        };

        if (!authedUserId) {
          if (msg.type === "auth" && typeof msg.token === "string") {
            const payload = verifyUserToken(msg.token);
            if (!payload) {
              clearTimeout(authTimeout);
              sendSafe({
                error: "Your session has expired. Please sign in again.",
                code: "AUTH_INVALID",
              });
              clientWs.close();
              return;
            }
            authedUserId = payload.sub;
            clearTimeout(authTimeout);
            void startLiveWithUser(payload.sub, payload.role);
          }
          return;
        }

        if (!liveSession) return;
        if (msg.audio) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        } else if (msg.text) {
          liveSession.sendClientContent({
            turns: [{ role: "user", parts: [{ text: msg.text }] }],
            turnComplete: true,
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    clientWs.on("close", () => {
      closed = true;
      clearTimeout(authTimeout);
      try {
        liveSession?.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    });
  });

  async function verifyGroqOnStartup(): Promise<void> {
    try {
      const currentStore = loadStore();
      const configured = isGroqConfigured();
      if (!configured) {
        if (currentStore.lastGroqStatus !== null) {
          currentStore.lastGroqStatus = null;
          saveStore(currentStore);
        }
        return;
      }
      const fp = getGroqKeyFingerprint();
      const needsCheck =
        !currentStore.lastGroqStatus ||
        currentStore.lastGroqStatus.keyFingerprint !== fp ||
        !currentStore.lastGroqStatus.ok;
      if (!needsCheck) return;

      let result = await testGroqConnection({
        chatModel: currentStore.aiConfig.groqChatModel,
        visionModel: currentStore.aiConfig.groqVisionModel,
        transcriptionModel: currentStore.aiConfig.groqTranscriptionModel,
      });

      const latestStore = loadStore();
      if (!result.ok && result.httpStatusCode === 404 && result.availableModels?.length) {
        const preferredOrder = [
          "openai/gpt-oss-120b",
          "qwen/qwen3.8-27b",
          "openai/gpt-oss-20b",
          "llama-3.3-70b-versatile",
          "llama-3.1-8b-instant",
        ];
        const accessibleModel = preferredOrder.find((m) => result.availableModels!.includes(m));
        if (accessibleModel && accessibleModel !== latestStore.aiConfig.groqChatModel) {
          latestStore.aiConfig.groqChatModel = accessibleModel;
          saveStore(latestStore);
          result = await testGroqConnection({
            chatModel: accessibleModel,
            visionModel: latestStore.aiConfig.groqVisionModel,
            transcriptionModel: latestStore.aiConfig.groqTranscriptionModel,
          });
        }
      }

      latestStore.lastGroqStatus = {
        ...result,
        keyFingerprint: getGroqKeyFingerprint(),
      };
      appendAuditLog(
        latestStore,
        latestStore.ownerEmail,
        "GROQ_STARTUP_VERIFIED",
        `${result.status.toUpperCase()} (${result.selectedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
      );
      saveStore(latestStore);
    } catch {
      // Non-fatal startup check
    }
  }

  async function verifyOpenRouterOnStartup(): Promise<void> {
    try {
      const currentStore = loadStore();
      const configured = isOpenRouterConfigured();
      if (!configured) {
        if (currentStore.lastOpenRouterStatus !== null) {
          currentStore.lastOpenRouterStatus = null;
          saveStore(currentStore);
        }
        return;
      }
      const fp = getOpenRouterKeyFingerprint();
      const needsCheck =
        !currentStore.lastOpenRouterStatus ||
        currentStore.lastOpenRouterStatus.keyFingerprint !== fp ||
        !currentStore.lastOpenRouterStatus.ok;
      if (!needsCheck) return;

      const result = await testOpenRouterConnection({
        chatModel: currentStore.aiConfig.openrouterChatModel,
        visionModel: currentStore.aiConfig.openrouterVisionModel,
      });

      const latestStore = loadStore();
      latestStore.lastOpenRouterStatus = {
        ...result,
        keyFingerprint: getOpenRouterKeyFingerprint(),
      };
      appendAuditLog(
        latestStore,
        latestStore.ownerEmail,
        "OPENROUTER_STARTUP_VERIFIED",
        `${result.status.toUpperCase()} (${result.selectedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
      );
      saveStore(latestStore);
    } catch {
      // Non-fatal startup check
    }
  }

  async function verifyCloudflareOnStartup(): Promise<void> {
    try {
      const currentStore = loadStore();
      const configured = isCloudflareConfigured();
      if (!configured) {
        if (currentStore.lastCloudflareStatus !== null) {
          currentStore.lastCloudflareStatus = null;
          saveStore(currentStore);
        }
        return;
      }
      const fp = getCloudflareCredentialsFingerprint();
      const needsCheck =
        !currentStore.lastCloudflareStatus ||
        currentStore.lastCloudflareStatus.credentialsFingerprint !== fp ||
        !currentStore.lastCloudflareStatus.ok;
      if (!needsCheck) return;

      const result = await testCloudflareConnection({
        chatModel: currentStore.aiConfig.cloudflareChatModel,
        visionModel: currentStore.aiConfig.cloudflareVisionModel,
        transcriptionModel: currentStore.aiConfig.cloudflareTranscriptionModel,
      });

      const latestStore = loadStore();
      latestStore.lastCloudflareStatus = {
        ...result,
        credentialsFingerprint: getCloudflareCredentialsFingerprint(),
      };
      appendAuditLog(
        latestStore,
        latestStore.ownerEmail,
        "CLOUDFLARE_STARTUP_VERIFIED",
        `${result.status.toUpperCase()} (${result.selectedChatModel}, HTTP ${result.httpStatusCode ?? "-"}): ${result.message}`
      );
      saveStore(latestStore);
    } catch {
      // Non-fatal startup check
    }
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`SYNEX AI server listening on http://0.0.0.0:${PORT}`);
    void verifyGroqOnStartup();
    void verifyOpenRouterOnStartup();
    void verifyCloudflareOnStartup();
  });
}

startServer().catch((err) => {
  console.error("Failed to start SYNEX AI server:", err);
  process.exit(1);
});
