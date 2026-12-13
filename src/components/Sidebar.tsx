import React, { useMemo, useState } from "react";
import {
  Check,
  Crown,
  Globe,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  TIER_LIMITS,
  type AccountTier,
  type ChatSession,
  type DailyUsage,
  type LanguageCode,
  type PricingConfig,
  type UserProfile,
} from "../types/chat";
import { LANGUAGE_OPTIONS, type UIStrings } from "../i18n/translations";
import type { SettingsTab } from "./SettingsModal";
import { SynexLogo } from "./SynexLogo";
import { PWAInstallButton } from "./PWAInstallButton";

interface SidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  language: LanguageCode;
  customLogoUrl: string | null;
  profile: UserProfile;
  tier: AccountTier;
  isOwner?: boolean;
  pricing?: PricingConfig;
  subscriptionExpiresAt?: number | null;
  dailyMessageLimit?: number | null;
  remainingMessages?: number | null;
  usage: DailyUsage;
  strings: UIStrings;
  isOpenMobile: boolean;
  isCollapsedDesktop: boolean;
  onCloseMobile: () => void;
  onToggleCollapseDesktop: () => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onTogglePinSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onChangeLanguage: (lang: LanguageCode) => void;
  onOpenSettings: (tab?: SettingsTab) => void;
  onOpenUpgradeCheckout?: () => void;
  onOpenAdminDashboard?: () => void;
  onSignOut?: () => void;
}

function formatSidebarPrice(amount: number, currency: string): string {
  if (currency === "UZS") return `${Math.round(amount).toLocaleString()} UZS`;
  const sym = currency === "EUR" ? "€" : "$";
  return `${sym}${amount}`;
}

