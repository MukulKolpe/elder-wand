import type { CSSProperties } from "react";
import type { Thread as ThreadState } from "@/lib/wand/state";
import styles from "./thread.module.css";

export type Point = { x: number; y: number };

/** Where a thread starts and ends, and whether it runs across or down. */
export type Anchor = { id: number; from: Point; to: Point; across: boolean; state: ThreadState };

/** Five embers, each falling on its own beat and drifting its own way. */
const EMBERS = [
  { delay: 0, drift: -9 },
  { delay: 0.5, drift: 6 },
  { delay: 1.1, drift: -3 },
  { delay: 1.6, drift: 11 },
  { delay: 2.1, drift: -12 },
];

/** A curve that leaves the name and meets the wallet square on. */
export function threadPath(from: Point, to: Point, across: boolean) {
  const c1 = across ? { x: (from.x + to.x) / 2, y: from.y } : { x: from.x, y: (from.y + to.y) / 2 };
  const c2 = across ? { x: (from.x + to.x) / 2, y: to.y } : { x: to.x, y: (from.y + to.y) / 2 };
  // The point halfway along the curve, where a severed thread is cut.
  const middle = {
    x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8,
    y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8,
  };
  const d = `M${from.x},${from.y} C${c1.x},${c1.y} ${c2.x},${c2.y} ${to.x},${to.y}`;
  return { d, middle };
}

/** One thread of the name's hold over a wallet, drawn in the state the chains report. */
export function Thread(anchor: Anchor) {
  const { d, middle } = threadPath(anchor.from, anchor.to, anchor.across);
  return (
    <g className={`${styles.thread} ${styles[anchor.state]}`}>
      <path d={d} className={styles.glow} />
      <path d={d} className={styles.core} pathLength={100} />
      <path d={d} className={styles.flow} pathLength={100} />
      {anchor.state === "severed" &&
        EMBERS.map(({ delay, drift }) => (
          <circle
            key={delay}
            cx={middle.x}
            cy={middle.y}
            r="1.6"
            className={styles.ember}
            style={{ animationDelay: `${delay}s`, "--drift": `${drift}px` } as CSSProperties}
          />
        ))}
    </g>
  );
}
