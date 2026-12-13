import React, { useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  Check,
  Crown,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Languages,
  Loader2,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import type { AuthUser, LanguageCode, PricingConfig, ServerQuotaSnapshot } from "../types/chat";
import { LANGUAGE_OPTIONS, type UIStrings } from "../i18n/translations";
import { SynexLogo } from "./SynexLogo";
import { PWAInstallButton } from "./PWAInstallButton";

interface PublicLandingPageProps {
  customLogoUrl: string | null;
  language: LanguageCode;
  pricing?: PricingConfig;
  strings: UIStrings;
  allowNewUsers?: boolean;
  onChangeLanguage: (lang: LanguageCode) => void;
  onAuthSuccess: (payload: {
    adminAuthenticated?: boolean;
    user: AuthUser;
    quota: ServerQuotaSnapshot;
  }) => void;
  onOpenAdminConsole: () => void;
}

interface LandingCopy {
  navFeatures: string;
  navPlans: string;
  navSignIn: string;
  heroBadge: string;
  heroTitle: string;
  heroDescription: string;
  ctaGetStarted: string;
  ctaSignIn: string;
  featuresHeading: string;
  featuresSubheading: string;
  features: Array<{
    title: string;
    description: string;
  }>;
  plansHeading: string;
  plansSubheading: string;
  freeTitle: string;
  freePrice: string;
  freeDesc: string;
  freeBullets: string[];
  proTitle: string;
  proDesc: string;
  proBullets: string[];
  footerPrivacyNote: string;
}

function getLandingCopy(lang: LanguageCode): LandingCopy {
  if (lang === "uz") {
    return {
      navFeatures: "Imkoniyatlar",
      navPlans: "Tariflar",
      navSignIn: "Kirish",
      heroBadge: "Ko'p tilli intellektual yordamchi",
      heroTitle: "SYNEX AI",
      heroDescription:
        "SYNEX AI is an intelligent AI assistant for chat, productivity and more. Matn, kod, tasvir tahlili va real vaqtli ovozli muloqot bitta tezkor platformada.",
      ctaGetStarted: "Bepul boshlash",
      ctaSignIn: "Hisobga kirish",
      featuresHeading: "Tezkor va aqlli ish jarayoni uchun yaratilgan",
      featuresSubheading:
        "Suhbatlar, rasm tahlili, ovozli yordam va avtomatik til moslashuvi — barcha qurilmalarda qulay.",
      features: [
        {
          title: "Real vaqtli AI suhbat",
          description:
            "Savollar, dasturlash, yozish va tahlil uchun tezkor oqimli javoblar hamda to'liq kontekst saqlanishi.",
        },
        {
          title: "Tasvir va ko'rish tahlili",
          description:
            "Skrinshotlar, hujjatlar va rasmlarni yuklab, aniq tushuntirish va yechimlarni darhol oling.",
        },
        {
          title: "Ovozli muloqot va diktovka",
          description:
            "Ovozli xabarlarni matnga aylantiring va real vaqtli ovozli suhbat rejimidan foydalaning.",
        },
        {
          title: "Avtomatik til moslashuvi",
          description:
            "O'zbek, rus, ingliz, turk, arab va boshqa tillarni avtomatik aniqlab, o'sha tilda javob beradi.",
        },
      ],
      plansHeading: "Oddiy va shaffof tariflar",
      plansSubheading: "Bepul boshlang yoki cheksiz imkoniyatlar uchun Pro tarifiga o'ting.",
      freeTitle: "Free",
      freePrice: "$0",
      freeDesc: "Kundalik savollar, o'qish va tezkor vazifalar uchun.",
      freeBullets: [
        "Kundalik AI xabar limiti",
        "Avtomatik til aniqlash",
        "Shaxsiy chat tarixi",
      ],
      proTitle: "Pro",
      proDesc: "Kuchli unumdorlik, tasvir tahlili va ovozli rejim uchun.",
      proBullets: [
        "Cheksiz AI suhbat va tezkor oqim",
        "Cheksiz rasm tahlili va ovozli muloqot",
        "HUMO va VISA orqali xavfsiz to'lov",
      ],
      footerPrivacyNote:
        "Shaxsiy chatlar va boshqaruv paneli faqat avtorizatsiyadan so'ng ochiladi va qidiruv tizimlariga chiqarilmaydi.",
    };
  }

  if (lang === "ru") {
    return {
      navFeatures: "Возможности",
      navPlans: "Тарифы",
      navSignIn: "Войти",
      heroBadge: "Мультиязычный AI-ассистент",
      heroTitle: "SYNEX AI",
      heroDescription:
        "SYNEX AI is an intelligent AI assistant for chat, productivity and more. Быстрые потоковые ответы, анализ изображений, голосовой режим и работа с кодом.",
      ctaGetStarted: "Начать бесплатно",
      ctaSignIn: "Войти в аккаунт",
      featuresHeading: "Создан для скорости и высокой продуктивности",
      featuresSubheading:
        "Общайтесь текстом и голосом, анализируйте изображения и мгновенно переключайтесь между языками.",
      features: [
        {
          title: "Потоковый AI-чат",
          description:
            "Мгновенные ответы в реальном времени для учебы, разработки, текстов и ежедневных задач.",
        },
        {
          title: "Распознавание изображений",
          description:
            "Загружайте скриншоты, схемы и фотографии для точного анализа и разбора деталей.",
        },
        {
          title: "Голосовой режим и диктовка",
          description:
            "Распознавание речи и живой голосовой диалог прямо в браузере с любого устройства.",
        },
        {
          title: "Автоопределение языка",
          description:
            "Ассистент автоматически определяет язык сообщения (русский, узбекский, английский и др.) и отвечает на нем.",
        },
      ],
      plansHeading: "Прозрачные тарифы",
      plansSubheading: "Начните бесплатно или подключите Pro для безлимитной работы.",
      freeTitle: "Free",
      freePrice: "$0",
      freeDesc: "Для повседневного общения и быстрого знакомства с платформой.",
      freeBullets: [
        "Ежедневный лимит AI-сообщений",
        "Автоопределение языка ответа",
        "Изолированная история чатов",
      ],
      proTitle: "Pro",
      proDesc: "Максимум скорости, изображений и голосовых возможностей.",
      proBullets: [
        "Безлимитные сообщения и диалоги",
        "Безлимитный анализ изображений и голос",
        "Безопасная оплата через HUMO и VISA",
      ],
      footerPrivacyNote:
        "Личные чаты пользователей и панель администратора защищены авторизацией и закрыты от индексации поисковыми системами.",
    };
  }

  return {
    navFeatures: "Features",
    navPlans: "Pricing",
    navSignIn: "Sign In",
    heroBadge: "Intelligent Multimodal Workspace",
    heroTitle: "SYNEX AI",
    heroDescription:
      "SYNEX AI is an intelligent AI assistant for chat, productivity and more.",
    ctaGetStarted: "Get Started Free",
    ctaSignIn: "Sign In",
    featuresHeading: "Built for speed, clarity, and daily productivity",
    featuresSubheading:
      "Real-time streaming answers, image understanding, live voice chat, and automatic language matching across desktop and mobile.",
    features: [
      {
        title: "Real-Time Streaming Chat",
        description:
          "Instant token-by-token responses for writing, research, coding, and everyday productivity with preserved conversation context.",
      },
      {
        title: "Vision & Image Analysis",
        description:
          "Upload screenshots, documents, or photos to extract insights, summarize content, and solve visual problems accurately.",
      },
      {
        title: "Voice Chat & Dictation",
        description:
          "Speak naturally with browser or neural voice synthesis and hands-free real-time voice conversations.",
      },
      {
        title: "Automatic Language Matching",
        description:
          "Automatically detects English, Uzbek, Russian, Turkish, Arabic, and more — switching seamlessly as you type.",
      },
    ],
    plansHeading: "Simple, transparent pricing",
    plansSubheading: "Start with a free account or upgrade to Pro anytime.",
    freeTitle: "Free",
    freePrice: "$0",
    freeDesc: "For daily questions, quick research, and testing workflows.",
    freeBullets: [
      "Daily AI chat messages included",
      "Automatic language detection",
      "Private account chat history",
    ],
    proTitle: "Pro",
    proDesc: "For unlimited messaging, vision analysis, and voice productivity.",
    proBullets: [
      "Unlimited streaming AI conversations",
      "Unlimited image analysis & voice mode",
      "Fast HUMO & VISA checkout options",
    ],
    footerPrivacyNote:
      "Private user chats, personal data, and admin controls require authentication and are excluded from search engine indexing.",
  };
}

function formatPlanPrice(amount: number, currency: string): string {
  if (currency === "UZS") return `${Math.round(amount).toLocaleString()} UZS`;
  const sym = currency === "EUR" ? "€" : "$";
  return `${sym}${amount}`;
}

export const PublicLandingPage: React.FC<PublicLandingPageProps> = ({
  customLogoUrl,
  language,
  pricing,
  strings,
  allowNewUsers = true,
  onChangeLanguage,
  onAuthSuccess,
  onOpenAdminConsole,
}) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const authSectionRef = useRef<HTMLDivElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const effectiveLang: LanguageCode = useMemo(() => {
    if (language !== "auto") return language;
    if (typeof navigator !== "undefined") {
      const nav = navigator.language.toLowerCase();
      if (nav.startsWith("uz")) return "uz";
      if (nav.startsWith("ru")) return "ru";
    }
    return "en";
  }, [language]);

  const copy = useMemo(() => getLandingCopy(effectiveLang), [effectiveLang]);
  const proPriceText = formatPlanPrice(pricing?.proMonthly ?? 5, pricing?.currency ?? "USD");

  const focusAuthMode = (nextMode: "login" | "register") => {
    setMode(nextMode);
    setError(null);
    authSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      if (nextMode === "register") {
        nameInputRef.current?.focus();
      } else {
        emailInputRef.current?.focus();
      }
    }, 150);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body =
        mode === "register"
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "SYNEX-AI",
        },
        body: JSON.stringify(body),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        adminAuthenticated?: boolean;
        user?: AuthUser;
        quota?: ServerQuotaSnapshot;
        error?: string;
      };

      if (!res.ok || !data.user || !data.quota) {
        setError(data.error || "Authentication failed. Please verify your details.");
        return;
      }

      onAuthSuccess({
        adminAuthenticated: Boolean(data.adminAuthenticated),
        user: data.user,
        quota: data.quota,
      });
    } catch {
      setError("Network error while signing in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col bg-[#050508] text-slate-100">
      {/* Subtle atmospheric black/blue/purple top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-96 bg-[radial-gradient(ellipse_65%_50%_at_50%_-10%,rgba(59,130,246,0.18),rgba(139,92,246,0.12),transparent)]"
      />

      {/* Public Navigation Header */}
      <header className="relative z-20 border-b border-white/[0.06] bg-[#050508]/85 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <a href="/" className="flex items-center gap-2.5 shrink-0">
            <SynexLogo customLogoUrl={customLogoUrl} size={34} />
            <span className="font-display text-base font-bold tracking-tight text-white">
              SYNEX AI
            </span>
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
          >
            <a href="#features" className="hover:text-white transition-colors">
              {copy.navFeatures}
            </a>
            <a href="#plans" className="hover:text-white transition-colors">
              {copy.navPlans}
            </a>
            <button
              type="button"
              onClick={() => focusAuthMode("login")}
              className="hover:text-white transition-colors cursor-pointer"
            >
              {copy.navSignIn}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0C0F1A] px-2.5 py-1.5 min-h-[38px]">
              <Globe className="h-3.5 w-3.5 text-blue-400" />
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
                aria-label={strings.languageLabel}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none cursor-pointer"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-[#0C0F1A]">
                    {opt.nativeName}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onOpenAdminConsole}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-600/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/25 transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
              <span className="hidden sm:inline">{strings.auth.ownerAdminLink}</span>
              <span className="sm:hidden">Admin</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1">
        {/* Hero + Embedded Access Card */}
        <section className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3.5 py-1.5 text-xs font-medium text-blue-200">
              <Sparkles className="h-3.5 w-3.5 text-purple-400" />
              <span>{copy.heroBadge}</span>
            </div>

            <div className="space-y-4">
              <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl [text-wrap:balance]">
                <span className="bg-gradient-to-r from-white via-blue-100 to-purple-300 bg-clip-text text-transparent">
                  {copy.heroTitle}
                </span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                {copy.heroDescription}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => focusAuthMode("register")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-3 text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 transition-all min-h-[44px]"
              >
                <span>{copy.ctaGetStarted}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => focusAuthMode("login")}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0C0F1A] px-5 py-3 text-sm font-semibold text-slate-200 hover:border-blue-500/40 hover:text-white transition-all min-h-[44px]"
              >
                <KeyRound className="h-4 w-4 text-blue-400" />
                <span>{copy.ctaSignIn}</span>
              </button>
              <PWAInstallButton variant="compact" className="px-4 py-3 min-h-[44px] text-sm" />
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0D16] px-3 py-2.5">
                <p className="text-xs font-semibold text-white">Streaming Chat</p>
                <p className="text-[11px] text-slate-400">Low-latency AI</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0D16] px-3 py-2.5">
                <p className="text-xs font-semibold text-white">Vision Ready</p>
                <p className="text-[11px] text-slate-400">Image analysis</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0D16] px-3 py-2.5">
                <p className="text-xs font-semibold text-white">Live Voice</p>
                <p className="text-[11px] text-slate-400">Speak naturally</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0D16] px-3 py-2.5">
                <p className="text-xs font-semibold text-white">Auto Language</p>
                <p className="text-[11px] text-slate-400">UZ · RU · EN · TR</p>
              </div>
            </div>
          </div>

          {/* Sign In / Create Account Panel */}
          <div ref={authSectionRef} id="auth-panel" className="lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-[#0A0D16] p-6 sm:p-7 shadow-2xl space-y-5">
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-bold text-white">
                  {mode === "register" ? strings.auth.registerTab : strings.auth.signInTab}
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  {strings.auth.subtitle}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#06070D] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors min-h-[38px] ${
                    mode === "login"
                      ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {strings.auth.signInTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors min-h-[38px] ${
                    mode === "register"
                      ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {strings.auth.registerTab}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === "register" && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-slate-300">
                      {strings.auth.nameLabel}
                    </span>
                    <input
                      ref={nameInputRef}
                      type="text"
                      required
                      minLength={2}
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Azizbek Karimov"
                      className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none min-h-[44px]"
                    />
                  </label>
                )}

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">
                    {strings.auth.emailLabel}
                  </span>
                  <input
                    ref={emailInputRef}
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none min-h-[44px]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-slate-300">
                    {strings.auth.passwordLabel}
                  </span>
                  <input
                    type="password"
                    required
                    minLength={mode === "register" ? 6 : 1}
                    autoComplete={mode === "register" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none min-h-[44px]"
                  />
                </label>

                {mode === "register" && !allowNewUsers && (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
                    New registrations are currently paused by the administrator.
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-red-500/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || (mode === "register" && !allowNewUsers)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 transition-all min-h-[44px]"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : mode === "register" ? (
                    <UserPlus className="h-4 w-4" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  <span>
                    {mode === "register" ? strings.auth.registerBtn : strings.auth.signInBtn}
                  </span>
                </button>
              </form>

              <p className="text-center text-[11px] text-slate-500 leading-relaxed">
                {strings.auth.independentQuotaNote}{" "}
                <span className="font-mono text-purple-300">
                  PRO: {proPriceText} / {pricing?.proDurationDays ?? 30} {strings.daysUnit}
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Core Capabilities Section */}
        <section
          id="features"
          className="border-t border-white/[0.06] bg-[#070910]/70 py-14 sm:py-16"
        >
          <div className="mx-auto w-full max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl [text-wrap:balance]">
                {copy.featuresHeading}
              </h2>
              <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
                {copy.featuresSubheading}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {copy.features.map((feat, idx) => {
                const icons = [Sparkles, ImageIcon, AudioLines, Languages];
                const Icon = icons[idx % icons.length];
                return (
                  <article
                    key={feat.title}
                    className="rounded-2xl border border-white/10 bg-[#0A0D16] p-5 space-y-3"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-blue-500/25 bg-blue-500/10 text-blue-400">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-display text-base font-semibold text-white">
                      {feat.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-400 sm:text-sm">
                      {feat.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Plans Summary Section */}
        <section id="plans" className="border-t border-white/[0.06] py-14 sm:py-16">
          <div className="mx-auto w-full max-w-6xl space-y-8 px-4 sm:px-6">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-bold text-white sm:text-3xl [text-wrap:balance]">
                {copy.plansHeading}
              </h2>
              <p className="text-sm leading-relaxed text-slate-400 sm:text-base">
                {copy.plansSubheading}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <article className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0A0D16] p-6 space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-white">{copy.freeTitle}</h3>
                    <span className="font-mono text-xl font-bold text-slate-200">
                      {copy.freePrice}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400">{copy.freeDesc}</p>
                  <ul className="space-y-2 pt-2">
                    {copy.freeBullets.map((item) => (
                      <li key={item} className="flex items-center gap-2 text-xs text-slate-300 sm:text-sm">
                        <Check className="h-4 w-4 shrink-0 text-blue-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => focusAuthMode("register")}
                  className="w-full rounded-xl border border-white/15 bg-[#0D111E] px-4 py-2.5 text-sm font-semibold text-white hover:border-blue-500/40 transition-colors min-h-[44px]"
                >
                  {copy.ctaGetStarted}
                </button>
              </article>

              <article className="flex flex-col justify-between rounded-2xl border border-purple-500/35 bg-gradient-to-b from-[#111428] to-[#0A0D16] p-6 space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Crown className="h-5 w-5 text-purple-400" />
                      <h3 className="font-display text-lg font-bold text-white">
                        {copy.proTitle}
                      </h3>
                    </div>
                    <span className="font-mono text-xl font-bold text-purple-200">
                      {proPriceText}
                      <span className="text-xs font-normal text-slate-400">
                        {" "}
                        / {pricing?.proDurationDays ?? 30} {strings.daysUnit}
                      </span>
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">{copy.proDesc}</p>
                  <ul className="space-y-2 pt-2">
                    {copy.proBullets.map((item) => (
                      <li key={item} className="flex items-center gap-2 text-xs text-slate-200 sm:text-sm">
                        <Check className="h-4 w-4 shrink-0 text-purple-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => focusAuthMode("register")}
                  className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-purple-500 transition-all min-h-[44px]"
                >
                  {strings.upgradeProCta}
                </button>
              </article>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/[0.06] bg-[#050508] pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-3 px-4 text-center sm:flex-row sm:px-6 sm:text-left">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
            <SynexLogo customLogoUrl={customLogoUrl} size={22} />
            <span>SYNEX AI</span>
          </div>
          <p className="text-[11px] text-slate-500 max-w-2xl">
            {copy.footerPrivacyNote}
          </p>
        </div>
      </footer>
    </div>
  );
};
