import React, { useRef, useState } from "react";
import { RotateCcw, Upload, X } from "lucide-react";
import type { UIStrings } from "../i18n/translations";
import { SynexLogo } from "./SynexLogo";

interface LogoModalProps {
  isOpen: boolean;
  customLogoUrl: string | null;
  strings: UIStrings;
  onClose: () => void;
  onSaveLogo: (dataUrl: string | null) => void;
}

export const LogoModal: React.FC<LogoModalProps> = ({
  isOpen,
  customLogoUrl,
  strings,
  onClose,
  onSaveLogo,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const handleFile = (file: File) => {
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, SVG, or WebP).");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Image exceeds 2 MB limit. Please choose a smaller logo file.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onSaveLogo(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0B0D15] p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-semibold text-white">
              {strings.logoModal.title}
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              {strings.logoModal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live preview */}
        <div className="flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#06070C] p-4">
          <SynexLogo customLogoUrl={customLogoUrl} size={48} />
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-white">SYNEX AI</div>
            <div className="text-xs text-slate-400">
              {customLogoUrl ? "Custom uploaded logo" : "Temporary emblem active"}
            </div>
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-6 text-center transition-colors ${
            isDragging
              ? "border-blue-500 bg-blue-500/10"
              : "border-white/15 bg-white/[0.02] hover:border-purple-500/50"
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600/20 to-purple-600/20 border border-blue-500/25 text-blue-300">
            <Upload className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-200">{strings.logoModal.dropzone}</p>
            <p className="text-xs text-slate-500">{strings.logoModal.fileLimit}</p>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-xl border border-white/10 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
          >
            {strings.logoModal.browse}
          </button>
        </div>

        {error && (
          <p className="text-xs text-red-400">{error}</p>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          {customLogoUrl ? (
            <button
              type="button"
              onClick={() => onSaveLogo(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{strings.logoModal.resetDefault}</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2 text-xs font-semibold text-white hover:from-blue-500 hover:to-purple-500 transition-all whitespace-nowrap shrink-0"
          >
            {strings.logoModal.done}
          </button>
        </div>
      </div>
    </div>
  );
};
