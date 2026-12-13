import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import type {
  AccountTier,
  AuthUser,
  CheckoutOrder,
  CheckoutPaymentMethod,
  LanguageCode,
  PaymentGatewayConfig,
  PricingConfig,
  ServerQuotaSnapshot,
  TierLimits,
} from "../types/chat";

interface ProCheckoutModalProps {
  isOpen: boolean;
  language: LanguageCode;
  authUser: AuthUser;
  quota: ServerQuotaSnapshot | null;
  pricing?: PricingConfig;
  proLimits?: TierLimits;
  onClose: () => void;
  onSubscriptionActivated: (payload: {
    user: AuthUser;
    quota: ServerQuotaSnapshot | null;
  }) => void;
}

type CheckoutStep = "select" | "checkout" | "state";

interface CheckoutCopy {
  title: string;
  subtitle: string;
  perMonth: string;
  daysLabel: string;
  benefitsTitle: string;
  chooseMethodTitle: string;
  humoTitle: string;
  humoSubtitle: string;
  humoDetail: string;
  visaTitle: string;
  visaSubtitle: string;
  visaDetail: string;
  orderSummaryTitle: string;
  accountLabel: string;
  planLabel: string;
  billingCycleLabel: string;
  paymentMethodLabel: string;
  gatewayLabel: string;
  totalLabel: string;
  uzsEquivalentLabel: string;
  securityTitle: string;
  securityNote: string;
  realPaymentsUnavailableTitle: string;
  realPaymentsUnavailableBody: string;
  backBtn: string;
  cancelBtn: string;
  continueBtn: string;
  proceedPaymeBtn: string;
  testModeTitle: string;
  testSuccessBtn: string;
  testPendingBtn: string;
  testFailBtn: string;
  pendingTitle: string;
  pendingDesc: string;
  successTitle: string;
  successDesc: string;
  failedTitle: string;
  failedDescFallback: string;
  orderIdLabel: string;
  transactionIdLabel: string;
  statusLabel: string;
  expiresAtLabel: string;
  refreshStatusBtn: string;
  tryAgainBtn: string;
  doneBtn: string;
  alreadyProTitle: string;
  alreadyProDesc: string;
}

