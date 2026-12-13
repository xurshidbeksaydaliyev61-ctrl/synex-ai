import crypto from "crypto";
import type { Express, Request } from "express";
import {
  activateVerifiedProSubscription,
  appendAuditLog,
  buildUserQuotaSnapshot,
  findUserById,
  loadStore,
  sanitizeUserForClient,
  saveStore,
  type CheckoutOrder,
  type CheckoutPaymentMethod,
} from "./adminStore";
import {
  buildPaymeHostedCheckoutUrl,
  calculateOrderAmounts,
  getPaymeGatewayConfig,
  handlePaymeRpcRequest,
  isPaymeConfigured,
} from "./paymeProvider";
import {
  requireUserAuth,
  type UserAuthenticatedRequest,
} from "./userAuth";

const IN_MEMORY_CHECKOUT_HMAC_SECRET = crypto.randomBytes(32).toString("hex");

function getCheckoutHmacSecret(): string {
  const envSecret = (
    process.env.USER_SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    ""
  ).trim();
  return envSecret.length >= 16 ? envSecret : IN_MEMORY_CHECKOUT_HMAC_SECRET;
}

function createTestVerificationToken(order: CheckoutOrder): string {
  return crypto
    .createHmac("sha256", getCheckoutHmacSecret())
    .update(`${order.id}|${order.userId}|${order.amountTiyin}|${order.createdAt}|test`)
    .digest("hex");
}

function verifyTestVerificationToken(order: CheckoutOrder, token?: string): boolean {
  if (!token || typeof token !== "string") return false;
  const expected = createTestVerificationToken(order);
  const a = Buffer.from(token.trim(), "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const FORBIDDEN_CARD_DATA_KEYS = new Set([
  "cardnumber",
  "card_number",
  "pan",
  "cvv",
  "cvc",
  "cvv2",
  "pin",
  "cardpassword",
  "card_password",
  "paymentpassword",
  "payment_password",
  "expiry",
  "expdate",
  "exp_date",
  "expmonth",
  "expyear",
  "smscode",
  "sms_code",
  "otp",
]);

function hasForbiddenCardFields(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    const normalized = k.toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (FORBIDDEN_CARD_DATA_KEYS.has(normalized)) {
      return true;
    }
    if (v && typeof v === "object" && !Array.isArray(v) && hasForbiddenCardFields(v)) {
      return true;
    }
  }
  return false;
}

