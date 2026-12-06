"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { STATIONS } from "./journey-stations";
import { Section } from "./section";

/** How long each station shows before the tour moves on, until the reader takes over. */
const DWELL = 9000;

/**
 * The path a fact takes from ENS on Ethereum to a wallet on an L2, as five stations on a track. A
 * comet travels between them on its own, and stops when the reader chooses a station.
 */
export function Journey() {
  const [active, setActive] = useState(0);
  const [touring, setTouring] = useState(true);
  const station = STATIONS[active] ?? STATIONS[0];
  const last = STATIONS.length - 1;

  // biome-ignore lint/correctness/useExhaustiveDependencies: each new station restarts the dwell.
  useEffect(() => {
    if (!touring || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setTimeout(() => setActive((a) => (a === last ? 0 : a + 1)), DWELL);
    return () => clearTimeout(timer);
  }, [touring, active, last]);

  const go = (to: number) => {
    setTouring(false);
    setActive(Math.max(0, Math.min(last, to)));
  };

  if (!station) return null;

  return (
    <Section
      id="how"
      kicker="How it works"
      title="From a name on Ethereum to a wallet on an L2"
      lead={
        <p>
          No bridge carries the news. Each L2 reads it from Ethereum's own state, through a block
          hash it already holds. Follow the comet, or pick a station.
        </p>
      }
    >
      <div className="panel rounded-[2rem] p-6 sm:p-10">
        {/* --half is half a station's width: the track runs from the first centre to the last. */}
        <div className="relative [--half:1.75rem] sm:[--half:3.5rem]">
          <div className="absolute top-7 right-(--half) left-(--half) h-0.5 bg-gold/15" />
          <div
            className="absolute top-7 left-(--half) h-0.5 bg-gradient-to-r from-moon via-gold to-gold-bright shadow-[0_0_14px_var(--color-gold)] transition-[width] duration-1000 ease-out"
            style={{ width: `calc((100% - 2 * var(--half)) * ${active / last})` }}
          />
          <span
            aria-hidden
            className="absolute top-7 z-10 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold-bright shadow-[0_0_18px_6px_var(--color-gold)] transition-[left] duration-1000 ease-out"
            style={{ left: `calc(var(--half) + (100% - 2 * var(--half)) * ${active / last})` }}
          />
          <div role="tablist" aria-label="Stations" className="relative flex justify-between">
            {STATIONS.map((s, i) => (
              <button
                key={s.short}
                type="button"
                role="tab"
                id={`station-${i}`}
                aria-selected={i === active}
                aria-controls="station-panel"
                onClick={() => go(i)}
                className="group flex w-14 flex-col items-center gap-3 sm:w-28"
              >
                <span
                  className={cn(
                    "grid size-14 place-items-center rounded-full border-2 bg-ink-900 transition-all duration-500",
                    i === active
                      ? "scale-110 border-gold-bright text-gold-bright shadow-[0_0_30px_-4px_var(--color-gold)]"
                      : i < active
                        ? "border-gold/60 text-gold"
                        : "border-gold/20 text-parchment-faint group-hover:border-gold/50",
                  )}
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="size-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  >
                    <path d={s.icon} />
                  </svg>
                </span>
                <span
                  className={cn(
                    "hidden text-center font-heading text-sm tracking-wide sm:block",
                    i === active ? "text-gold-bright" : "text-parchment-dim",
                  )}
                >
                  {s.short}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div
          key={active}
          id="station-panel"
          role="tabpanel"
          aria-labelledby={`station-${active}`}
          className="mt-12 grid animate-rise grid-cols-1 items-center gap-10 lg:grid-cols-[1.1fr_1fr]"
        >
          <div>
            <p className="label-caps text-moon">
              {active + 1} of {STATIONS.length} · {station.where}
            </p>
            <h3 className="mt-3 text-3xl text-gold-bright">{station.title}</h3>
            <div className="mt-5 text-lg text-parchment-dim">{station.body}</div>
          </div>
          <div>{station.art}</div>
        </div>

        <div className="mt-10 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => go(active - 1)}
            disabled={active === 0}
            className="rounded-full border border-gold/30 px-5 py-2 font-heading text-sm tracking-widest text-parchment uppercase transition-colors hover:border-gold disabled:opacity-30"
          >
            ← Back
          </button>
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-gold/10" aria-hidden>
            {touring && (
              <div
                key={active}
                className="h-full origin-left bg-gold/50"
                style={{ animation: `scroll-thread ${DWELL}ms linear both` }}
              />
            )}
          </div>
          <button
            type="button"
            onClick={() => go(active === last ? 0 : active + 1)}
            className="rounded-full border border-gold/60 bg-gold/10 px-5 py-2 font-heading text-sm tracking-widest text-gold-bright uppercase transition-colors hover:bg-gold/20"
          >
            {active === last ? "Again" : "Next →"}
          </button>
        </div>
      </div>
      <p className="mt-4 text-center text-sm text-parchment-faint">
        {touring ? "Touring on its own. Choose a station to take over." : "You're steering."}
      </p>
      <span className="sr-only" aria-live="polite">
        {`Station ${active + 1}: ${station.title}`}
      </span>
    </Section>
  );
}
