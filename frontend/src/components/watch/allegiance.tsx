"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { span, type Thread as ThreadState, threadOf, type WandState } from "@/lib/wand/state";
import { ChainCard } from "./chain-card";
import { NameCard } from "./name-card";
import { type Anchor, Thread } from "./thread";

type Geometry = Omit<Anchor, "state">;

const WAITING = [
  { id: 84532, name: "Base Sepolia" },
  { id: 11155420, name: "OP Sepolia" },
];

type Props = {
  state?: WandState;
  error?: string;
  stamped: number[];
  /** The name being asked about, shown until its first reading arrives. */
  name: string;
  /** Whether the reading shown is for an earlier choice of name or key. */
  stale: boolean;
};

/**
 * The name on Ethereum, the wallet on each L2, and a thread between them that shows, live, whether
 * the wallet accepts the key asked about.
 */
export function Allegiance({ state, error, stamped, name: asked, stale }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const name = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<number, HTMLDivElement>());
  const [geometry, setGeometry] = useState<Geometry[]>([]);

  const ethereum = state && "holds" in state.ethereum ? state.ethereum : undefined;
  const threads = new Map<number, ThreadState>(
    state?.chains.map((c) => [c.id, threadOf(ethereum?.holds, c.verdict)]) ?? [],
  );

  // Threads run between card edges, so they are measured again whenever anything moves.
  // biome-ignore lint/correctness/useExhaustiveDependencies: each new state can replace the cards, which must then be measured and observed again.
  useEffect(() => {
    const measure = () => {
      const s = stage.current?.getBoundingClientRect();
      const n = name.current?.getBoundingClientRect();
      if (!s || !n) return;
      const next = [...cards.current].map(([id, el]): Geometry => {
        const c = el.getBoundingClientRect();
        const across = c.left >= n.right - 1;
        return across
          ? {
              id,
              across,
              from: { x: n.right - s.left, y: n.top + n.height / 2 - s.top },
              to: { x: c.left - s.left, y: c.top + c.height / 2 - s.top },
            }
          : {
              id,
              across,
              from: { x: n.left + n.width / 2 - s.left, y: n.bottom - s.top },
              to: { x: c.left + c.width / 2 - s.left, y: c.top - s.top },
            };
      });
      setGeometry(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (stage.current) observer.observe(stage.current);
    for (const el of cards.current.values()) observer.observe(el);
    return () => observer.disconnect();
  }, [state]);

  const keep = (id: number) => (el: HTMLDivElement | null) => {
    if (el) cards.current.set(id, el);
    else cards.current.delete(id);
  };

  return (
    <div>
      <div
        ref={stage}
        className={cn(
          "relative grid grid-cols-1 items-center gap-14 transition-opacity duration-500 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-36",
          stale && "opacity-40",
        )}
      >
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          {geometry.map((g) => (
            <Thread key={g.id} {...g} state={threads.get(g.id) ?? "faint"} />
          ))}
        </svg>
        <NameCard ref={name} state={stale ? undefined : state} fallback={asked} />
        <div className="grid gap-10">
          {state
            ? state.chains.map((chain) => (
                <ChainCard
                  key={chain.id}
                  ref={keep(chain.id)}
                  chain={chain}
                  thread={threads.get(chain.id) ?? "faint"}
                  ethereum={ethereum}
                  readAt={state.readAt}
                  maxAge={state.maxAge}
                  stamped={stamped.includes(chain.id)}
                />
              ))
            : WAITING.map((chain) => (
                <div
                  key={chain.id}
                  ref={keep(chain.id)}
                  className="panel relative z-10 rounded-3xl p-7"
                >
                  <h3 className="text-2xl text-parchment">{chain.name}</h3>
                  <p className="mt-4 animate-breathe text-parchment-dim italic">
                    Asking its verifier…
                  </p>
                </div>
              ))}
        </div>
      </div>
      {error && (
        <p className="mt-8 text-center text-ember">
          {state
            ? `The last read failed, so this is the read from ${span(Date.now() / 1000 - state.readAt)} ago.`
            : `The chains could not be read just now: ${error}`}
        </p>
      )}
    </div>
  );
}
