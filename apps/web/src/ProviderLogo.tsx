import React from "react";

interface Props {
  icon: string;
  name: string;
  size?: number;
}

export const ProviderLogo: React.FC<Props> = ({ icon, name, size = 28 }) => {
  const id = icon.toLowerCase();

  if (id.includes("claude") || id.includes("anthropic")) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
        <rect width="32" height="32" rx="8" fill="#D97757" fillOpacity="0.16" />
        <path
          d="M19.9 8.5h-2.7l-5.6 15h2.7l1.2-3.3h5.6l1.2 3.3h2.7l-5.1-15zm-3.5 9.2 2-5.6 2 5.6h-4z"
          fill="#D97757"
        />
      </svg>
    );
  }

  if (id.includes("antigravity") || id.includes("agy")) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
        <rect width="32" height="32" rx="8" fill="#6366F1" fillOpacity="0.16" />
        <path
          d="M16 7 24.5 24h-3.1l-1.9-4h-7l-1.9 4H7.5L16 7zm0 6.1-2.3 4.6h4.6L16 13.1z"
          fill="#6366F1"
        />
      </svg>
    );
  }

  if (id.includes("gemini")) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
        <rect width="32" height="32" rx="8" fill="#3B82F6" fillOpacity="0.16" />
        <path
          d="M16 6c1.1 5.1 4.9 8.9 10 10-5.1 1.1-8.9 4.9-10 10-1.1-5.1-4.9-8.9-10-10 5.1-1.1 8.9-4.9 10-10z"
          fill="#3B82F6"
        />
      </svg>
    );
  }

  if (id.includes("cursor")) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
        <rect width="32" height="32" rx="8" fill="#10B981" fillOpacity="0.16" />
        <path
          d="M16 6.5 24.5 11.4v9.2L16 25.5l-8.5-4.9v-9.2L16 6.5zm0 2.6-6.2 3.6v6.6l6.2 3.6 6.2-3.6v-6.6L16 9.1z"
          fill="#10B981"
        />
        <path d="M16 12.2 20.2 16 16 19.8 11.8 16 16 12.2z" fill="#10B981" />
      </svg>
    );
  }

  if (id.includes("grok") || id.includes("xai")) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
        <rect width="32" height="32" rx="8" fill="#94A3B8" fillOpacity="0.2" />
        <path
          d="M9.5 9.5 22.5 22.5M22.5 9.5 9.5 22.5"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (id.includes("magic")) {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
        <rect width="32" height="32" rx="8" fill="#8B5CF6" fillOpacity="0.18" />
        <path
          d="M9 22V10l7 7 7-7v12h-2.5v-6.3L16 20.2l-4.5-4.5V22H9z"
          fill="#8B5CF6"
        />
      </svg>
    );
  }

  const letter = (name || icon || "?").slice(0, 2).toUpperCase();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-label={name}>
      <rect width="32" height="32" rx="8" fill="#64748B" fillOpacity="0.2" />
      <text
        x="16"
        y="20.5"
        textAnchor="middle"
        fontSize="12"
        fontWeight="700"
        fill="currentColor"
        fontFamily="system-ui, sans-serif"
      >
        {letter}
      </text>
    </svg>
  );
};