function getCheckoutCopy(language: LanguageCode): CheckoutCopy {
  if (language === "uz") {
    return {
      title: "SYNEX AI PRO ga o'tish",
      subtitle: "Server tomonidan tasdiqlangan obuna va kengaytirilgan imkoniyatlar",
      perMonth: "/ oyiga",
      daysLabel: "kun",
      benefitsTitle: "PRO obuna imkoniyatlari",
      chooseMethodTitle: "To'lov usulini tanlang",
      humoTitle: "HUMO",
      humoSubtitle: "O'zbekiston bank kartalari (UZS)",
      humoDetail: "Payme Business orqali so'mda xavfsiz to'lov",
      visaTitle: "VISA",
      visaSubtitle: "Xalqaro bank kartasi (USD)",
      visaDetail: "Xalqaro VISA kartalari orqali xavfsiz to'lov",
      orderSummaryTitle: "Buyurtma xulosasi",
      accountLabel: "Hisob",
      planLabel: "Tarif",
      billingCycleLabel: "Amal qilish muddati",
      paymentMethodLabel: "To'lov usuli",
      gatewayLabel: "To'lov tizimi",
      totalLabel: "Jami to'lov",
      uzsEquivalentLabel: "Payme ekvivalenti (UZS)",
      securityTitle: "Xavfsiz to'lov kafolati",
      securityNote:
        "SYNEX AI karta raqamlari, CVV yoki to'lov parollarini hech qachon yig'maydi va saqlamaydi. PRO obuna faqat serverda to'lov tasdiqlangandan keyin faollashadi.",
      realPaymentsUnavailableTitle: "Haqiqiy to'lovlar hozircha mavjud emas",
      realPaymentsUnavailableBody:
        "Rasmiy Payme Business merchant kalitlari hali sozlanmagan. Quyida to'lov jarayonini faqat Test rejimida tekshirishingiz mumkin.",
      backBtn: "Orqaga",
      cancelBtn: "Bekor qilish",
      continueBtn: "To'lovga o'tish",
      proceedPaymeBtn: "Payme orqali to'lash",
      testModeTitle: "Test rejimi tekshiruvi",
      testSuccessBtn: "To'lovni tasdiqlash (Test Mode)",
      testPendingBtn: "Kutilmoqda holatini sinash",
      testFailBtn: "Muvaffaqiyatsiz holatni sinash",
      pendingTitle: "To'lov kutilmoqda",
      pendingDesc:
        "Payme serveri tomonidan to'lov tasdiqlanishi kutilmoqda. Tasdiqlangach PRO avtomatik faollashadi.",
      successTitle: "To'lov muvaffaqiyatli — PRO faollashtirildi",
      successDesc:
        "To'lovingiz serverda tasdiqlandi va SYNEX PRO hisobingizga ulandi.",
      failedTitle: "To'lov amalga oshmadi",
      failedDescFallback:
        "To'lov tasdiqlanmadi. PRO obuna faollashtirilmadi.",
      orderIdLabel: "Buyurtma ID",
      transactionIdLabel: "Tranzaksiya",
      statusLabel: "Holat",
      expiresAtLabel: "Amal qilish muddati",
      refreshStatusBtn: "Holatni yangilash",
      tryAgainBtn: "Qayta urinish",
      doneBtn: "SYNEX AI ga qaytish",
      alreadyProTitle: "Sizda faol PRO obuna mavjud",
      alreadyProDesc: "Hisobingiz hozirda tasdiqlangan SYNEX PRO tarifida ishlamoqda.",
    };
  }
  if (language === "ru") {
    return {
      title: "Переход на SYNEX AI PRO",
      subtitle: "Серверная проверка оплаты и расширенные лимиты",
      perMonth: "/ месяц",
      daysLabel: "дней",
      benefitsTitle: "Преимущества подписки PRO",
      chooseMethodTitle: "Выберите способ оплаты",
      humoTitle: "HUMO",
      humoSubtitle: "Банковские карты Узбекистана (UZS)",
      humoDetail: "Оплата через Payme Business в сумах",
      visaTitle: "VISA",
      visaSubtitle: "Международная карта (USD)",
      visaDetail: "Оплата международной картой VISA",
      orderSummaryTitle: "Детали заказа",
      accountLabel: "Аккаунт",
      planLabel: "Тариф",
      billingCycleLabel: "Срок действия",
      paymentMethodLabel: "Способ оплаты",
      gatewayLabel: "Платёжный шлюз",
      totalLabel: "Итого к оплате",
      uzsEquivalentLabel: "Эквивалент Payme (UZS)",
      securityTitle: "Защита платёжных данных",
      securityNote:
        "SYNEX AI никогда не запрашивает и не хранит номера карт, CVV или пароли. Статус PRO активируется только после подтверждения оплаты на сервере.",
      realPaymentsUnavailableTitle: "Реальные платежи пока недоступны",
      realPaymentsUnavailableBody:
        "Официальные учётные данные Payme Business ещё не настроены на сервере. Ниже доступна проверка полного цикла оплаты в тестовом режиме.",
      backBtn: "Назад",
      cancelBtn: "Отмена",
      continueBtn: "Перейти к оплате",
      proceedPaymeBtn: "Оплатить через Payme",
      testModeTitle: "Проверка в тестовом режиме",
      testSuccessBtn: "Подтвердить тестовый платёж",
      testPendingBtn: "Проверить статус Ожидание",
      testFailBtn: "Проверить статус Ошибка",
      pendingTitle: "Платёж в обработке",
      pendingDesc:
        "Ожидаем подтверждение транзакции от Payme Business. PRO активируется автоматически после проверки.",
      successTitle: "Оплата прошла успешно — PRO активирован",
      successDesc:
        "Платёж подтверждён сервером, подписка SYNEX PRO активна.",
      failedTitle: "Ошибка оплаты",
      failedDescFallback:
        "Оплата не была подтверждена. Подписка PRO не активирована.",
      orderIdLabel: "Номер заказа",
      transactionIdLabel: "Транзакция",
      statusLabel: "Статус",
      expiresAtLabel: "Действует до",
      refreshStatusBtn: "Проверить статус",
      tryAgainBtn: "Попробовать снова",
      doneBtn: "Вернуться в SYNEX AI",
      alreadyProTitle: "Подписка PRO уже активна",
      alreadyProDesc: "На вашем аккаунте уже действует подтверждённый тариф SYNEX PRO.",
    };
  }
  return {
    title: "Upgrade to SYNEX AI PRO",
    subtitle: "Server-verified subscription checkout powered by Payme Business",
    perMonth: "/ month",
    daysLabel: "days",
    benefitsTitle: "What’s included in PRO",
    chooseMethodTitle: "Select payment method",
    humoTitle: "HUMO",
    humoSubtitle: "Uzbekistan national card (UZS)",
    humoDetail: "Processed via Payme Business in UZS",
    visaTitle: "VISA",
    visaSubtitle: "International debit or credit card (USD)",
    visaDetail: "International card checkout via Payme gateway",
    orderSummaryTitle: "Order summary",
    accountLabel: "Account",
    planLabel: "Plan",
    billingCycleLabel: "Billing period",
    paymentMethodLabel: "Payment method",
    gatewayLabel: "Gateway",
    totalLabel: "Total due",
    uzsEquivalentLabel: "Payme settlement (UZS)",
    securityTitle: "Zero-Card-Storage Security",
    securityNote:
      "SYNEX AI never collects, transmits, or stores card numbers, CVV codes, or payment passwords. PRO access activates strictly after server-side webhook verification.",
    realPaymentsUnavailableTitle: "Real payments are not yet available",
    realPaymentsUnavailableBody:
      "Official Payme Business merchant credentials are not configured yet. You can safely test the full checkout and verification flow in Test Mode below.",
    backBtn: "Back",
    cancelBtn: "Cancel",
    continueBtn: "Continue to Checkout",
    proceedPaymeBtn: "Pay with Payme Business",
    testModeTitle: "Test Mode Simulation",
    testSuccessBtn: "Complete Test Payment",
    testPendingBtn: "Test Pending State",
    testFailBtn: "Test Failed State",
    pendingTitle: "Payment Pending",
    pendingDesc:
      "Waiting for verified confirmation from Payme Business. PRO activates automatically once confirmed.",
    successTitle: "Payment Successful — PRO Activated",
    successDesc:
      "Your payment has been verified on the server and SYNEX PRO is now active on your account.",
    failedTitle: "Payment Failed",
    failedDescFallback:
      "The payment was not verified or was declined. PRO access was not activated.",
    orderIdLabel: "Order ID",
    transactionIdLabel: "Transaction",
    statusLabel: "Status",
    expiresAtLabel: "Expires on",
    refreshStatusBtn: "Refresh Status",
    tryAgainBtn: "Try Again",
    doneBtn: "Return to SYNEX AI",
    alreadyProTitle: "SYNEX PRO is active",
    alreadyProDesc: "Your account currently has an active verified PRO subscription.",
  };
}

