import crypto from "crypto";
import {
  activateVerifiedProSubscription,
  appendAuditLog,
  findUserById,
  loadStore,
  revokeVerifiedProSubscription,
  saveStore,
  type CheckoutOrder,
  type CheckoutPaymentMethod,
} from "./adminStore";

export interface PaymeGatewayConfigSnapshot {
  gateway: "payme";
  merchantIdConfigured: boolean;
  secretKeyConfigured: boolean;
  paymeConfigured: boolean;
  paymentSetupStatus: "ready" | "payment_setup_pending";
  paymentMode: "production" | "test";
  livePaymentsAvailable: boolean;
  testModeAvailable: boolean;
  checkoutBaseUrl: string;
  usdToUzsRate: number;
  supportedMethods: CheckoutPaymentMethod[];
  statusMessage: string;
}

function stripQuotes(raw: string): string {
  const s = raw.trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1).trim();
  }
  return s;
}

function isPlaceholderCredential(val: string): boolean {
  const lower = val.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.startsWith("my_") ||
    lower.startsWith("your_") ||
    lower.includes("placeholder") ||
    lower.includes("changeme") ||
    lower === "example" ||
    lower === "null" ||
    lower === "undefined"
  );
}

export function getPaymeMerchantId(): string {
  const cleaned = stripQuotes(process.env.PAYME_MERCHANT_ID || "");
  return isPlaceholderCredential(cleaned) ? "" : cleaned;
}

export function getPaymeSecretKey(): string {
  const cleaned = stripQuotes(process.env.PAYME_SECRET_KEY || "");
  return isPlaceholderCredential(cleaned) ? "" : cleaned;
}

export function getPaymeCheckoutBaseUrl(): string {
  const raw = stripQuotes(process.env.PAYME_CHECKOUT_URL || "");
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, "");
  }
  return "https://checkout.paycom.uz";
}

export function getUsdToUzsRate(): number {
  const parsed = Number(stripQuotes(process.env.PAYME_USD_TO_UZS_RATE || ""));
  if (Number.isFinite(parsed) && parsed >= 1000 && parsed <= 100000) {
    return Math.round(parsed);
  }
  return 12800;
}

export function isPaymeConfigured(): boolean {
  return getPaymeMerchantId().length >= 6 && getPaymeSecretKey().length >= 8;
}

export function getPaymeGatewayConfig(): PaymeGatewayConfigSnapshot {
  const merchantIdConfigured = getPaymeMerchantId().length >= 6;
  const secretKeyConfigured = getPaymeSecretKey().length >= 8;
  const paymeConfigured = merchantIdConfigured && secretKeyConfigured;
  return {
    gateway: "payme",
    merchantIdConfigured,
    secretKeyConfigured,
    paymeConfigured,
    paymentSetupStatus: paymeConfigured ? "ready" : "payment_setup_pending",
    paymentMode: paymeConfigured ? "production" : "test",
    livePaymentsAvailable: paymeConfigured,
    testModeAvailable: !paymeConfigured,
    checkoutBaseUrl: getPaymeCheckoutBaseUrl(),
    usdToUzsRate: getUsdToUzsRate(),
    supportedMethods: ["humo", "visa"],
    statusMessage: paymeConfigured
      ? "Official Payme Business checkout is configured and ready for production server-verified payments."
      : "Payment setup pending — official Payme Business merchant credentials are not configured yet. Real payments are unavailable; Test Mode runs separately.",
  };
}

export function calculateOrderAmounts(
  priceValue: number,
  currency: "USD" | "UZS" | "EUR"
): { amountUsd: number; amountUzs: number; amountTiyin: number } {
  const rate = getUsdToUzsRate();
  if (currency === "UZS") {
    const amountUzs = Math.max(1000, Math.round(priceValue));
    return {
      amountUsd: Math.round((amountUzs / rate) * 100) / 100,
      amountUzs,
      amountTiyin: amountUzs * 100,
    };
  }
  const amountUsd = Math.max(0.5, Math.round(priceValue * 100) / 100);
  const amountUzs = Math.round(amountUsd * rate);
  return {
    amountUsd,
    amountUzs,
    amountTiyin: amountUzs * 100,
  };
}

