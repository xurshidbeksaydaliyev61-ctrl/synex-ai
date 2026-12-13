import React from "react";
import { X } from "lucide-react";

interface ImageLightboxProps {
  src: string | null;
  alt?: string;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({ src, alt, onClose }) => {
  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-4"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close image preview"
        className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/60 text-white hover:bg-white/15 transition-colors"
      >
        <X className="h-5 w-5" />
      </button>

      <img
        src={src}
        alt={alt || "Uploaded image"}
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[88dvh] max-w-[94vw] rounded-2xl border border-white/10 object-contain shadow-2xl"
      />
    </div>
  );
};
