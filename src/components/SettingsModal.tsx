import React, { useState } from "react";
import {
  Check,
  Crown,
  Download,
  ShieldCheck,
  Sliders,
  Trash2,
  User,
  X,
} from "lucide-react";
import {
  TIER_LIMITS,
  type AccountTier,
  type AppSettings,
  type DailyUsage,
  type LanguageCode,
  type PricingConfig,
  type ResponseStyle,
  type ServerQuotaSnapshot,
  type SubscriptionStatus,
  type TierLimits,
  type UserProfile,
} from "../types/chat";
import { AI_LANGUAGE_OPTIONS, LANGUAGE_OPTIONS, type UIStrings } from "../i18n/translations";
import { SynexLogo } from "./SynexLogo";

export type SettingsTab = "profile" | "settings" | "plan";

interface SettingsModalProps {
  isOpen: boolean;
  initialTab?: SettingsTab;
  profile: UserProfile;
  settings: AppSettings;
  tier: AccountTier;
  isOwner?: boolean;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionExpiresAt?: number | null;
  quota?: ServerQuotaSnapshot | null;
  tierLimits?: Record<AccountTier, TierLimits>;
  pricing?: PricingConfig;
  usage: DailyUsage;
  savedChatsCount: number;
  customLogoUrl: string | null;
  strings: UIStrings;
  onClose: () => void;
  onUpdateProfile: (next: UserProfile) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onOpenLogoModal: () => void;
  onOpenAdminConsole?: () => void;
  onOpenUpgradeCheckout?: () => void;
  onExportChats: () => void;
  onClearAllChats: () => void;
  onSignOut?: () => void;
}

