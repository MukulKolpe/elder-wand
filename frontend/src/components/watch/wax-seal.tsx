import { cn } from "@/lib/utils";
import styles from "./wax-seal.module.css";

const SIZE = 64;
const CENTRE = SIZE / 2;

/** The seal's rim: a circle pushed in and out the way wax spreads under a stamp. */
const RIM = (() => {
  const points: string[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const r = 28.5 + 1.6 * Math.sin(a * 11) + 0.9 * Math.sin(a * 5 + 1.3);
    points.push(
      `${(CENTRE + r * Math.cos(a)).toFixed(2)},${(CENTRE + r * Math.sin(a)).toFixed(2)}`,
    );
  }
  return `M${points.join("L")}Z`;
})();

/** A four-pointed star over a short wand, pressed into the wax. */
const EMBLEM =
  "M32 19 L34.2 27.8 L43 30 L34.2 32.2 L32 41 L29.8 32.2 L21 30 L29.8 27.8 Z M33.4 36.6 L41 45.5";

type Props = {
  /** What the seal stands for, for screen readers. */
  label: string;
  /** Plays the stamp when true, as when a checkpoint has just landed. */
  stamped?: boolean;
  className?: string;
};

/**
 * A wax seal for a checkpoint: Ethereum's word, written down on the L2. Give it a new `key` and
 * `stamped` to press a fresh one.
 */
export function WaxSeal({ label, stamped = false, className }: Props) {
  return (
    <span
      className={cn(styles.seal, stamped && styles.stamped, className)}
      role="img"
      aria-label={label}
    >
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
        <defs>
          <radialGradient id="wax" cx="38%" cy="32%" r="75%">
            <stop offset="0" stopColor="#e3593a" />
            <stop offset="0.45" stopColor="#a92e1a" />
            <stop offset="1" stopColor="#5a130a" />
          </radialGradient>
        </defs>
        <path d={RIM} fill="url(#wax)" />
        <circle
          cx={CENTRE}
          cy={CENTRE}
          r="20.5"
          fill="none"
          stroke="#3d0b05"
          strokeOpacity="0.55"
        />
        <circle
          cx={CENTRE}
          cy={CENTRE + 0.8}
          r="20.5"
          fill="none"
          stroke="#ffb59a"
          strokeOpacity="0.28"
        />
        {/* Embossed: a dark line pressed in, with light catching its lower edge. */}
        <path
          d={EMBLEM}
          fill="none"
          stroke="#ffcfb8"
          strokeOpacity="0.35"
          strokeWidth="1.6"
          transform="translate(0 0.9)"
        />
        <path
          d={EMBLEM}
          fill="#7a1a0c"
          stroke="#3d0b05"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
