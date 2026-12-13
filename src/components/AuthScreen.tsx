import React, { useState } from "react";
import { Globe, KeyRound, Loader2, ShieldCheck, UserPlus } from "lucide-react";
import type { AuthUser, LanguageCode, PricingConfig, ServerQuotaSnapshot } from "../types/chat";
import { LANGUAGE_OPTIONS, type UIStrings } from "../i18n/translations";
import { SynexLogo } from "./SynexLogo";

interface AuthScreenProps {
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

function formatPlanPrice(amount: number, currency: string): string {
  if (currency === "UZS") return `${Math.round(amount).toLocaleString()} UZS`;
  const sym = currency === "EUR" ? "€" : "$";
  return `${sym}${amount}`;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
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
    <div className="relative flex min-h-[100dvh] w-full flex-col justify-between bg-[#050508] text-slate-100 p-4 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_60%_50%_at_50%_-10%,rgba(59,130,246,0.16),rgba(139,92,246,0.10),transparent)]"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SynexLogo customLogoUrl={customLogoUrl} size={34} />
          <span className="font-display text-base font-bold tracking-tight text-white">
            SYNEX AI
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0C0F1A] px-2.5 py-1.5">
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
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-600/15 px-3 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/25 transition-colors whitespace-nowrap shrink-0 min-h-[36px]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
            <span className="hidden sm:inline">{strings.auth.ownerAdminLink}</span>
            <span className="sm:hidden">Admin</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-md py-8">
        <div className="rounded-2xl border border-white/10 bg-[#0A0D16] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="space-y-2 text-center">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white [text-wrap:balance]">
              SYNEX AI
            </h1>
            <p className="text-xs leading-relaxed text-slate-400">
              {strings.auth.subtitle}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#06070D] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError(null);
              }}
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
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
              className={`rounded-lg py-2 text-xs font-semibold transition-colors ${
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
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Azizbek Karimov"
                  className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                {strings.auth.emailLabel}
              </span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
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
                className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none"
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
              PRO: {formatPlanPrice(pricing?.proMonthly ?? 5, pricing?.currency ?? "USD")} /{" "}
              {pricing?.proDurationDays ?? 30} {strings.daysUnit}
            </span>
          </p>
        </div>
      </main>

      <footer className="relative z-10 mx-auto w-full max-w-5xl text-center text-[11px] text-slate-500">
        {strings.disclaimer}
      </footer>
    </div>
  );
};
