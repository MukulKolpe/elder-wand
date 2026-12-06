import { cn } from "@/lib/utils";

/**
 * Hashes are written in runes: one rune per hex digit. Every rune is a stave, and each set bit of
 * the digit adds a branch: 8 the upper left, 4 the upper right, 2 the lower left, 1 the lower
 * right. So `0` is a bare stave and `f` has all four branches.
 */
const STAVE = "M6 1V19";
const BRANCHES: [bit: number, path: string][] = [
  [8, "M6 7L1.5 2.5"],
  [4, "M6 7L10.5 2.5"],
  [2, "M6 13L1.5 17.5"],
  [1, "M6 13L10.5 17.5"],
];

/** The strokes of one hex digit's rune, in a 12 by 20 box. */
export function runePath(digit: number): string {
  return [STAVE, ...BRANCHES.filter(([bit]) => digit & bit).map(([, path]) => path)].join("");
}

const WIDTH = 12;
const GAP = 4;

type Props = {
  /** A hex string, with or without `0x`. */
  hex: string;
  /** How many digits to write, from the start. */
  count?: number;
  className?: string;
};

/** The first `count` digits of a hash, as runes. Screen readers hear the hex. */
export function RuneWord({ hex, count = 8, className }: Props) {
  const digits = hex.replace(/^0x/, "").slice(0, count);
  const width = digits.length * (WIDTH + GAP) - GAP;
  return (
    <svg
      role="img"
      aria-label={`0x${digits}`}
      viewBox={`-1 -1 ${width + 2} 22`}
      className={cn("h-5 w-auto overflow-visible", className)}
    >
      <title>{`0x${digits}…`}</title>
      {Array.from(digits, (digit, at) => (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: a digit's place is what identifies it.
          key={at}
          d={runePath(Number.parseInt(digit, 16))}
          transform={`translate(${at * (WIDTH + GAP)} 0)`}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      ))}
    </svg>
  );
}

/** All sixteen runes with their digits, so a reader can decode any hash on the page. */
export function RuneKey({ className }: { className?: string }) {
  return (
    <ul className={cn("grid grid-cols-8 gap-x-3 gap-y-4 sm:grid-cols-16", className)}>
      {Array.from("0123456789abcdef", (digit) => (
        <li key={digit} className="flex flex-col items-center gap-1.5">
          <RuneWord hex={digit} count={1} className="h-6 text-gold" />
          <span className="font-mono text-sm text-parchment-dim">{digit}</span>
        </li>
      ))}
    </ul>
  );
}
