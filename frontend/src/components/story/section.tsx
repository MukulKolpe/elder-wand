import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

/** A flourish under a section's title: two lines that meet at a star. */
export function Flourish({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="0 0 240 24" className={cn("mx-auto h-6 w-60", className)}>
      <defs>
        <linearGradient id={`${id}l`} x1="0" x2="1">
          <stop offset="0" stopColor="#f2c46d" stopOpacity="0" />
          <stop offset="1" stopColor="#f2c46d" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="1" x2="0">
          <stop offset="0" stopColor="#f2c46d" stopOpacity="0" />
          <stop offset="1" stopColor="#f2c46d" />
        </linearGradient>
      </defs>
      <path d="M4 12 C60 12 80 4 104 12" stroke={`url(#${id}l)`} fill="none" strokeWidth="1.2" />
      <path
        d="M236 12 C180 12 160 20 136 12"
        stroke={`url(#${id}r)`}
        fill="none"
        strokeWidth="1.2"
      />
      <path
        d="M120 2 L122.6 9.4 L130 12 L122.6 14.6 L120 22 L117.4 14.6 L110 12 L117.4 9.4 Z"
        fill="#ffe6a8"
      />
    </svg>
  );
}

type Props = {
  id: string;
  /** A short word above the title, such as "Why". */
  kicker: string;
  title: string;
  lead: ReactNode;
  children: ReactNode;
  className?: string;
};

/** One chapter of the story: a kicker, a gilded title, a flourish, a lead, then its content. */
export function Section({ id, kicker, title, lead, children, className }: Props) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={cn("mx-auto max-w-7xl px-6 py-28", className)}
    >
      <div className="reveal text-center">
        <p className="label-caps text-parchment-faint">{kicker}</p>
        <h2 id={`${id}-title`} className="text-gilded mt-3 text-4xl sm:text-5xl">
          {title}
        </h2>
        <Flourish className="mt-5" />
        <div className="mx-auto mt-6 max-w-3xl text-xl text-parchment-dim">{lead}</div>
      </div>
      <div className="mt-16">{children}</div>
    </section>
  );
}
