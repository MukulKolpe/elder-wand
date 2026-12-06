import { cn } from "@/lib/utils";

/** The four-pointed star with a wand across it, as in the tab icon. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className={cn("size-8", className)}>
      <defs>
        <radialGradient id="logo-glow" cx="50%" cy="46%" r="55%">
          <stop offset="0" stopColor="#ffe6a8" stopOpacity="0.6" />
          <stop offset="1" stopColor="#05060c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="logo-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffe6a8" />
          <stop offset="1" stopColor="#c48c36" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="29" r="26" fill="url(#logo-glow)" />
      <path
        d="M32 10 L35.6 25.4 L51 29 L35.6 32.6 L32 48 L28.4 32.6 L13 29 L28.4 25.4 Z"
        fill="url(#logo-gold)"
      />
      <path d="M35 40 L49 56" stroke="#c48c36" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
