import React from 'react';

export const OWNER_LINKEDIN_URL = 'https://www.linkedin.com/in/bikash-ahammed-b351b7443';

export function BrandIcon({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="waBrandBg" x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0C1329" />
          <stop offset="100%" stopColor="#070A16" />
        </linearGradient>
        <linearGradient id="waBrandCyan" x1="20" y1="20" x2="108" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient id="waBrandViolet" x1="20" y1="64" x2="108" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="28" fill="url(#waBrandBg)" />
      <rect x="2" y="2" width="124" height="124" rx="26" stroke="#334155" strokeWidth="2.5" strokeOpacity="0.65" />
      <path d="M 27 60 A 37 37 0 0 1 101 60" stroke="url(#waBrandCyan)" strokeWidth="11" fill="none" />
      <path d="M 101 68 A 37 37 0 0 1 27 68" stroke="url(#waBrandViolet)" strokeWidth="11" fill="none" />
      <rect x="44" y="69" width="11" height="22" rx="2" fill="#22D3EE" />
      <rect x="59" y="57" width="11" height="34" rx="2" fill="#8B5CF6" />
      <rect x="74" y="45" width="11" height="46" rx="2" fill="#22D3EE" />
      <path d="M 41 64 A 24 24 0 0 1 70 39" stroke="#22D3EE" strokeWidth="4" strokeLinecap="round" fill="none" />
      <circle cx="71" cy="39" r="5" fill="#22D3EE" />
    </svg>
  );
}

export function StatusLabel({ status }: { status: 'pass' | 'warning' | 'fail' | 'unavailable' }) {
  const styles: Record<string, string> = {
    pass: 'text-emerald-400',
    warning: 'text-amber-400',
    fail: 'text-rose-400',
    unavailable: 'text-slate-400',
  };
  const labels: Record<string, string> = {
    pass: 'Pass',
    warning: 'Warning',
    fail: 'Fail',
    unavailable: 'Unavailable',
  };
  return (
    <span className={`font-medium text-xs whitespace-nowrap ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

export function CopyButton({ text, label = 'Copy', className = '' }: { text: string; label?: string; className?: string }) {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`px-2.5 py-1 text-xs font-medium rounded-md border border-slate-700/80 bg-slate-800/70 text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {copied ? 'Copied' : label}
    </button>
  );
}

export function safeHref(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
