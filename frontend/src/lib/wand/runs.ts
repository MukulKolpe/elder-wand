import type { Thread } from "./state";

/**
 * The live runs of 2026-12-06 on Sepolia, Base Sepolia and OP Sepolia, as timelines. Times are
 * seconds from the moment that matters: the grant or revocation landing on Ethereum, or the term
 * ending. Taken from the showcase's measured output, not modelled.
 */

export type Mark = { at: number; label: string };
export type Lane = { chain: string; states: { from: number; thread: Thread }[]; marks: Mark[] };
export type Run = {
  id: "grant" | "revoke" | "expire";
  tab: string;
  title: string;
  start: number;
  end: number;
  /** What happened at zero. */
  zero: string;
  lanes: Lane[];
  /** Whether wallets were paying x402 requests through the run. */
  paying: boolean;
};

export const RUNS: Run[] = [
  {
    id: "grant",
    tab: "Grant",
    title: "A fresh key is given the wand on apprentice.elderwand.eth",
    start: -30,
    end: 400,
    zero: "Granted on Ethereum",
    paying: false,
    lanes: [
      {
        chain: "OP Sepolia",
        states: [
          { from: -Infinity, thread: "severed" },
          { from: 0, thread: "binding" },
          { from: 119, thread: "bound" },
        ],
        marks: [{ at: 119, label: "accepts" }],
      },
      {
        chain: "Base Sepolia",
        states: [
          { from: -Infinity, thread: "severed" },
          { from: 0, thread: "binding" },
          { from: 320, thread: "bound" },
        ],
        marks: [{ at: 320, label: "accepts" }],
      },
    ],
  },
  {
    id: "revoke",
    tab: "Revoke",
    title: "The agent's master loses the wand while it is paying",
    start: -30,
    end: 560,
    zero: "Revoked on Ethereum",
    paying: true,
    lanes: [
      {
        chain: "OP Sepolia",
        states: [
          { from: -Infinity, thread: "bound" },
          { from: 0, thread: "unravelling" },
          { from: 186, thread: "severed" },
        ],
        marks: [
          { at: 90, label: "sees it" },
          { at: 142, label: "last payment" },
          { at: 186, label: "refuses" },
        ],
      },
      {
        chain: "Base Sepolia",
        states: [
          { from: -Infinity, thread: "bound" },
          { from: 0, thread: "unravelling" },
          { from: 509, thread: "severed" },
        ],
        marks: [
          { at: 369, label: "sees it" },
          { at: 464, label: "last payment" },
          { at: 509, label: "refuses" },
        ],
      },
    ],
  },
  {
    id: "expire",
    tab: "Expire",
    title: "The apprentice's fifteen-minute term runs out",
    start: -90,
    end: 90,
    zero: "Term ends, 10:29:12 UTC",
    paying: false,
    lanes: ["OP Sepolia", "Base Sepolia"].map((chain) => ({
      chain,
      states: [
        { from: -Infinity, thread: "bound" as const },
        { from: 0, thread: "severed" as const },
      ],
      marks: [{ at: 0, label: "refuses" }],
    })),
  },
];

/** A lane's thread at time `t`. */
export function threadAt(lane: Lane, t: number): Thread {
  let thread: Thread = "faint";
  for (const state of lane.states) if (state.from <= t) thread = state.thread;
  return thread;
}

/** `+2m 22s`, `−1m 30s`, `0s`. */
export function clockOf(t: number): string {
  const s = Math.round(Math.abs(t));
  const text = s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return t > 0.5 ? `+${text}` : t < -0.5 ? `−${text}` : text;
}