export const ProCheckoutModal: React.FC<ProCheckoutModalProps> = ({
  isOpen,
  language,
  authUser,
  quota,
  pricing,
  proLimits,
  onClose,
  onSubscriptionActivated,
}) => {
  const copy = useMemo(() => getCheckoutCopy(language), [language]);

  const [step, setStep] = useState<CheckoutStep>("select");
  const [selectedMethod, setSelectedMethod] = useState<CheckoutPaymentMethod>("humo");
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [serverPricing, setServerPricing] = useState<PricingConfig | null>(pricing ?? null);
  const [currentOrder, setCurrentOrder] = useState<CheckoutOrder | null>(null);
  const [testVerificationToken, setTestVerificationToken] = useState<string | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopPolling();
      return;
    }
    setStep("select");
    setSelectedMethod("humo");
    setCurrentOrder(null);
    setTestVerificationToken(null);
    setErrorMsg(null);
    setSubmitting(false);

    let cancelled = false;
    setLoadingConfig(true);
    fetch("/api/payments/config", {
      credentials: "include",
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            gateway?: PaymentGatewayConfig;
            pricing?: PricingConfig;
          } | null
        ) => {
          if (cancelled || !data) return;
          if (data.gateway) setGatewayConfig(data.gateway);
          if (data.pricing) setServerPricing(data.pricing);
        }
      )
      .catch(() => {
        // fallback gracefully
      })
      .finally(() => {
        if (!cancelled) setLoadingConfig(false);
      });

    return () => {
      cancelled = true;
      stopPolling();
    };
  }, [isOpen, stopPolling]);

  const refreshOrderStatus = useCallback(
    async (orderId: string) => {
      try {
        const res = await fetch(`/api/payments/orders/${encodeURIComponent(orderId)}`, {
          credentials: "include",
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          order?: CheckoutOrder;
          user?: AuthUser | null;
          quota?: ServerQuotaSnapshot | null;
        };
        if (data.order) {
          setCurrentOrder(data.order);
          if (data.order.status === "succeeded") {
            stopPolling();
            if (data.user) {
              onSubscriptionActivated({
                user: data.user,
                quota: data.quota ?? null,
              });
            }
          } else if (
            data.order.status === "failed" ||
            data.order.status === "cancelled"
          ) {
            stopPolling();
          }
        }
      } catch {
        // ignore transient polling errors
      }
    },
    [onSubscriptionActivated, stopPolling]
  );

  useEffect(() => {
    if (
      !isOpen ||
      step !== "state" ||
      !currentOrder ||
      (currentOrder.status !== "pending" && currentOrder.status !== "processing")
    ) {
      stopPolling();
      return;
    }
    if (currentOrder.mode !== "live") {
      return;
    }
    pollTimerRef.current = window.setInterval(() => {
      void refreshOrderStatus(currentOrder.id);
    }, 3500);
    return () => stopPolling();
  }, [currentOrder, isOpen, refreshOrderStatus, step, stopPolling]);

  if (!isOpen) return null;

  const effectivePricing: PricingConfig = serverPricing ??
    pricing ?? {
      currency: "USD",
      freeMonthly: 0,
      proMonthly: 5,
      proAnnual: 50,
      proDurationDays: 30,
      billingEnabled: false,
      billingNote: "",
    };

  const priceDisplay =
    effectivePricing.currency === "UZS"
      ? `${Math.round(effectivePricing.proMonthly).toLocaleString()} UZS`
      : effectivePricing.currency === "EUR"
        ? `€${effectivePricing.proMonthly}`
        : `$${effectivePricing.proMonthly}`;

  const durationDays = effectivePricing.proDurationDays || 30;
  const usdToUzsRate = gatewayConfig?.usdToUzsRate ?? 12800;
  const estimatedUzs =
    effectivePricing.currency === "UZS"
      ? Math.round(effectivePricing.proMonthly)
      : Math.round(effectivePricing.proMonthly * usdToUzsRate);

  const livePaymentsAvailable = Boolean(gatewayConfig?.livePaymentsAvailable);
  const effectiveTier: AccountTier = quota?.tier ?? authUser.tier;
  const activeExpiry = quota?.subscriptionExpiresAt ?? authUser.subscriptionExpiresAt;

  const benefits = [
    `${proLimits?.dailyMessages ?? 200} daily AI messages`,
    `${proLimits?.dailyImageAnalyses ?? "Unlimited"} image analyses (${proLimits?.maxImagesPerMessage ?? 4} images/msg)`,
    `${proLimits?.dailyVoiceActions ?? "Unlimited"} voice input, neural TTS & live voice chat`,
    `${proLimits?.maxSavedChats ?? "Unlimited"} saved conversations & JSON export`,
  ];

  const handleStartCheckout = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify({ method: selectedMethod }),
      });
      const data = (await res.json()) as {
        order?: CheckoutOrder;
        gateway?: PaymentGatewayConfig;
        testVerificationToken?: string | null;
        error?: string;
      };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error || "Unable to initialize checkout order.");
        return;
      }
      if (data.gateway) setGatewayConfig(data.gateway);
      setCurrentOrder(data.order);
      setTestVerificationToken(data.testVerificationToken ?? null);
      setStep("checkout");
    } catch {
      setErrorMsg("Network error while creating checkout order.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrderAndClose = async () => {
    stopPolling();
    if (
      currentOrder &&
      (currentOrder.status === "pending" || currentOrder.status === "processing")
    ) {
      try {
        await fetch(`/api/payments/orders/${encodeURIComponent(currentOrder.id)}/cancel`, {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          },
        });
      } catch {
        // non-blocking close
      }
    }
    onClose();
  };

  const handleTestOutcome = async (outcome: "pending" | "succeeded" | "failed") => {
    if (!currentOrder || !testVerificationToken) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/payments/orders/${encodeURIComponent(currentOrder.id)}/test-outcome`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "SYNEX-AI",
          },
          body: JSON.stringify({
            outcome,
            testVerificationToken,
          }),
        }
      );
      const data = (await res.json()) as {
        order?: CheckoutOrder;
        user?: AuthUser;
        quota?: ServerQuotaSnapshot;
        error?: string;
      };
      if (!res.ok || !data.order) {
        setErrorMsg(data.error || "Failed to process checkout verification.");
        return;
      }
      setCurrentOrder(data.order);
      setStep("state");
      if (data.order.status === "succeeded" && data.user) {
        onSubscriptionActivated({
          user: data.user,
          quota: data.quota ?? null,
        });
      }
    } catch {
      setErrorMsg("Network error while verifying checkout state.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenLivePaymeCheckout = () => {
    if (!currentOrder?.checkoutUrl) return;
    setStep("state");
    const link = document.createElement("a");
    link.href = currentOrder.checkoutUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
  };

  const displayOrderUsd = currentOrder ? `$${currentOrder.amountUsd.toFixed(2)}` : priceDisplay;
  const displayOrderUzs = currentOrder
    ? `${currentOrder.amountUzs.toLocaleString()} UZS`
    : `${estimatedUzs.toLocaleString()} UZS`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pro-checkout-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#080A12] text-slate-100 shadow-[0_24px_80px_rgba(0,0,0,0.8)]">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#06080F] px-5 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600/25 to-purple-600/30 border border-purple-500/30 text-purple-300">
              <Crown className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="pro-checkout-title"
                className="font-display text-base sm:text-lg font-bold text-white truncate"
              >
                {copy.title}
              </h2>
              <p className="text-xs text-slate-400 truncate">{copy.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCancelOrderAndClose()}
            aria-label="Close checkout"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Unavailable Live Payments / Test Mode Banner */}
          {!loadingConfig && gatewayConfig && !gatewayConfig.livePaymentsAvailable && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-500/35 bg-amber-950/25 px-4 py-3 text-xs text-amber-100">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <div className="space-y-0.5 leading-relaxed">
                <div className="font-semibold text-amber-200">
                  {copy.realPaymentsUnavailableTitle}
                </div>
                <p className="text-amber-100/85">{copy.realPaymentsUnavailableBody}</p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/35 bg-red-950/30 px-4 py-3 text-xs text-red-200">
              <XCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* STEP 1: PLAN BENEFITS + HUMO / VISA SELECTION */}
          {step === "select" && (
            <div className="space-y-5">
              {effectiveTier === "pro" && authUser.subscriptionStatus === "active" && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-purple-500/35 bg-purple-950/25 px-4 py-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-purple-200">{copy.alreadyProTitle}</div>
                    <div className="text-purple-200/75">{copy.alreadyProDesc}</div>
                  </div>
                  {activeExpiry && !authUser.isOwner && (
                    <div className="text-right font-mono tabular-nums text-[11px] text-purple-200 shrink-0">
                      {copy.expiresAtLabel}: {new Date(activeExpiry).toLocaleDateString()}
                    </div>
                  )}
                </div>
              )}

              {/* Plan Price & Benefits */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E1A] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.06] pb-4">
                  <div>
                    <div className="text-xs font-medium text-purple-300">SYNEX PRO</div>
                    <div className="mt-1 flex items-baseline gap-1.5">
                      <span className="font-display text-3xl font-bold tracking-tight text-white tabular-nums">
                        {priceDisplay}
                      </span>
                      <span className="text-xs text-slate-400">
                        {copy.perMonth} · {durationDays} {copy.daysLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums text-xs text-slate-400">
                    ≈ {estimatedUzs.toLocaleString()} UZS
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-400">
                    {copy.benefitsTitle}
                  </div>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-slate-200">
                    {benefits.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="h-4 w-4 shrink-0 text-blue-400 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Payment Method Selection: HUMO & VISA */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-slate-300">
                  {copy.chooseMethodTitle}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedMethod("humo")}
                    className={`flex flex-col justify-between gap-2 rounded-2xl border p-4 text-left transition-all ${
                      selectedMethod === "humo"
                        ? "border-blue-500/60 bg-gradient-to-br from-blue-600/15 to-purple-600/10 ring-1 ring-blue-500/40"
                        : "border-white/[0.08] bg-[#0B0E1A] hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2">
                        <span className="rounded-md bg-blue-500/20 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-blue-200">
                          HUMO
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {copy.humoTitle}
                        </span>
                      </div>
                      <CreditCard
                        className={`h-4 w-4 ${
                          selectedMethod === "humo" ? "text-blue-400" : "text-slate-500"
                        }`}
                      />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-200">
                        {copy.humoSubtitle}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {copy.humoDetail}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedMethod("visa")}
                    className={`flex flex-col justify-between gap-2 rounded-2xl border p-4 text-left transition-all ${
                      selectedMethod === "visa"
                        ? "border-purple-500/60 bg-gradient-to-br from-purple-600/15 to-blue-600/10 ring-1 ring-purple-500/40"
                        : "border-white/[0.08] bg-[#0B0E1A] hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-2">
                        <span className="rounded-md bg-purple-500/20 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-purple-200">
                          VISA
                        </span>
                        <span className="text-sm font-semibold text-white">
                          {copy.visaTitle}
                        </span>
                      </div>
                      <CreditCard
                        className={`h-4 w-4 ${
                          selectedMethod === "visa" ? "text-purple-400" : "text-slate-500"
                        }`}
                      />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-200">
                        {copy.visaSubtitle}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {copy.visaDetail}
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: SECURE CHECKOUT & ORDER SUMMARY */}
          {step === "checkout" && currentOrder && (
            <div className="space-y-5">
              {/* Order Summary Card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#0B0E1A] p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
                  <span className="font-display text-sm font-semibold text-white">
                    {copy.orderSummaryTitle}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {currentOrder.id}
                  </span>
                </div>

                <dl className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-400">{copy.accountLabel}</dt>
                    <dd className="font-medium text-slate-200 truncate">{authUser.email}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-400">{copy.planLabel}</dt>
                    <dd className="font-medium text-white">SYNEX PRO</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-400">{copy.billingCycleLabel}</dt>
                    <dd className="font-mono tabular-nums text-slate-200">
                      {currentOrder.durationDays} {copy.daysLabel}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-400">{copy.paymentMethodLabel}</dt>
                    <dd className="font-mono font-semibold text-blue-300">
                      {currentOrder.method === "humo"
                        ? "HUMO (UZS)"
                        : "VISA (International)"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-400">{copy.gatewayLabel}</dt>
                    <dd className="text-slate-200">
                      Payme Business {currentOrder.mode === "test" ? "(Test Mode)" : ""}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-2.5 text-sm">
                    <dt className="font-semibold text-white">{copy.totalLabel}</dt>
                    <dd className="font-mono tabular-nums font-bold text-white">
                      {displayOrderUsd} USD
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 text-[11px]">
                    <dt className="text-slate-500">{copy.uzsEquivalentLabel}</dt>
                    <dd className="font-mono tabular-nums text-slate-400">
                      {displayOrderUzs}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Method-Specific Flow Details & Zero-Storage Security Notice */}
              <div className="rounded-2xl border border-blue-500/25 bg-blue-950/15 p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-semibold text-blue-200">
                  <Lock className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>{copy.securityTitle}</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{copy.securityNote}</p>
                <p className="text-[11px] text-slate-400">
                  {currentOrder.method === "humo"
                    ? "HUMO checkout routes through Payme Business UZS settlement with server-side JSON-RPC signature verification."
                    : "VISA checkout processes USD-equivalent settlement via certified gateway verification without saving card details on SYNEX AI."}
                </p>
              </div>

              {/* Live Payme Checkout OR Test Mode Controls */}
              {livePaymentsAvailable && currentOrder.checkoutUrl ? (
                <button
                  type="button"
                  onClick={handleOpenLivePaymeCheckout}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-3 text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 transition-all min-h-[46px]"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>{copy.proceedPaymeBtn}</span>
                  <ExternalLink className="h-4 w-4" />
                </button>
              ) : (
                <div className="rounded-2xl border border-purple-500/30 bg-[#0D1020] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-purple-200">
                      {copy.testModeTitle}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {currentOrder.method.toUpperCase()} · {displayOrderUsd}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTestOutcome("succeeded")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 min-h-[44px]"
                    >
                      {submitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>{copy.testSuccessBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTestOutcome("pending")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50 min-h-[44px]"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>{copy.testPendingBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleTestOutcome("failed")}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-2.5 text-xs font-semibold text-red-200 hover:bg-red-500/20 disabled:opacity-50 min-h-[44px]"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{copy.testFailBtn}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 3: PENDING / SUCCESSFUL / FAILED STATES */}
          {step === "state" && currentOrder && (
            <div className="space-y-5">
              {(currentOrder.status === "pending" ||
                currentOrder.status === "processing") && (
                <div className="rounded-2xl border border-amber-500/35 bg-amber-950/20 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-base font-bold text-amber-200">
                        {copy.pendingTitle}
                      </h3>
                      <p className="text-xs text-amber-100/80 leading-relaxed">
                        {copy.pendingDesc}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-amber-500/20 pt-3 text-xs">
                    <div>
                      <dt className="text-slate-400">{copy.orderIdLabel}</dt>
                      <dd className="font-mono text-slate-100">{currentOrder.id}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">{copy.paymentMethodLabel}</dt>
                      <dd className="font-mono text-slate-100">
                        {currentOrder.method.toUpperCase()} ({displayOrderUsd})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">{copy.statusLabel}</dt>
                      <dd className="font-semibold text-amber-300">Pending Verification</dd>
                    </div>
                    {currentOrder.paymeTransactionId && (
                      <div>
                        <dt className="text-slate-400">{copy.transactionIdLabel}</dt>
                        <dd className="font-mono text-slate-200 truncate">
                          {currentOrder.paymeTransactionId}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void refreshOrderStatus(currentOrder.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 min-h-[40px]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>{copy.refreshStatusBtn}</span>
                    </button>

                    {currentOrder.mode === "test" && testVerificationToken && (
                      <>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleTestOutcome("succeeded")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 min-h-[40px]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{copy.testSuccessBtn}</span>
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleTestOutcome("failed")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 min-h-[40px]"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>{copy.testFailBtn}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}

              {currentOrder.status === "succeeded" && (
                <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/20 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-base font-bold text-emerald-200">
                        {copy.successTitle}
                      </h3>
                      <p className="text-xs text-emerald-100/80 leading-relaxed">
                        {copy.successDesc}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-emerald-500/20 pt-3 text-xs">
                    <div>
                      <dt className="text-slate-400">{copy.orderIdLabel}</dt>
                      <dd className="font-mono text-white">{currentOrder.id}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">{copy.statusLabel}</dt>
                      <dd className="font-semibold text-emerald-300">
                        Successful · Active PRO ({currentOrder.mode === "test" ? "Test Mode" : "Live"})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">{copy.paymentMethodLabel}</dt>
                      <dd className="font-mono text-white">
                        {currentOrder.method.toUpperCase()} · {displayOrderUsd}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">{copy.expiresAtLabel}</dt>
                      <dd className="font-mono tabular-nums text-white">
                        {activeExpiry
                          ? new Date(activeExpiry).toLocaleDateString()
                          : `${currentOrder.durationDays} ${copy.daysLabel}`}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {(currentOrder.status === "failed" || currentOrder.status === "cancelled") && (
                <div className="rounded-2xl border border-red-500/35 bg-red-950/20 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-500/20 text-red-300">
                      <XCircle className="h-5 w-5" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display text-base font-bold text-red-200">
                        {copy.failedTitle}
                      </h3>
                      <p className="text-xs text-red-100/85 leading-relaxed">
                        {currentOrder.failureReason || copy.failedDescFallback}
                      </p>
                    </div>
                  </div>

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-red-500/20 pt-3 text-xs">
                    <div>
                      <dt className="text-slate-400">{copy.orderIdLabel}</dt>
                      <dd className="font-mono text-slate-200">{currentOrder.id}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">{copy.statusLabel}</dt>
                      <dd className="font-semibold text-red-300">Failed (PRO not active)</dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom Action Bar with Back & Cancel */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] bg-[#06080F] px-5 py-3.5">
          <div className="flex items-center gap-2">
            {(step === "checkout" ||
              (step === "state" &&
                (currentOrder?.status === "failed" ||
                  currentOrder?.status === "cancelled"))) && (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setStep("select");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/[0.09] min-h-[42px]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{step === "state" ? copy.tryAgainBtn : copy.backBtn}</span>
              </button>
            )}

            {!(step === "state" && currentOrder?.status === "succeeded") && (
              <button
                type="button"
                onClick={() => void handleCancelOrderAndClose()}
                className="inline-flex items-center justify-center rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white min-h-[42px]"
              >
                {copy.cancelBtn}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step === "select" && (
              <button
                type="button"
                disabled={submitting || loadingConfig}
                onClick={() => void handleStartCheckout()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 min-h-[42px]"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{copy.continueBtn}</span>
              </button>
            )}

            {step === "state" && currentOrder?.status === "succeeded" && (
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 min-h-[42px]"
              >
                <Check className="h-4 w-4" />
                <span>{copy.doneBtn}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