const VOICE_OPTIONS = ["Zephyr", "Kore", "Puck", "Charon", "Fenrir"];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  initialTab = "profile",
  profile,
  settings,
  tier,
  isOwner = false,
  subscriptionStatus = "none",
  subscriptionExpiresAt = null,
  quota,
  tierLimits = TIER_LIMITS,
  pricing,
  usage,
  savedChatsCount,
  customLogoUrl,
  strings,
  onClose,
  onUpdateProfile,
  onUpdateSettings,
  onOpenLogoModal,
  onOpenAdminConsole,
  onOpenUpgradeCheckout,
  onExportChats,
  onClearAllChats,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showProUpgradeNotice, setShowProUpgradeNotice] = useState(false);

  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setConfirmClear(false);
      setShowProUpgradeNotice(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const limits = tierLimits[tier];
  const s = strings.settingsModal;
  const effectivePricing: PricingConfig = pricing ?? {
    currency: "USD",
    freeMonthly: 0,
    proMonthly: 5,
    proAnnual: 50,
    proDurationDays: 30,
    billingEnabled: false,
    billingNote: "",
  };
  const proDurationDays = effectivePricing.proDurationDays || 30;
  const effectiveExpiry = quota?.subscriptionExpiresAt ?? subscriptionExpiresAt;

  const formatMeter = (used: number, max: number | null) =>
    max === null ? `${used} / ${strings.unlimited}` : `${used} / ${max}`;

  const formatPrice = (amount: number, currency: string) => {
    if (currency === "UZS") return `${Math.round(amount).toLocaleString()} UZS`;
    const sym = currency === "EUR" ? "€" : "$";
    return `${sym}${amount}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5">
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#080A12] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/[0.08] px-5 py-4">
          <h2 className="font-display text-base sm:text-lg font-semibold text-white">
            {s.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-white/[0.08] bg-[#06070D] px-4 py-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "profile"
                ? "bg-gradient-to-r from-blue-600/25 to-purple-600/25 text-white border border-blue-500/30"
                : "text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent"
            }`}
          >
            <User className="h-3.5 w-3.5 text-blue-400" />
            <span>{s.tabProfile}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settings")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "settings"
                ? "bg-gradient-to-r from-blue-600/25 to-purple-600/25 text-white border border-blue-500/30"
                : "text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent"
            }`}
          >
            <Sliders className="h-3.5 w-3.5 text-purple-400" />
            <span>{s.tabSettings}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("plan")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "plan"
                ? "bg-gradient-to-r from-blue-600/25 to-purple-600/25 text-white border border-blue-500/30"
                : "text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent"
            }`}
          >
            <Crown className="h-3.5 w-3.5 text-blue-300" />
            <span>{s.tabPlan}</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {activeTab === "profile" && (
            <div className="space-y-5">
              {/* Brand & Avatar summary */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0C0F1A] p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-purple-600 font-display text-base font-bold text-white">
                    {profile.name.trim().slice(0, 2).toUpperCase() || "SX"}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate font-display text-sm font-semibold text-white">
                      {profile.name || "SYNEX User"}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {profile.email || "user@synex.ai"} ·{" "}
                      <span className="text-blue-400 font-medium">
                        {tier === "pro" ? strings.proPlan : strings.freePlan}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <SynexLogo customLogoUrl={customLogoUrl} size={32} />
                  <button
                    type="button"
                    onClick={onOpenLogoModal}
                    className="rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                  >
                    {s.manageLogo}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.displayName}
                  </span>
                  <input
                    type="text"
                    value={profile.name}
                    onChange={(e) =>
                      onUpdateProfile({ ...profile, name: e.target.value })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                  />
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.email}
                  </span>
                  <input
                    type="email"
                    readOnly
                    value={profile.email}
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B]/60 px-3.5 py-2.5 text-sm text-slate-400 cursor-not-allowed focus:outline-none"
                  />
                </label>
              </div>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-slate-300">
                  {s.customInstructions}
                </span>
                <p className="text-xs text-slate-500">
                  {s.customInstructionsHint}
                </p>
                <textarea
                  rows={4}
                  value={profile.customInstructions}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      customInstructions: e.target.value,
                    })
                  }
                  placeholder="e.g. I am a software developer. Prefer concise answers with TypeScript examples."
                  className="w-full rounded-xl border border-white/10 bg-[#0D101B] p-3.5 text-sm text-white placeholder:text-slate-600 focus:border-blue-500 focus:outline-none resize-none"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                {onSignOut && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onSignOut();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{strings.signOut}</span>
                  </button>
                )}

                {isOwner && onOpenAdminConsole && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdminConsole();
                    }}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-blue-500/35 bg-gradient-to-r from-blue-600/20 to-purple-600/20 px-4 py-2 text-xs font-semibold text-white hover:from-blue-600/35 hover:to-purple-600/35 transition-colors whitespace-nowrap shrink-0"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
                    <span>{strings.adminDashboard}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {activeTab === "settings" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.defaultLanguage}
                  </span>
                  <select
                    value={settings.language}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        language: e.target.value as LanguageCode,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code} className="bg-[#0D101B]">
                        {opt.nativeName} ({opt.label})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.aiResponseLanguage}
                  </span>
                  <select
                    value={settings.aiResponseLanguage ?? "auto"}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        aiResponseLanguage: e.target.value as LanguageCode,
                      })
                    }
                    title={s.aiResponseLanguageHint}
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {AI_LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code} className="bg-[#0D101B]">
                        {opt.nativeName} ({opt.label})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.voiceEngine}
                  </span>
                  <select
                    value={settings.voiceEngine}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        voiceEngine: e.target.value as AppSettings["voiceEngine"],
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    <option value="auto" className="bg-[#0D101B]">
                      {s.engineAuto}
                    </option>
                    <option value="browser" className="bg-[#0D101B]">
                      {s.engineBrowser}
                    </option>
                    <option value="neural" className="bg-[#0D101B]">
                      {s.engineNeural}
                    </option>
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.voicePersona}
                  </span>
                  <select
                    value={settings.voiceName}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        voiceName: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v} className="bg-[#0D101B]">
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-slate-300">
                    {s.voiceStyle}
                  </span>
                  <select
                    value={settings.voiceStyle}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        voiceStyle: e.target.value as AppSettings["voiceStyle"],
                      })
                    }
                    className="w-full rounded-xl border border-white/10 bg-[#0D101B] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none cursor-pointer"
                  >
                    {(["natural", "clear", "calm", "energetic"] as const).map((st) => (
                      <option key={st} value={st} className="bg-[#0D101B]">
                        {s.voiceStyles[st]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Response Style */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300 block">
                  {s.responseStyle}
                </span>
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.08] bg-[#0C0F1A] p-1">
                  {(
                    [
                      { id: "balanced", label: s.styleBalanced },
                      { id: "concise", label: s.styleConcise },
                      { id: "detailed", label: s.styleDetailed },
                    ] as Array<{ id: ResponseStyle; label: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, responseStyle: item.id })
                      }
                      className={`rounded-lg py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        settings.responseStyle === item.id
                          ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto-speak toggle */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/[0.08] bg-[#0C0F1A] p-4">
                <div className="space-y-0.5">
                  <div className="text-sm font-medium text-white">
                    {s.autoSpeak}
                  </div>
                  <div className="text-xs text-slate-400">{s.autoSpeakHint}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoSpeakResponses}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      autoSpeakResponses: !settings.autoSpeakResponses,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    settings.autoSpeakResponses
                      ? "bg-gradient-to-r from-blue-600 to-purple-600"
                      : "bg-white/15"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
                      settings.autoSpeakResponses ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Data Management */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
                <button
                  type="button"
                  onClick={onExportChats}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 text-blue-400" />
                  <span>{s.exportChats}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (confirmClear) {
                      onClearAllChats();
                      setConfirmClear(false);
                    } else {
                      setConfirmClear(true);
                    }
                  }}
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    confirmClear
                      ? "border-red-500/50 bg-red-500/20 text-red-200"
                      : "border-red-500/25 bg-red-500/10 text-red-300 hover:bg-red-500/20"
                  }`}
                >
                  <Trash2 className="h-4 w-4" />
                  <span>
                    {confirmClear ? strings.clearHistoryConfirm : s.clearAllChats}
                  </span>
                </button>
              </div>
            </div>
          )}

          {activeTab === "plan" && (
            <div className="space-y-5">
              {/* Today's server-backed usage summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-white/[0.08] bg-[#0C0F1A] p-3.5">
                  <div className="text-[11px] text-slate-400">{s.usageMessages}</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-white">
                    {formatMeter(quota?.used.messages ?? usage.messages, limits.dailyMessages)}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0C0F1A] p-3.5">
                  <div className="text-[11px] text-slate-400">{s.usageImages}</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-white">
                    {formatMeter(
                      quota?.used.imageAnalyses ?? usage.imageAnalyses,
                      limits.dailyImageAnalyses
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0C0F1A] p-3.5">
                  <div className="text-[11px] text-slate-400">{s.usageVoice}</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-white">
                    {formatMeter(
                      quota?.used.voiceActions ?? usage.voiceActions,
                      limits.dailyVoiceActions
                    )}
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#0C0F1A] p-3.5">
                  <div className="text-[11px] text-slate-400">{s.savedCount}</div>
                  <div className="mt-1 font-mono tabular-nums text-sm font-semibold text-white">
                    {formatMeter(savedChatsCount, limits.maxSavedChats)}
                  </div>
                </div>
              </div>

              {quota?.resetAt && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0C0F1A] px-4 py-2.5 text-xs text-slate-300">
                  <span>{strings.resetsAt}</span>
                  <span className="font-mono tabular-nums text-blue-300">
                    {new Date(quota.resetAt).toLocaleString()}
                  </span>
                </div>
              )}

              {/* FREE vs PRO comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* FREE Card */}
                <div
                  className={`flex flex-col justify-between rounded-2xl border p-5 space-y-4 transition-colors ${
                    tier === "free"
                      ? "border-blue-500/45 bg-[#0E1322]"
                      : "border-white/[0.08] bg-[#0B0D16]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-white">
                        {s.freeTitle}
                      </h3>
                      {tier === "free" && (
                        <span className="text-xs font-semibold text-blue-400">
                          {s.activeLabel}
                        </span>
                      )}
                    </div>
                    <div className="font-mono tabular-nums text-lg font-bold text-white">
                      {formatPrice(effectivePricing.freeMonthly, effectivePricing.currency)}
                      <span className="text-xs font-normal text-slate-400">
                        {" "}
                        / {proDurationDays} {strings.daysUnit}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {s.freeDesc}
                    </p>
                    <ul className="space-y-2 pt-1 text-xs text-slate-300">
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-400 mt-0.5" />
                        <span>
                          {tierLimits.free.dailyMessages ?? strings.unlimited} / day messages
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-400 mt-0.5" />
                        <span>
                          {tierLimits.free.dailyImageAnalyses ?? strings.unlimited} / day images ({tierLimits.free.maxImagesPerMessage} max/msg)
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-400 mt-0.5" />
                        <span>
                          {tierLimits.free.dailyVoiceActions ?? strings.unlimited} / day voice actions
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-blue-400 mt-0.5" />
                        <span>
                          {tierLimits.free.maxSavedChats ?? strings.unlimited} saved conversations
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div
                    className={`w-full rounded-xl py-2.5 text-center text-xs font-semibold ${
                      tier === "free"
                        ? "border border-blue-500/30 bg-blue-500/15 text-blue-200"
                        : "border border-white/10 bg-white/[0.03] text-slate-400"
                    }`}
                  >
                    {tier === "free" ? s.activeLabel : "Default Account Tier"}
                  </div>
                </div>

                {/* PRO Card */}
                <div
                  className={`flex flex-col justify-between rounded-2xl border p-5 space-y-4 transition-colors ${
                    tier === "pro"
                      ? "border-purple-500/50 bg-gradient-to-b from-[#131229] to-[#0B0D18]"
                      : "border-white/[0.08] bg-[#0B0D16]"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-white">
                        {s.proTitle}
                      </h3>
                      {tier === "pro" && subscriptionStatus === "active" && (
                        <span className="text-xs font-semibold text-purple-300">
                          {strings.verifiedProBadge}
                        </span>
                      )}
                    </div>
                    <div className="font-mono tabular-nums text-lg font-bold text-white">
                      {formatPrice(effectivePricing.proMonthly, effectivePricing.currency)}
                      <span className="text-xs font-normal text-slate-400">
                        {" "}
                        / {proDurationDays} {strings.daysUnit}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {s.proDesc}
                    </p>
                    <ul className="space-y-2 pt-1 text-xs text-slate-200">
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-purple-400 mt-0.5" />
                        <span>
                          {tierLimits.pro.dailyMessages ?? strings.unlimited} daily AI messages
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-purple-400 mt-0.5" />
                        <span>
                          {tierLimits.pro.dailyImageAnalyses ?? strings.unlimited} daily image analyses ({tierLimits.pro.maxImagesPerMessage} max/msg)
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-purple-400 mt-0.5" />
                        <span>
                          {tierLimits.pro.dailyVoiceActions ?? strings.unlimited} daily voice input, output & live chat
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check className="h-3.5 w-3.5 shrink-0 text-purple-400 mt-0.5" />
                        <span>
                          {tierLimits.pro.maxSavedChats ?? strings.unlimited} saved conversations & JSON export
                        </span>
                      </li>
                    </ul>
                  </div>

                  {tier === "pro" && subscriptionStatus === "active" ? (
                    <div className="w-full rounded-xl border border-purple-500/40 bg-purple-500/20 py-2.5 px-3 text-center text-xs font-semibold text-purple-200 space-y-0.5">
                      <div>
                        {strings.verifiedProBadge} · {proDurationDays} {strings.daysUnit}
                      </div>
                      {effectiveExpiry && !isOwner && (
                        <div className="font-mono text-[11px] font-normal text-purple-200/80">
                          {strings.subscriptionExpiresLabel}:{" "}
                          {new Date(effectiveExpiry).toLocaleDateString()}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenUpgradeCheckout) {
                          onClose();
                          onOpenUpgradeCheckout();
                        } else {
                          setShowProUpgradeNotice((v) => !v);
                        }
                      }}
                      className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 py-2.5 px-3 text-center text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 transition-all"
                    >
                      {strings.upgradeProCta} —{" "}
                      {formatPrice(effectivePricing.proMonthly, effectivePricing.currency)} /{" "}
                      {proDurationDays} {strings.daysUnit}
                    </button>
                  )}
                </div>
              </div>

              {showProUpgradeNotice && tier !== "pro" && (
                <div className="rounded-xl border border-purple-500/35 bg-purple-950/25 px-4 py-3 text-xs text-purple-100 leading-relaxed">
                  <span className="font-semibold">
                    SYNEX PRO ({formatPrice(effectivePricing.proMonthly, effectivePricing.currency)} /{" "}
                    {proDurationDays} {strings.daysUnit}):
                  </span>{" "}
                  {strings.proRequiresAdminVerification}
                </div>
              )}

              <p className="text-xs text-slate-500 leading-relaxed">
                {effectivePricing.billingNote || strings.proRequiresAdminVerification}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