function sanitizeOrderForClient(order: CheckoutOrder) {
  return {
    id: order.id,
    plan: order.plan,
    method: order.method,
    gateway: order.gateway,
    amountUsd: order.amountUsd,
    amountUzs: order.amountUzs,
    amountTiyin: order.amountTiyin,
    currency: order.currency,
    durationDays: order.durationDays,
    status: order.status,
    mode: order.mode,
    paymeTransactionId: order.paymeTransactionId ?? null,
    failureReason: order.failureReason ?? null,
    checkoutUrl: order.checkoutUrl ?? null,
    verifiedAt: order.verifiedAt ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

function resolveReturnUrl(req: Request): string {
  const configured = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (configured && /^https?:\/\//i.test(configured)) {
    return `${configured}/?checkout=return`;
  }
  const host = req.get("host");
  if (host) {
    const proto = req.protocol || "https";
    return `${proto}://${host}/?checkout=return`;
  }
  return "/?checkout=return";
}

export function registerPaymentRoutes(app: Express): void {
  // Public safe gateway readiness & pricing status (never exposes Payme secrets)
  app.get("/api/payments/config", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const store = loadStore();
    res.json({
      gateway: getPaymeGatewayConfig(),
      pricing: store.pricing,
      proLimits: store.tierLimits.pro,
    });
  });

  // Create a server-side checkout order for HUMO or VISA via Payme
  app.post("/api/payments/checkout", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    if (hasForbiddenCardFields(req.body)) {
      res.status(400).json({
        error:
          "SYNEX AI never collects or stores card numbers, CVV, or payment passwords. Card entry happens only on Payme's certified hosted checkout.",
        code: "FORBIDDEN_CARD_FIELDS",
      });
      return;
    }

    const store = loadStore();
    const user = findUserById(store, req.userSession!.sub);
    if (!user) {
      res.status(401).json({ error: "User account not found." });
      return;
    }
    if (user.status === "suspended") {
      res.status(403).json({ error: "Account is suspended." });
      return;
    }

    const { method } = req.body as { method?: string };
    if (method !== "humo" && method !== "visa") {
      res.status(400).json({ error: "Please select a valid payment method: HUMO or VISA." });
      return;
    }

    const gatewayConfig = getPaymeGatewayConfig();
    const now = Date.now();
    const durationDays = Math.max(1, store.pricing.proDurationDays || 30);
    const { amountUsd, amountUzs, amountTiyin } = calculateOrderAmounts(
      store.pricing.proMonthly,
      store.pricing.currency
    );

    const orderId = `ord_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const liveAvailable = gatewayConfig.livePaymentsAvailable;
    const checkoutUrl = liveAvailable
      ? buildPaymeHostedCheckoutUrl({
          orderId,
          amountTiyin,
          returnUrl: resolveReturnUrl(req),
        })
      : null;

    const order: CheckoutOrder = {
      id: orderId,
      userId: user.id,
      userEmail: user.email,
      plan: "pro_monthly",
      method: method as CheckoutPaymentMethod,
      gateway: "payme",
      amountUsd,
      amountUzs,
      amountTiyin,
      currency: store.pricing.currency,
      durationDays,
      status: "pending",
      mode: liveAvailable ? "live" : "test",
      checkoutUrl,
      verifiedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    store.checkoutOrders.unshift(order);
    if (store.checkoutOrders.length > 500) {
      store.checkoutOrders = store.checkoutOrders.slice(0, 500);
    }

    appendAuditLog(
      store,
      user.email,
      "CHECKOUT_ORDER_CREATED",
      `Created ${order.mode.toUpperCase()} ${method.toUpperCase()} checkout order ${order.id} ($${order.amountUsd} / ${order.amountUzs} UZS).`
    );
    saveStore(store);

    const testVerificationToken =
      order.mode === "test" ? createTestVerificationToken(order) : null;

    res.status(201).json({
      order: sanitizeOrderForClient(order),
      gateway: gatewayConfig,
      testVerificationToken,
    });
  });

  // Poll/fetch order status + latest user/quota snapshot (strictly owner-scoped)
  app.get("/api/payments/orders/:orderId", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    res.setHeader("Cache-Control", "no-store");
    const store = loadStore();
    const order = store.checkoutOrders.find(
      (o) => o.id === req.params.orderId && o.userId === req.userSession!.sub
    );
    if (!order) {
      res.status(404).json({ error: "Checkout order not found." });
      return;
    }
    const user = findUserById(store, req.userSession!.sub);
    res.json({
      order: sanitizeOrderForClient(order),
      user: user ? sanitizeUserForClient(user) : null,
      quota: user ? buildUserQuotaSnapshot(user, store) : null,
    });
  });

  // Cancel a pending checkout order
  app.post("/api/payments/orders/:orderId/cancel", requireUserAuth, (req: UserAuthenticatedRequest, res) => {
    const store = loadStore();
    const order = store.checkoutOrders.find(
      (o) => o.id === req.params.orderId && o.userId === req.userSession!.sub
    );
    if (!order) {
      res.status(404).json({ error: "Checkout order not found." });
      return;
    }
    if (order.status === "succeeded") {
      res.status(409).json({ error: "Completed payment cannot be cancelled." });
      return;
    }
    order.status = "cancelled";
    order.failureReason = "Checkout cancelled by user.";
    order.updatedAt = Date.now();
    saveStore(store);
    res.json({ order: sanitizeOrderForClient(order) });
  });

  // Server-verified Test Mode simulation (strictly disabled when official Payme credentials are active)
  app.post(
    "/api/payments/orders/:orderId/test-outcome",
    requireUserAuth,
    (req: UserAuthenticatedRequest, res) => {
      if (hasForbiddenCardFields(req.body)) {
        res.status(400).json({
          error:
            "SYNEX AI never accepts or stores card numbers, CVV, or payment passwords.",
          code: "FORBIDDEN_CARD_FIELDS",
        });
        return;
      }

      if (isPaymeConfigured()) {
        res.status(403).json({
          error:
            "Test-mode outcome simulation is disabled while official Payme Business live credentials are configured.",
          code: "TEST_MODE_DISABLED",
        });
        return;
      }

      const { outcome, testVerificationToken } = req.body as {
        outcome?: string;
        testVerificationToken?: string;
      };

      const store = loadStore();
      const order = store.checkoutOrders.find(
        (o) => o.id === req.params.orderId && o.userId === req.userSession!.sub
      );
      if (!order) {
        res.status(404).json({ error: "Checkout order not found." });
        return;
      }
      if (order.mode !== "test") {
        res.status(403).json({ error: "Order is not a test-mode checkout." });
        return;
      }
      if (!verifyTestVerificationToken(order, testVerificationToken)) {
        res.status(403).json({
          error:
            "Payment verification failed: missing or invalid server verification signature.",
          code: "UNVERIFIED_PAYMENT",
        });
        return;
      }

      const user = findUserById(store, req.userSession!.sub);
      if (!user) {
        res.status(401).json({ error: "User account not found." });
        return;
      }

      const now = Date.now();
      if (outcome === "pending") {
        if (order.status === "succeeded") {
          res.status(409).json({ error: "Order is already completed." });
          return;
        }
        order.status = "pending";
        order.paymeTransactionId = order.paymeTransactionId || `payme_test_${order.id.slice(4)}`;
        order.paymeState = 1;
        order.paymeCreateTime = order.paymeCreateTime || now;
        order.failureReason = undefined;
        order.updatedAt = now;
        saveStore(store);

        res.json({
          order: sanitizeOrderForClient(order),
          user: sanitizeUserForClient(user),
          quota: buildUserQuotaSnapshot(user, store),
        });
        return;
      }

      if (outcome === "failed") {
        if (order.status === "succeeded") {
          res.status(409).json({ error: "Completed order cannot be marked failed." });
          return;
        }
        order.status = "failed";
        order.paymeTransactionId = order.paymeTransactionId || `payme_test_${order.id.slice(4)}`;
        order.paymeState = -1;
        order.paymeCancelTime = now;
        order.paymeCancelReason = 5;
        order.failureReason = `[TEST MODE] ${order.method.toUpperCase()} authorization declined or timed out before Payme confirmation.`;
        order.updatedAt = now;
        appendAuditLog(
          store,
          user.email,
          "CHECKOUT_TEST_FAILED",
          `Test-mode ${order.method.toUpperCase()} checkout ${order.id} transitioned to FAILED (PRO not activated).`
        );
        saveStore(store);

        res.json({
          order: sanitizeOrderForClient(order),
          user: sanitizeUserForClient(user),
          quota: buildUserQuotaSnapshot(user, store),
        });
        return;
      }

      if (outcome === "succeeded") {
        const txId = order.paymeTransactionId || `payme_test_${order.id.slice(4)}`;
        if (order.status !== "succeeded") {
          order.paymeTransactionId = txId;
          order.paymeCreateTime = order.paymeCreateTime || now;
          order.paymePerformTime = now;
          order.paymeState = 2;
          order.status = "succeeded";
          order.verifiedAt = now;
          order.failureReason = undefined;
          order.updatedAt = now;

          const subWindow = activateVerifiedProSubscription(user, order.durationDays, now);
          const paymentId = `pay_${order.id}`;
          if (!store.payments.some((p) => p.id === paymentId)) {
            store.payments.unshift({
              id: paymentId,
              userId: user.id,
              userEmail: user.email,
              plan: "pro_monthly",
              amount: order.amountUsd,
              currency: order.currency,
              status: "completed",
              method: "payme_test",
              mode: "test",
              orderId: order.id,
              note: `[TEST MODE] Payme ${order.method.toUpperCase()} verified test checkout (${order.id})`,
              createdAt: now,
            });
          }
          appendAuditLog(
            store,
            user.email,
            "PRO_ACTIVATED_TEST_CHECKOUT",
            `Test-mode Payme ${order.method.toUpperCase()} verified (${order.id}); PRO active until ${new Date(subWindow.expiresAt).toISOString()}.`
          );
          saveStore(store);
        }

        res.json({
          order: sanitizeOrderForClient(order),
          user: sanitizeUserForClient(user),
          quota: buildUserQuotaSnapshot(user, store),
        });
        return;
      }

      res.status(400).json({ error: "Outcome must be 'pending', 'succeeded', or 'failed'." });
    }
  );

  // Official Payme Business Merchant API JSON-RPC 2.0 webhook endpoint
  app.post("/api/payments/payme/webhook", (req, res) => {
    const rpcResponse = handlePaymeRpcRequest(req.body, req.headers.authorization);
    res.status(200).json(rpcResponse);
  });
}
