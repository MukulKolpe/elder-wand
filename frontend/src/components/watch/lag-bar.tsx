import { cn } from "@/lib/utils";
import { span } from "@/lib/wand/state";

/** The bar spans an hour and a quarter of the past, so the one-hour limit sits inside it. */
const SPAN = 4500;
const TICKS = [0, 60, 300, 900, 1800, 3600];

/** Left is the past, right is now. A square root scale gives the first minutes room. */
const at = (age: number) => 100 * (1 - Math.sqrt(Math.min(Math.max(age, 0), SPAN) / SPAN));

type Props = {
  /** How far behind Ethereum's head the L2's view is, in seconds. */
  view?: number;
  /** How old the newest checkpoint is, in seconds. */
  checkpoint?: number;
  /** The wallet's `maxAge`: evidence older than this is refused. */
  maxAge: number;
  className?: string;
};

function Mark({
  x,
  above,
  tone,
  label,
  age,
}: {
  x: number;
  above: boolean;
  tone: string;
  label: string;
  age: number;
}) {
  return (
    <div
      className="absolute top-1/2 -translate-x-1/2 transition-[left] duration-1000 ease-out"
      style={{ left: `${x}%` }}
    >
      <span className={cn("block size-3.5 -translate-y-1/2 rotate-45 border-2 bg-ink-950", tone)} />
      <span
        className={cn(
          "absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-sm",
          above ? "bottom-5" : "top-7",
        )}
      >
        <span className="text-parchment">{label}</span>{" "}
        <span className="font-mono text-parchment-faint">{span(age)}</span>
      </span>
    </div>
  );
}

/**
 * How far back each part of the picture is: Ethereum's head at the right edge, what the L2 sees
 * of it, and the newest checkpoint wallets can pay against, with the wallet's age limit in ember.
 */
export function LagBar({ view, checkpoint, maxAge, className }: Props) {
  return (
    <div className={cn("pt-8 pb-16", className)}>
      <div className="relative h-2 rounded-full bg-gradient-to-r from-ink-600/40 via-moon/25 to-gold/60">
        <div
          className="absolute inset-y-0 left-0 rounded-l-full bg-[repeating-linear-gradient(135deg,var(--color-ember-deep)_0_4px,transparent_4px_8px)] opacity-80"
          style={{ width: `${at(maxAge)}%` }}
          title={`Older than ${span(maxAge)}: refused`}
        />
        {TICKS.map((tick) => (
          <span
            key={tick}
            className="absolute top-full mt-1 -translate-x-1/2 font-mono text-xs text-parchment-faint"
            style={{ left: `${at(tick)}%` }}
          >
            {tick === 0 ? "now" : span(tick).replace(" 00s", "").replace(" 00m", "")}
          </span>
        ))}
        <span
          className="absolute top-1/2 right-0 size-3 translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-bright shadow-[0_0_12px_var(--color-gold)]"
          title="Ethereum's head"
        />
        {view !== undefined && (
          <Mark x={at(view)} above tone="border-moon" label="L2 sees" age={view} />
        )}
        {checkpoint !== undefined && (
          <Mark
            x={at(checkpoint)}
            above={false}
            tone={checkpoint > maxAge ? "border-ember" : "border-gold"}
            label="Checkpoint"
            age={checkpoint}
          />
        )}
      </div>
    </div>
  );
}
