"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Thread, threadPath } from "@/components/watch/thread";
import { cn } from "@/lib/utils";
import {
  type ChainState,
  shortAddress,
  span,
  type Thread as ThreadState,
  threadOf,
  type WandState,
} from "@/lib/wand/state";
import { ArcaneCircle } from "./arcane-circle";

const ORB = { x: 300, y: 170, r: 62 };
const CARD = { width: 176, height: 112 };
/** Where each wallet's card hangs: the two live L2s, then the next one that could join. */
const SLOTS = [
  { x: 104, top: 440 },
  { x: 300, top: 470 },
  { x: 496, top: 440 },
];

const PILL: Record<ThreadState, { text: string; tone: string }> = {
  bound: { text: "accepts ✦", tone: "gold" },
  unravelling: { text: "still accepts", tone: "ember" },
  binding: { text: "not yet", tone: "moon" },
  severed: { text: "refuses", tone: "ember" },
  faint: { text: "reading…", tone: "faint" },
};

const TONE: Record<string, { stroke: string; fill: string; text: string }> = {
  gold: { stroke: "var(--color-gold)", fill: "var(--color-gold)", text: "fill-gold-bright" },
  ember: { stroke: "var(--color-ember)", fill: "var(--color-ember)", text: "fill-ember" },
  moon: { stroke: "var(--color-moon)", fill: "var(--color-moon)", text: "fill-moon" },
  faint: {
    stroke: "var(--color-parchment-faint)",
    fill: "var(--color-parchment-faint)",
    text: "fill-parchment-faint",
  },
};

/** The agent's state through `/api/wand`, every 30 seconds, and how long ago it was read. */
function useAgent() {
  const [state, setState] = useState<WandState>();
  const [failed, setFailed] = useState(false);
  // Read the clock only in the browser, so the prerendered page does not freeze it.
  const [now, setNow] = useState<number>();

  useEffect(() => {
    let stopped = false;
    const read = async () => {
      try {
        const next = (await (await fetch("/api/wand", { cache: "no-store" })).json()) as WandState;
        if (stopped) return;
        if (!next.chains) throw new Error("no chains");
        setState(next);
        setFailed(false);
      } catch {
        if (!stopped) setFailed(true);
      }
    };
    read();
    setNow(Date.now() / 1000);
    const reading = setInterval(read, 30_000);
    const ticking = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => {
      stopped = true;
      clearInterval(reading);
      clearInterval(ticking);
    };
  }, []);

  return { state, failed, age: state && now ? now - state.readAt : undefined };
}

/** A proof travelling down a thread: a small lit diamond, over and over. */
function Packets({ d, begin }: { d: string; begin: number }) {
  return (
    <>
      {[0, 1.4].map((offset) => (
        <g key={offset} opacity="0">
          <path d="M0 -6 L6 0 L0 6 L-6 0 Z" fill="var(--color-gold-bright)" />
          <circle r="11" fill="var(--color-gold)" opacity="0.25" />
          <animateMotion
            dur="2.8s"
            begin={`${begin + offset}s`}
            repeatCount="indefinite"
            path={d}
          />
          <animate
            attributeName="opacity"
            values="0;1;1;0"
            keyTimes="0;0.15;0.8;1"
            dur="2.8s"
            begin={`${begin + offset}s`}
            repeatCount="indefinite"
          />
        </g>
      ))}
    </>
  );
}

function Card({
  x,
  top,
  chain,
  thread,
  ghost,
}: {
  x: number;
  top: number;
  chain?: ChainState;
  thread: ThreadState;
  ghost?: boolean;
}) {
  const pill = ghost ? { text: "ready", tone: "moon" } : PILL[thread];
  const tone = TONE[pill.tone] ?? TONE.faint;
  return (
    <g transform={`translate(${x - CARD.width / 2} ${top})`}>
      <rect
        width={CARD.width}
        height={CARD.height}
        rx="18"
        fill="var(--color-ink-900)"
        fillOpacity={ghost ? 0.5 : 0.92}
        stroke={ghost ? "var(--color-moon)" : (tone?.stroke ?? "var(--color-gold)")}
        strokeOpacity={ghost ? 0.4 : 0.75}
        strokeDasharray={ghost ? "5 6" : undefined}
      />
      <text
        x={CARD.width / 2}
        y="31"
        textAnchor="middle"
        className={cn("font-heading text-[17px]", ghost ? "fill-moon" : "fill-parchment")}
      >
        {ghost ? "Any OP Stack L2" : (chain?.name ?? "…")}
      </text>
      <text
        x={CARD.width / 2}
        y="53"
        textAnchor="middle"
        className="fill-parchment-faint font-mono text-[13px]"
      >
        {ghost ? "the same address" : chain ? shortAddress(chain.wallet) : "wallet"}
      </text>
      <rect
        x="30"
        y="67"
        width={CARD.width - 60}
        height="30"
        rx="15"
        fill={tone?.fill}
        fillOpacity="0.12"
        stroke={tone?.stroke}
        strokeOpacity="0.6"
      />
      <text
        x={CARD.width / 2}
        y="87"
        textAnchor="middle"
        className={cn("font-heading text-[14px] tracking-[0.12em] uppercase", tone?.text)}
      >
        {pill.text}
      </text>
    </g>
  );
}

