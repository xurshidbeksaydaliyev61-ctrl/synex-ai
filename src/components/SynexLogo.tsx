import React from "react";

interface SynexLogoProps {
  customLogoUrl?: string | null;
  size?: number;
  className?: string;
}

export const SynexLogo: React.FC<SynexLogoProps> = ({
  customLogoUrl,
  size = 32,
  className = "",
}) => {
  if (customLogoUrl) {
    return (
      <img
        src={customLogoUrl}
        alt="SYNEX AI"
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className={`rounded-lg object-cover shrink-0 border border-white/10 bg-[#0A0C14] ${className}`}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="SYNEX AI temporary logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="synexGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="52%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#9333EA" />
        </linearGradient>
        <linearGradient id="synexCore" x1="12" y1="10" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="10"
        fill="#0A0C14"
        stroke="url(#synexGrad)"
        strokeWidth="1.5"
      />
      <path
        d="M12.5 15.2C12.5 12.6 15.2 11 18.8 11H26.2L23.7 15.2H18.4C17.4 15.2 16.9 15.7 16.9 16.4C16.9 17.2 17.5 17.6 19.2 18.1L22.3 19C26.1 20.1 27.8 21.8 27.8 24.8C27.8 27.8 25.1 29.5 21.1 29.5H13.2L15.7 25.2H21.3C22.5 25.2 23.1 24.7 23.1 23.9C23.1 23.1 22.4 22.6 20.7 22.1L17.6 21.2C14.1 20.1 12.5 18.3 12.5 15.2Z"
        fill="url(#synexCore)"
      />
    </svg>
  );
};
