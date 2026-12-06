import { AGENT } from "@elder-wand/prover";
import { runePath } from "@/components/magic/runes";
import styles from "./arcane-circle.module.css";

const C = 500;

/** A point at `r` from the centre, `turn` of the way round from the top. */
const at = (r: number, turn: number) => {
  const a = turn * Math.PI * 2 - Math.PI / 2;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a) };
};

/** Two overlapping squares, rotated against each other: an eight-pointed star. */
const STAR = [0, 1].map((k) =>
  Array.from({ length: 4 }, (_, i) => at(330, i / 4 + k / 8))
    .map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join("")
    .concat("Z"),
);

/** The registry's address, in runes, around the middle ring. */
const RUNES = AGENT.registry.slice(2).toLowerCase();

const TICKS = Array.from({ length: 96 }, (_, i) => {
  const long = i % 8 === 0;
  const a = at(470, i / 96);
  const b = at(long ? 440 : 456, i / 96);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)}L${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}).join("");

/**
 * The great circle around the name: rings of ticks, the name registry's address written in runes,
 * and an eight-pointed star, each turning at its own pace. It fills the box it is placed in.
 * Decorative, and still under reduced motion.
 */
export function ArcaneCircle() {
  return (
    <svg aria-hidden viewBox="0 0 1000 1000" className={styles.circle}>
      <g className={styles.turn} stroke="var(--color-gold)" fill="none">
        <circle cx={C} cy={C} r="478" strokeOpacity="0.5" />
        <circle cx={C} cy={C} r="432" strokeOpacity="0.25" />
        <path d={TICKS} strokeOpacity="0.55" />
      </g>
      <g className={styles.counter} stroke="var(--color-gold-bright)" fill="none">
        {Array.from(RUNES, (digit, i) => {
          const turn = i / RUNES.length;
          const p = at(395, turn);
          return (
            <path
              // biome-ignore lint/suspicious/noArrayIndexKey: each rune's place on the ring is fixed.
              key={i}
              d={runePath(Number.parseInt(digit, 16))}
              transform={`translate(${(p.x - 6).toFixed(2)} ${(p.y - 10).toFixed(2)}) rotate(${(turn * 360).toFixed(2)} 6 10)`}
              strokeWidth="1.4"
              strokeOpacity="0.8"
              strokeLinecap="round"
            />
          );
        })}
        <circle cx={C} cy={C} r="364" strokeOpacity="0.3" strokeDasharray="1 7" />
      </g>
      <g className={styles.slow} stroke="var(--color-moon)" fill="none" strokeOpacity="0.35">
        {STAR.map((d) => (
          <path key={d} d={d} />
        ))}
        <circle cx={C} cy={C} r="234" />
      </g>
      <circle cx={C} cy={C} r="160" className={styles.pulse} fill="url(#arcane-core)" />
      <defs>
        <radialGradient id="arcane-core">
          <stop offset="0" stopColor="#ffe6a8" stopOpacity="0.35" />
          <stop offset="1" stopColor="#ffe6a8" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}
