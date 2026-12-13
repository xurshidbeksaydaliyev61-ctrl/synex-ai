import React, { useState } from "react";
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  variant?: "compact" | "full";
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = "compact",
  className = "",
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-blue-500/35 bg-gradient-to-r from-blue-600/20 to-purple-600/25 px-3 py-2 text-xs font-semibold text-white hover:from-blue-600/35 hover:to-purple-600/40 transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          variant === "full" ? "w-full" : ""
        } ${className}`}
      >
        <Download className="h-3.5 w-3.5 text-blue-300 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0C0F1A] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-blue-500/40 hover:text-white transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
            variant === "full" ? "w-full" : ""
          } ${className}`}
        >
          <Smartphone className="h-3.5 w-3.5 text-blue-400 shrink-0" />
          <span>Install on iOS</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-install-title"
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          >
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#0A0D16] p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h3
                    id="ios-pwa-install-title"
                    className="font-display text-base font-bold text-white"
                  >
                    Install SYNEX AI on iPhone / iPad
                  </h3>
                  <p className="text-xs text-slate-400">
                    Add SYNEX AI to your Home Screen for full-screen app access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close guide"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <ol className="space-y-3 text-xs text-slate-200">
                <li className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0D101B] p-3">
                  <Share className="h-4 w-4 shrink-0 text-blue-400" />
                  <span>
                    1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#0D101B] p-3">
                  <PlusSquare className="h-4 w-4 shrink-0 text-purple-400" />
                  <span>
                    2. Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 min-h-[44px]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/90 px-3.5 py-2 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-md"
    >
      <WifiOff className="h-3.5 w-3.5 text-amber-300 shrink-0" />
      <span>Offline mode — cached chat history stays available</span>
    </div>
  );
};