export function buildPaymeHostedCheckoutUrl(params: {
  orderId: string;
  amountTiyin: number;
  returnUrl?: string;
  lang?: "uz" | "ru" | "en";
}): string | null {
  const merchantId = getPaymeMerchantId();
  const secretKey = getPaymeSecretKey();
  if (merchantId.length < 6 || secretKey.length < 8) {
    return null;
  }
  const parts = [
    `m=${merchantId}`,
    `ac.order_id=${params.orderId}`,
    `a=${Math.round(params.amountTiyin)}`,
  ];
  if (params.lang) {
    parts.push(`l=${params.lang}`);
  }
  if (params.returnUrl) {
    parts.push(`c=${params.returnUrl}`);
  }
  const encoded = Buffer.from(parts.join(";"), "utf-8").toString("base64");
  return `${getPaymeCheckoutBaseUrl()}/${encoded}`;
}

export function verifyPaymeBasicAuth(authorizationHeader?: string): boolean {
  const secretKey = getPaymeSecretKey();
  if (secretKey.length < 8 || !authorizationHeader) return false;
  const trimmed = authorizationHeader.trim();
  if (!trimmed.toLowerCase().startsWith("basic ")) return false;
  const b64 = trimmed.slice(6).trim();
  if (!b64) return false;
  let decoded = "";
  try {
    decoded = Buffer.from(b64, "base64").toString("utf-8");
  } catch {
    return false;
  }
  const expected = `Paycom:${secretKey}`;
  const a = Buffer.from(decoded, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const PAYME_TIMEOUT_MS = 12 * 60 * 60 * 1000;

interface JsonRpcErrorPayload {
  code: number;
  message: { ru: string; uz: string; en: string };
  data?: string;
}

function rpcSuccess(id: string | number | null, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(
  id: string | number | null,
  code: number,
  en: string,
  ru?: string,
  uz?: string,
  data?: string
) {
  const err: JsonRpcErrorPayload = {
    code,
    message: {
      ru: ru || en,
      uz: uz || en,
      en,
    },
  };
  if (data) err.data = data;
  return { jsonrpc: "2.0", id, error: err };
}

function upsertVerifiedPaymentForOrder(
  order: CheckoutOrder,
  now: number
): void {
  const store = loadStore();
  const paymentId = `pay_${order.id}`;
  if (store.payments.some((p) => p.id === paymentId || p.orderId === order.id)) {
    return;
  }
  const method =
    order.mode === "test"
      ? ("payme_test" as const)
      : order.method === "humo"
        ? ("payme_humo" as const)
        : ("payme_visa" as const);
  store.payments.unshift({
    id: paymentId,
    userId: order.userId,
    userEmail: order.userEmail,
    plan: "pro_monthly",
    amount: order.amountUsd,
    currency: order.currency,
    status: "completed",
    method,
    mode: order.mode,
    orderId: order.id,
    note:
      order.mode === "test"
        ? `[TEST MODE] Payme ${order.method.toUpperCase()} verified checkout (${order.id})`
        : `Payme ${order.method.toUpperCase()} verified payment (${order.paymeTransactionId || order.id})`,
    createdAt: now,
  });
}

export function handlePaymeRpcRequest(
  rawBody: unknown,
  authorizationHeader?: string
): Record<string, unknown> {
  const reqObj =
    rawBody && typeof rawBody === "object"
      ? (rawBody as { id?: string | number | null; method?: string; params?: Record<string, unknown> })
      : {};
  const id = reqObj.id ?? null;
  const method = typeof reqObj.method === "string" ? reqObj.method : "";
  const params =
    reqObj.params && typeof reqObj.params === "object" ? reqObj.params : {};

  if (!verifyPaymeBasicAuth(authorizationHeader)) {
    return rpcError(
      id,
      -32504,
      "Insufficient privilege to execute this method.",
      "Недостаточно привилегий для выполнения метода.",
      "Ushbu amalni bajarish uchun ruxsat yetarli emas."
    );
  }

  if (!method) {
    return rpcError(id, -32600, "Invalid JSON-RPC request.");
  }

  if (method === "ChangePassword") {
    return rpcError(
      id,
      -32504,
      "Password change via RPC is disabled.",
      "Смена пароля через RPC отключена.",
      "RPC orqali parolni o'zgartirish o'chirilgan."
    );
  }

  const store = loadStore();

  if (method === "CheckPerformTransaction") {
    const account = (params.account as Record<string, unknown> | undefined) ?? {};
    const orderId = String(account.order_id || "").trim();
    const amount = Number(params.amount);

    if (!orderId) {
      return rpcError(id, -31050, "Order ID is missing.", "Отсутствует order_id.", "Buyurtma ID topilmadi.", "order_id");
    }
    const order = store.checkoutOrders.find((o) => o.id === orderId);
    if (!order || order.mode !== "live") {
      return rpcError(id, -31050, "Order not found.", "Заказ не найден.", "Buyurtma topilmadi.", "order_id");
    }
    if (order.status === "succeeded" || order.status === "cancelled") {
      return rpcError(id, -31051, "Order is already closed.", "Заказ уже закрыт.", "Buyurtma allaqachon yakunlangan.", "order_id");
    }
    if (!Number.isFinite(amount) || amount !== order.amountTiyin) {
      return rpcError(id, -31001, "Incorrect payment amount.", "Неверная сумма оплаты.", "To'lov summasi noto'g'ri.", "amount");
    }
    return rpcSuccess(id, { allow: true });
  }

  if (method === "CreateTransaction") {
    const txId = String(params.id || "").trim();
    const account = (params.account as Record<string, unknown> | undefined) ?? {};
    const orderId = String(account.order_id || "").trim();
    const amount = Number(params.amount);
    const createTime = Number(params.time) || Date.now();

    if (!txId || !orderId) {
      return rpcError(id, -31050, "Missing transaction or order ID.");
    }

    const existingByTx = store.checkoutOrders.find((o) => o.paymeTransactionId === txId);
    if (existingByTx) {
      if (existingByTx.paymeState !== 1) {
        return rpcError(id, -31008, "Unable to execute operation.");
      }
      if (Date.now() - (existingByTx.paymeCreateTime || existingByTx.createdAt) > PAYME_TIMEOUT_MS) {
        existingByTx.paymeState = -1;
        existingByTx.paymeCancelTime = Date.now();
        existingByTx.paymeCancelReason = 4;
        existingByTx.status = "failed";
        existingByTx.failureReason = "Payme transaction timed out.";
        existingByTx.updatedAt = Date.now();
        saveStore(store);
        return rpcError(id, -31008, "Transaction expired.");
      }
      return rpcSuccess(id, {
        create_time: existingByTx.paymeCreateTime,
        transaction: existingByTx.paymeTransactionId,
        state: existingByTx.paymeState,
      });
    }

    const order = store.checkoutOrders.find((o) => o.id === orderId);
    if (!order || order.mode !== "live") {
      return rpcError(id, -31050, "Order not found.", undefined, undefined, "order_id");
    }
    if (!Number.isFinite(amount) || amount !== order.amountTiyin) {
      return rpcError(id, -31001, "Incorrect payment amount.", undefined, undefined, "amount");
    }
    if (
      order.status === "succeeded" ||
      order.status === "cancelled" ||
      (order.paymeTransactionId && order.paymeTransactionId !== txId)
    ) {
      return rpcError(id, -31051, "Order is already bound or completed.", undefined, undefined, "order_id");
    }

    order.paymeTransactionId = txId;
    order.paymeState = 1;
    order.paymeCreateTime = createTime;
    order.status = "processing";
    order.updatedAt = Date.now();
    saveStore(store);

    return rpcSuccess(id, {
      create_time: order.paymeCreateTime,
      transaction: order.paymeTransactionId,
      state: 1,
    });
  }

  if (method === "PerformTransaction") {
    const txId = String(params.id || "").trim();
    const order = store.checkoutOrders.find((o) => o.paymeTransactionId === txId);
    if (!order) {
      return rpcError(id, -31003, "Transaction not found.");
    }
    if (order.paymeState === 2) {
      return rpcSuccess(id, {
        transaction: order.paymeTransactionId,
        perform_time: order.paymePerformTime || order.verifiedAt || Date.now(),
        state: 2,
      });
    }
    if (order.paymeState !== 1) {
      return rpcError(id, -31008, "Cannot perform cancelled transaction.");
    }
    if (Date.now() - (order.paymeCreateTime || order.createdAt) > PAYME_TIMEOUT_MS) {
      order.paymeState = -1;
      order.paymeCancelTime = Date.now();
      order.paymeCancelReason = 4;
      order.status = "failed";
      order.failureReason = "Payme transaction timed out.";
      order.updatedAt = Date.now();
      saveStore(store);
      return rpcError(id, -31008, "Transaction timed out.");
    }

    const performTime = Date.now();
    order.paymeState = 2;
    order.paymePerformTime = performTime;
    order.status = "succeeded";
    order.verifiedAt = performTime;
    order.failureReason = undefined;
    order.updatedAt = performTime;

    const user = findUserById(store, order.userId);
    if (!user) {
      return rpcError(id, -31050, "Subscriber account not found.");
    }

    const subWindow = activateVerifiedProSubscription(user, order.durationDays, performTime);
    upsertVerifiedPaymentForOrder(order, performTime);
    appendAuditLog(
      store,
      order.userEmail,
      "PAYME_PAYMENT_VERIFIED",
      `Verified Payme ${order.method.toUpperCase()} payment (${order.id}, tx=${txId}); PRO active until ${new Date(subWindow.expiresAt).toISOString()}.`
    );
    saveStore(store);

    return rpcSuccess(id, {
      transaction: order.paymeTransactionId,
      perform_time: performTime,
      state: 2,
    });
  }

  if (method === "CancelTransaction") {
    const txId = String(params.id || "").trim();
    const reason = Number(params.reason) || 5;
    const order = store.checkoutOrders.find((o) => o.paymeTransactionId === txId);
    if (!order) {
      return rpcError(id, -31003, "Transaction not found.");
    }
    if (order.paymeState === -1 || order.paymeState === -2) {
      return rpcSuccess(id, {
        transaction: order.paymeTransactionId,
        cancel_time: order.paymeCancelTime || order.updatedAt,
        state: order.paymeState,
      });
    }

    const cancelTime = Date.now();
    const wasPerformed = order.paymeState === 2;
    order.paymeState = wasPerformed ? -2 : -1;
    order.paymeCancelTime = cancelTime;
    order.paymeCancelReason = reason;
    order.status = wasPerformed ? "failed" : "cancelled";
    order.failureReason = wasPerformed
      ? "Payment was cancelled/refunded via Payme after completion."
      : "Checkout was cancelled via Payme before completion.";
    order.updatedAt = cancelTime;

    if (wasPerformed) {
      const paymentRec = store.payments.find(
        (p) => p.orderId === order.id || p.id === `pay_${order.id}`
      );
      if (paymentRec) {
        paymentRec.status = "refunded";
      }
      const user = findUserById(store, order.userId);
      if (user) {
        revokeVerifiedProSubscription(user);
      }
    }

    appendAuditLog(
      store,
      order.userEmail,
      "PAYME_PAYMENT_CANCELLED",
      `Cancelled Payme transaction ${txId} (order=${order.id}, state=${order.paymeState}, reason=${reason}).`
    );
    saveStore(store);

    return rpcSuccess(id, {
      transaction: order.paymeTransactionId,
      cancel_time: cancelTime,
      state: order.paymeState,
    });
  }

  if (method === "CheckTransaction") {
    const txId = String(params.id || "").trim();
    const order = store.checkoutOrders.find((o) => o.paymeTransactionId === txId);
    if (!order) {
      return rpcError(id, -31003, "Transaction not found.");
    }
    return rpcSuccess(id, {
      create_time: order.paymeCreateTime || 0,
      perform_time: order.paymePerformTime || 0,
      cancel_time: order.paymeCancelTime || 0,
      transaction: order.paymeTransactionId,
      state: order.paymeState ?? 1,
      reason: order.paymeCancelReason ?? null,
    });
  }

  if (method === "GetStatement") {
    const from = Number(params.from) || 0;
    const to = Number(params.to) || Date.now();
    const transactions = store.checkoutOrders
      .filter(
        (o) =>
          o.paymeTransactionId &&
          typeof o.paymeCreateTime === "number" &&
          o.paymeCreateTime >= from &&
          o.paymeCreateTime <= to
      )
      .sort((a, b) => (a.paymeCreateTime || 0) - (b.paymeCreateTime || 0))
      .map((o) => ({
        id: o.paymeTransactionId,
        time: o.paymeCreateTime,
        amount: o.amountTiyin,
        account: { order_id: o.id },
        create_time: o.paymeCreateTime || 0,
        perform_time: o.paymePerformTime || 0,
        cancel_time: o.paymeCancelTime || 0,
        transaction: o.paymeTransactionId,
        state: o.paymeState ?? 1,
        reason: o.paymeCancelReason ?? null,
      }));
    return rpcSuccess(id, { transactions });
  }

  return rpcError(id, -32601, `Unsupported Payme method: ${method}`);
}