export const Sidebar: React.FC<SidebarProps> = ({
  sessions,
  activeSessionId,
  language,
  customLogoUrl,
  profile,
  tier,
  isOwner = false,
  pricing,
  subscriptionExpiresAt,
  dailyMessageLimit,
  remainingMessages,
  usage,
  strings,
  isOpenMobile,
  isCollapsedDesktop,
  onCloseMobile,
  onToggleCollapseDesktop,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onTogglePinSession,
  onDeleteSession,
  onChangeLanguage,
  onOpenSettings,
  onOpenUpgradeCheckout,
  onOpenAdminDashboard,
  onSignOut,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const groupedSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = query
      ? sessions.filter(
          (s) =>
            s.title.toLowerCase().includes(query) ||
            s.messages.some((m) => m.content.toLowerCase().includes(query))
        )
      : sessions;

    const sorted = [...filtered].sort((a, b) => b.updatedAt - a.updatedAt);

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86400000;
    const startOf7Days = startOfToday - 7 * 86400000;

    const groups: Array<{ label: string; items: ChatSession[] }> = [
      { label: strings.pinned, items: [] },
      { label: strings.today, items: [] },
      { label: strings.yesterday, items: [] },
      { label: strings.previous7Days, items: [] },
      { label: strings.older, items: [] },
    ];

    for (const s of sorted) {
      if (s.pinned) groups[0].items.push(s);
      else if (s.updatedAt >= startOfToday) groups[1].items.push(s);
      else if (s.updatedAt >= startOfYesterday) groups[2].items.push(s);
      else if (s.updatedAt >= startOf7Days) groups[3].items.push(s);
      else groups[4].items.push(s);
    }

    return groups.filter((g) => g.items.length > 0);
  }, [sessions, searchQuery, strings]);

  const startEditing = (session: ChatSession) => {
    setEditingId(session.id);
    setEditingTitle(session.title);
  };

  const commitEditing = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameSession(id, trimmed);
    }
    setEditingId(null);
  };

  const dailyLimit =
    dailyMessageLimit !== undefined
      ? dailyMessageLimit
      : TIER_LIMITS[tier].dailyMessages;
  const usagePct = dailyLimit ? Math.min(100, Math.round((usage.messages / dailyLimit) * 100)) : 100;

  const sidebarContent = (
    <div className="flex h-full w-[284px] max-w-[85vw] flex-col bg-[#08090F] border-r border-white/[0.08] text-slate-200 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      {/* Brand header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-white/[0.06]">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
        >
          <SynexLogo customLogoUrl={customLogoUrl} size={32} />
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            SYNEX AI
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapseDesktop}
            aria-label="Collapse sidebar"
            className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.07] hover:text-white transition-colors"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close sidebar"
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.07] hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* New Chat + Search */}
      <div className="p-3 space-y-2.5">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:from-blue-500 hover:to-purple-500 active:scale-[0.99] transition-all whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Plus className="h-4 w-4 shrink-0" />
          <span>{strings.newChat}</span>
        </button>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={strings.searchChats}
            className="w-full rounded-xl border border-white/[0.08] bg-[#0D101B] py-2 pl-9 pr-8 text-xs text-slate-200 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none focus:ring-1 focus:ring-blue-500/40 transition-colors min-h-[38px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Chat History List */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-4">
        {sessions.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-slate-500 leading-relaxed">
            {strings.noChatsYet}
          </div>
        ) : groupedSessions.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-slate-500 leading-relaxed">
            {strings.noMatchingChats}
          </div>
        ) : (
          groupedSessions.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-medium text-slate-500">
                {group.label}
              </div>
              {group.items.map((session) => {
                const isActive = session.id === activeSessionId;
                const isEditing = editingId === session.id;

                return (
                  <div
                    key={session.id}
                    className={`group relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-gradient-to-r from-blue-600/15 to-purple-600/15 text-white border border-blue-500/25"
                        : "text-slate-300 hover:bg-white/[0.05] hover:text-white border border-transparent"
                    }`}
                  >
                    <MessageSquare
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? "text-blue-400" : "text-slate-500 group-hover:text-slate-400"
                      }`}
                    />

                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1 min-w-0">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") commitEditing(session.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          autoFocus
                          className="w-full rounded-md border border-blue-500/50 bg-[#050508] px-2 py-1 text-xs text-white focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitEditing(session.id)}
                          aria-label={strings.save}
                          className="rounded p-1 text-blue-400 hover:bg-white/10"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectSession(session.id);
                            onCloseMobile();
                          }}
                          className="flex-1 truncate text-left text-[13px] font-medium py-0.5"
                        >
                          {session.title}
                        </button>

                        <div
                          className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                            isActive
                              ? "opacity-100"
                              : "opacity-80 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onTogglePinSession(session.id);
                            }}
                            title={session.pinned ? strings.unpin : strings.pin}
                            aria-label={session.pinned ? strings.unpin : strings.pin}
                            className={`rounded-md p-1.5 transition-colors ${
                              session.pinned
                                ? "text-purple-400 hover:bg-white/10"
                                : "text-slate-400 hover:bg-white/10 hover:text-white"
                            }`}
                          >
                            {session.pinned ? (
                              <PinOff className="h-3.5 w-3.5" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startEditing(session);
                            }}
                            title={strings.rename}
                            aria-label={strings.rename}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSession(session.id);
                            }}
                            title={strings.delete}
                            aria-label={strings.delete}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Bottom Controls: Plan Meter, Owner Admin Link, Language, User Profile & Sign Out */}
      <div className="border-t border-white/[0.06] p-3 space-y-2.5">
        {isOwner && onOpenAdminDashboard && (
          <button
            type="button"
            onClick={() => {
              onOpenAdminDashboard();
              onCloseMobile();
            }}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-blue-500/35 bg-gradient-to-r from-blue-600/20 to-purple-600/20 px-3 py-2.5 text-xs font-semibold text-white hover:from-blue-600/30 hover:to-purple-600/30 transition-all"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-400 shrink-0" />
              <span>{strings.adminDashboard}</span>
            </span>
            <span className="text-[10px] font-mono uppercase text-blue-300">Owner</span>
          </button>
        )}

        {/* Account Tier & Daily Meter */}
        <button
          type="button"
          onClick={() => {
            if (tier === "free" && onOpenUpgradeCheckout) {
              onOpenUpgradeCheckout();
            } else {
              onOpenSettings("plan");
            }
            onCloseMobile();
          }}
          className="w-full rounded-xl border border-white/[0.07] bg-[#0C0F1A] p-3 text-left hover:border-purple-500/35 transition-colors space-y-2"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Crown
                className={`h-3.5 w-3.5 ${
                  tier === "pro" ? "text-purple-400" : "text-blue-400"
                }`}
              />
              <span>{tier === "pro" ? strings.proPlan : strings.freePlan}</span>
            </span>
            <span className="font-mono tabular-nums text-[11px] text-slate-300">
              {dailyLimit !== null && remainingMessages !== null && remainingMessages !== undefined
                ? `${remainingMessages} ${strings.remainingToday}`
                : dailyLimit
                  ? `${Math.max(0, dailyLimit - usage.messages)} ${strings.remainingToday}`
                  : strings.unlimited}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full rounded-full transition-all ${
                tier === "pro"
                  ? "bg-gradient-to-r from-blue-500 to-purple-500"
                  : usagePct >= 90
                  ? "bg-amber-500"
                  : "bg-blue-500"
              }`}
              style={{ width: `${usagePct}%` }}
            />
          </div>
          {dailyLimit !== null && (
            <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
              <span>{strings.dailyUsageLabel}</span>
              <span>
                {usage.messages} / {dailyLimit}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2 text-[11px]">
            {tier === "free" ? (
              <>
                <span className="font-semibold text-purple-300">
                  {strings.upgradeProCta}
                </span>
                <span className="font-mono tabular-nums font-semibold text-white">
                  {formatSidebarPrice(pricing?.proMonthly ?? 5, pricing?.currency ?? "USD")} /{" "}
                  {pricing?.proDurationDays ?? 30} {strings.daysUnit}
                </span>
              </>
            ) : (
              <>
                <span className="text-purple-300 font-medium">
                  {pricing?.proDurationDays ?? 30} {strings.daysUnit} ·{" "}
                  {formatSidebarPrice(pricing?.proMonthly ?? 5, pricing?.currency ?? "USD")}
                </span>
                {subscriptionExpiresAt && !isOwner && (
                  <span className="font-mono tabular-nums text-[10px] text-slate-400">
                    {new Date(subscriptionExpiresAt).toLocaleDateString()}
                  </span>
                )}
              </>
            )}
          </div>
        </button>

        {/* Language Quick Selector */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0D101B] px-3 py-2">
          <div className="flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap shrink-0">
            <Globe className="h-3.5 w-3.5 text-blue-400" />
            <span>{strings.languageLabel}</span>
          </div>
          <select
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as LanguageCode)}
            aria-label={strings.languageLabel}
            className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer text-right"
          >
            {LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code} className="bg-[#0D101B] text-slate-100">
                {opt.nativeName}
              </option>
            ))}
          </select>
        </div>

        {/* PWA Install Prompt (hidden automatically once running standalone) */}
        <PWAInstallButton variant="full" />

        {/* Profile & Settings Trigger + Clear Sign Out */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => {
              onOpenSettings("profile");
              onCloseMobile();
            }}
            className="flex w-full min-w-0 items-center justify-between gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-left hover:bg-white/[0.07] transition-colors min-h-[44px]"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 font-display text-xs font-bold text-white">
                {profile.name.trim().slice(0, 2).toUpperCase() || "SX"}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {profile.name || "SYNEX User"}
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  {profile.email || strings.profileSettings}
                </div>
              </div>
            </div>
            <Settings className="h-4 w-4 shrink-0 text-slate-400" />
          </button>

          {onSignOut && (
            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onSignOut();
              }}
              aria-label={strings.signOut}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/20 transition-colors min-h-[38px]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span>{strings.signOut}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent collapsible sidebar */}
      <aside
        className={`hidden md:block shrink-0 transition-all duration-200 overflow-hidden ${
          isCollapsedDesktop ? "w-0" : "w-[284px]"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {isOpenMobile && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
