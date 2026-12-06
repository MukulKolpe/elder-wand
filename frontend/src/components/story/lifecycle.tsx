"use client";

import { useEffect, useRef, useState } from "react";
import { Thread } from "@/components/watch/thread";
import { cn } from "@/lib/utils";
import { clockOf, RUNS, type Run, threadAt } from "@/lib/wand/runs";
import { THREAD_WORDS, type Thread as ThreadState } from "@/lib/wand/state";
import { Section } from "./section";

/** Each replay lasts this long, whatever span of real time it covers. */
const REPLAY_MS = 16_000;

const FILL: Record<ThreadState, string> = {
  bound: "bg-gradient-to-r from-gold-deep to-gold",
  unravelling:
    "bg-[repeating-linear-gradient(135deg,var(--color-ember)_0_6px,var(--color-ember-deep)_6px_12px)]",
  binding: "bg-moon/30",
  severed: "bg-ink-700",
  faint: "bg-ink-800",
};

const WALLETS = [
  { y: 70, label: "OP Sepolia" },
  { y: 190, label: "Base Sepolia" },
];

function Stage({ run, t }: { run: Run; t: number }) {
  // Ethereum's side is lit while it grants the wand: after a grant, before a revocation or expiry.
  const lit = run.id === "grant" ? t >= 0 : t < 0;
  return (
    <svg
      viewBox="0 0 460 260"
      className="w-full"
      role="img"
      aria-label={`The name and its two wallets at ${clockOf(t)}`}
    >
      {run.lanes.map((lane, i) => (
        <Thread
          key={`${run.id}-${lane.chain}`}
          id={i}
          state={threadAt(lane, t)}
          across
          from={{ x: 122, y: 130 }}
          to={{ x: 300, y: WALLETS[i]?.y ?? 130 }}
        />
      ))}
      <circle
        cx="74"
        cy="130"
        r="48"
        fill="var(--color-ink-800)"
        stroke="var(--color-gold)"
        strokeOpacity="0.6"
      />
      <circle
        cx="74"
        cy="130"
        r="26"
        fill="var(--color-gold)"
        opacity={lit ? 0.85 : 0.2}
        className="transition-opacity duration-700"
      />
      <text x="74" y="202" textAnchor="middle" className="fill-gold font-heading text-[15px]">
        Ethereum
      </text>
      {run.lanes.map((lane, i) => {
        const thread = threadAt(lane, t);
        const y = WALLETS[i]?.y ?? 130;
        const paying = run.paying && (thread === "bound" || thread === "unravelling");
        return (
          <g key={lane.chain} transform={`translate(300 ${y})`}>
            <rect
              y="-30"
              width="132"
              height="60"
              rx="14"
              fill="var(--color-ink-800)"
              stroke={thread === "severed" ? "var(--color-ember-deep)" : "var(--color-gold)"}
              strokeOpacity="0.7"
            />
            <text
              x="66"
              y="-5"
              textAnchor="middle"
              className="fill-parchment font-heading text-[14px]"
            >
              {lane.chain}
            </text>
            <text
              x="66"
              y="17"
              textAnchor="middle"
              className={cn(
                "text-[15px]",
                thread === "severed" || thread === "unravelling"
                  ? "fill-ember"
                  : "fill-gold-bright",
              )}
            >
              {thread === "unravelling"
                ? "still accepts"
                : thread === "binding"
                  ? "not yet"
                  : THREAD_WORDS[thread].toLowerCase()}
            </text>
            {paying && (
              <g className="animate-float">
                <circle
                  cx="140"
                  cy="-28"
                  r="10"
                  fill="var(--color-gold)"
                  stroke="var(--color-gold-deep)"
                />
                <text
                  x="140"
                  y="-24"
                  textAnchor="middle"
                  className="fill-ink-950 font-heading text-[10px]"
                >
                  $
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Lanes({ run, t }: { run: Run; t: number }) {
  const x = (at: number) =>
    `${((Math.max(run.start, at) - run.start) / (run.end - run.start)) * 100}%`;
  return (
    <div className="relative grid gap-20 pt-16 pb-8">
      <div
        className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-gold-bright shadow-[0_0_12px_var(--color-gold)]"
        style={{ left: x(t) }}
      />
      <div
        className="pointer-events-none absolute inset-y-0 w-px border-l border-dashed border-parchment-faint"
        style={{ left: x(0) }}
      >
        <span className="absolute -top-1 left-2 whitespace-nowrap text-sm text-parchment-dim">
          {run.zero}
        </span>
      </div>
      {run.lanes.map((lane) => (
        <div key={lane.chain}>
          <p className="mb-2 font-heading text-sm tracking-wide text-parchment">{lane.chain}</p>
          <div className="relative h-4 overflow-visible rounded-full bg-ink-800">
            {lane.states.map((state, i) => {
              const next = lane.states[i + 1]?.from ?? run.end;
              return (
                <div
                  key={state.from}
                  className={cn(
                    "absolute inset-y-0 first:rounded-l-full last:rounded-r-full",
                    FILL[state.thread],
                  )}
                  style={{ left: x(state.from), width: `calc(${x(next)} - ${x(state.from)})` }}
                />
              );
            })}
            {lane.marks.map((mark, i) => (
              <div key={mark.label} className="absolute top-1/2" style={{ left: x(mark.at) }}>
                <span
                  className={cn(
                    "block size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2",
                    t >= mark.at
                      ? "border-gold-bright bg-gold"
                      : "border-parchment-faint bg-ink-950",
                  )}
                />
                <span
                  className={cn(
                    "absolute -translate-x-1/2 whitespace-nowrap text-sm",
                    TIER[i % TIER.length],
                    t >= mark.at ? "text-parchment" : "text-parchment-faint",
                  )}
                >
                  {mark.label} <span className="font-mono">{clockOf(mark.at)}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Where each mark's label sits, in turn, so close marks do not cover one another. */
const TIER = ["bottom-4", "top-3", "bottom-10"];

const NOTES: Record<Run["id"], string> = {
  grant:
    "Nothing was sent to either L2. Each wallet began to accept the key once its own chain had taken in the Ethereum block with the grant: OP Sepolia after about two minutes, Base Sepolia after about five.",
  revoke:
    "The agent kept paying real x402 requests until each wallet refused it: 10 more payments after the revocation, then none. A wallet can see the revocation and still pay for a little while, because proofs against the previous checkpoint stay good until a newer one is two minutes old (maxLag).",
  expire:
    "No transaction ended the term. The proof carries the name's expiry, and each L2 compares it with its own clock, so both wallets refused at the first look after 10:29:12 UTC.",
};

/** The measured runs, replayed: tabs for each, a stage of threads, and a scrubbable timeline. */
export function Lifecycle() {
  const [index, setIndex] = useState(1);
  const run = RUNS[index] ?? (RUNS[0] as Run);
  const [t, setT] = useState(run.start);
  const [playing, setPlaying] = useState(false);
  const seen = useRef<HTMLDivElement>(null);

  // Start playing the first time the section comes into view.
  useEffect(() => {
    const el = seen.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        if (still) setT(run.end);
        else setPlaying(true);
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [run.end]);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      setT((was) => Math.min(run.end, was + ((run.end - run.start) * dt) / REPLAY_MS));
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, run]);

  useEffect(() => {
    if (playing && t >= run.end) setPlaying(false);
  }, [playing, t, run.end]);

  const choose = (i: number) => {
    const next = RUNS[i];
    if (!next) return;
    setIndex(i);
    setT(next.start);
    setPlaying(true);
  };

  return (
    <Section
      id="lifecycle"
      kicker="Measured, not imagined"
      title="How the wand is given and taken away"
      lead={
        <p>
          Three live runs from Ethereum Sepolia to Base Sepolia and OP Sepolia, replayed at speed.
          Drag the timeline to see any moment.
        </p>
      }
    >
      <div ref={seen} className="panel rounded-[2rem] p-6 sm:p-10">
        <div role="tablist" aria-label="Runs" className="flex flex-wrap justify-center gap-3">
          {RUNS.map((r, i) => (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              onClick={() => choose(i)}
              className={cn(
                "rounded-full border px-4 py-2 font-heading text-sm tracking-[0.1em] uppercase transition-colors sm:px-6 sm:text-base sm:tracking-[0.15em]",
                i === index
                  ? "border-gold bg-gold/15 text-gold-bright"
                  : "border-gold/25 text-parchment-dim hover:border-gold/60",
              )}
            >
              {r.tab}
            </button>
          ))}
        </div>
        <h3 className="mt-8 text-center text-2xl text-parchment">{run.title}</h3>
        <div className="mt-8 grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <Stage run={run} t={t} />
          <div>
            <Lanes run={run} t={t} />
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => (t >= run.end ? choose(index) : setPlaying((p) => !p))}
                className="w-28 rounded-full border border-gold/60 bg-gold/10 px-4 py-2 font-heading text-sm tracking-widest text-gold-bright uppercase hover:bg-gold/20"
              >
                {playing ? "Pause" : t >= run.end ? "Replay" : "Play"}
              </button>
              <input
                type="range"
                aria-label="Time"
                min={run.start}
                max={run.end}
                step={1}
                value={Math.round(t)}
                onChange={(e) => {
                  setPlaying(false);
                  setT(Number(e.target.value));
                }}
                className="order-last w-full accent-gold sm:order-none sm:w-auto sm:flex-1"
              />
              <span className="w-24 text-right font-mono text-lg text-gold-bright">
                {clockOf(t)}
              </span>
            </div>
          </div>
        </div>
        <p className="mx-auto mt-10 max-w-4xl text-center text-lg text-parchment-dim">
          {NOTES[run.id]}
        </p>
      </div>
    </Section>
  );
}