/**
 * The idea in one picture, read live: the name on Ethereum with the wand's ring around it, a
 * thread to the agent's wallet on each L2 with proofs travelling down it, and what each wallet
 * says about the master's key right now. It leans gently towards the pointer.
 */
export function HeroScene() {
  const { state, failed, age } = useAgent();
  const tilt = useRef<HTMLDivElement>(null);
  const [moving, setMoving] = useState(false);

  useEffect(() => {
    setMoving(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  useEffect(() => {
    const el = tilt.current;
    if (!el || !moving || !window.matchMedia("(pointer: fine)").matches) return;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = el.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        el.style.setProperty("--tx", Math.max(-1, Math.min(1, x)).toFixed(3));
        el.style.setProperty("--ty", Math.max(-1, Math.min(1, y)).toFixed(3));
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
    };
  }, [moving]);

  const holds = state && "holds" in state.ethereum ? state.ethereum.holds : undefined;
  const chains = state?.chains ?? [];
  const threads: ThreadState[] = [0, 1].map((i) => {
    const chain = chains[i];
    return chain ? threadOf(holds, chain.verdict) : "faint";
  });
  const accepting = chains.filter((c) => c.verdict.kind === "accepts").length;
  const from = { x: ORB.x, y: ORB.y + ORB.r + 4 };
  const paths = SLOTS.map((slot) => threadPath(from, { x: slot.x, y: slot.top }, false).d);

  return (
    <figure className="relative mx-auto w-full max-w-xl">
      <div
        ref={tilt}
        className="relative aspect-[600/640] transition-transform duration-500 ease-out"
        style={
          {
            transform:
              "perspective(1400px) rotateX(calc(var(--ty, 0) * -5deg)) rotateY(calc(var(--tx, 0) * 7deg))",
          } as CSSProperties
        }
      >
        <div className="pointer-events-none absolute top-[26.5%] left-1/2 aspect-square w-[112%] -translate-x-1/2 -translate-y-1/2">
          <ArcaneCircle />
        </div>
        <svg
          viewBox="0 0 600 640"
          className="relative size-full overflow-visible"
          role="img"
          aria-label={
            state
              ? `${state.name} on Ethereum, bound to its wallet on ${chains.map((c) => c.name).join(" and ")}. Right now ${accepting} of ${chains.length} accept the master's key.`
              : "An ENS name on Ethereum, bound to an agent's wallet on each L2."
          }
        >
          <defs>
            <radialGradient id="hero-orb" cx="0.4" cy="0.35">
              <stop offset="0" stopColor="#fff8e6" />
              <stop offset="0.35" stopColor="#ffe6a8" />
              <stop offset="0.75" stopColor="#f2c46d" />
              <stop offset="1" stopColor="#c48c36" />
            </radialGradient>
            <filter id="hero-blur" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="16" />
            </filter>
          </defs>

          <g className="animate-rise" style={{ animationDelay: "0.9s" }}>
            {SLOTS.map((slot, i) => (
              <Thread
                // biome-ignore lint/suspicious/noArrayIndexKey: one thread per fixed slot.
                key={i}
                id={i + 10}
                from={from}
                to={{ x: slot.x, y: slot.top }}
                across={false}
                state={i < 2 ? (threads[i] ?? "faint") : "faint"}
              />
            ))}
            {moving &&
              threads.map((thread, i) =>
                thread === "bound" || thread === "unravelling" ? (
                  // biome-ignore lint/suspicious/noArrayIndexKey: one stream per fixed slot.
                  <Packets key={i} d={paths[i] ?? ""} begin={i * 0.9} />
                ) : null,
              )}
            <text x="312" y="338" className="fill-parchment-faint text-[13px] italic">
              a storage proof of
            </text>
            <text x="312" y="356" className="fill-parchment-faint text-[13px] italic">
              Ethereum&apos;s own state
            </text>
          </g>

          <g className="animate-rise" style={{ animationDelay: "0.3s" }}>
            <circle
              cx={ORB.x}
              cy={ORB.y}
              r={ORB.r + 26}
              fill="url(#hero-orb)"
              filter="url(#hero-blur)"
              className="animate-breathe"
              opacity={holds === false ? 0.15 : 0.45}
            />
            <circle cx={ORB.x} cy={ORB.y} r={ORB.r} fill="url(#hero-orb)" />
            <path
              d={`M${ORB.x} ${ORB.y - 34} L${ORB.x + 9} ${ORB.y - 9} L${ORB.x + 34} ${ORB.y} L${ORB.x + 9} ${ORB.y + 9} L${ORB.x} ${ORB.y + 34} L${ORB.x - 9} ${ORB.y + 9} L${ORB.x - 34} ${ORB.y} L${ORB.x - 9} ${ORB.y - 9} Z`}
              fill="var(--color-ink-950)"
              fillOpacity="0.55"
            />
            <text
              x={ORB.x}
              y="50"
              textAnchor="middle"
              className="fill-parchment-dim font-heading text-[12px] tracking-[0.24em] uppercase"
            >
              ENSv2 · Ethereum
            </text>
            <text
              x={ORB.x}
              y="76"
              textAnchor="middle"
              className="fill-gold-bright font-mono text-[19px]"
            >
              {state?.name ?? "agent.elderwand.eth"}
            </text>
            <path
              d={`M${ORB.x + ORB.r + 8} ${ORB.y} H${ORB.x + ORB.r + 44}`}
              stroke="var(--color-gold)"
              strokeOpacity="0.5"
            />
            <text x={ORB.x + ORB.r + 50} y={ORB.y - 6} className="fill-parchment-faint text-[12px]">
              the wand is held by
            </text>
            <text x={ORB.x + ORB.r + 50} y={ORB.y + 14} className="fill-gold font-mono text-[14px]">
              {state ? shortAddress(state.key) : "the master key"}
            </text>
            <path
              d={`M${ORB.x - ORB.r - 8} ${ORB.y} H${ORB.x - ORB.r - 44}`}
              stroke="var(--color-gold)"
              strokeOpacity="0.5"
            />
            <text
              x={ORB.x - ORB.r - 50}
              y={ORB.y - 6}
              textAnchor="end"
              className="fill-parchment-faint text-[12px]"
            >
              as the role
            </text>
            <text
              x={ORB.x - ORB.r - 50}
              y={ORB.y + 14}
              textAnchor="end"
              className="fill-gold font-mono text-[14px]"
            >
              {state?.role ?? "SET_RESOLVER"}
            </text>
          </g>

          <g className="animate-rise" style={{ animationDelay: "1.3s" }}>
            {SLOTS.map((slot, i) => (
              <Card
                // biome-ignore lint/suspicious/noArrayIndexKey: one card per fixed slot.
                key={i}
                x={slot.x}
                top={slot.top}
                chain={chains[i]}
                thread={threads[i] ?? "faint"}
                ghost={i === 2}
              />
            ))}
            {SLOTS.slice(0, 2).map((slot, i) => {
              const held = chains[i]?.held;
              return (
                <text
                  // biome-ignore lint/suspicious/noArrayIndexKey: one caption per fixed slot.
                  key={i}
                  x={slot.x}
                  y={slot.top + CARD.height + 24}
                  textAnchor="middle"
                  className="fill-parchment-faint font-mono text-[12px]"
                >
                  {held ? `knows Ethereum #${held.block.toLocaleString("en-US")}` : ""}
                </text>
              );
            })}
          </g>
        </svg>
      </div>
      <figcaption className="mt-2 flex items-center justify-center gap-2.5 text-center text-parchment-dim">
        <span className="relative flex size-2.5 shrink-0">
          {state && !failed && (
            <span className="absolute inset-0 animate-ping rounded-full bg-verdigris/70" />
          )}
          <span
            className={cn(
              "relative size-2.5 rounded-full",
              failed ? "bg-ember" : state ? "bg-verdigris" : "bg-parchment-faint",
            )}
          />
        </span>
        {failed
          ? "Could not read the chains just now. Trying again shortly."
          : state && age !== undefined
            ? `Live: read from Sepolia, Base Sepolia and OP Sepolia ${span(age)} ago`
            : "Reading Sepolia, Base Sepolia and OP Sepolia…"}
      </figcaption>
    </figure>
  );
}
