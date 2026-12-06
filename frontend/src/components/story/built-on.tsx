"use client";

import { useState } from "react";
import { NEW_TAB } from "@/lib/links";
import { cn } from "@/lib/utils";
import { LINKS, STARS, type Star } from "./built-on-stars";
import { Section } from "./section";

const GROUPS = [
  { name: "On Ethereum", x: 16, tone: "text-gold" },
  { name: "On each L2", x: 51, tone: "text-moon" },
  { name: "Off chain", x: 84, tone: "text-verdigris" },
] as const;

const byId = new Map(STARS.map((s) => [s.id, s]));

function Detail({ star }: { star: Star }) {
  return (
    <div key={star.id} className="animate-rise">
      <p className="label-caps text-moon">{star.group}</p>
      <h3 className="mt-2 text-3xl text-gold-bright">{star.name}</h3>
      <p className="mt-4 text-lg text-parchment">{star.what}</p>
      <p className="mt-4 text-lg text-parchment-dim">
        <span className="text-gold">In Elder Wand: </span>
        {star.how}
      </p>
      <a
        href={star.href}
        {...NEW_TAB}
        className="mt-5 inline-block text-parchment-dim underline underline-offset-4 hover:text-gold"
      >
        Read more ↗
      </a>
    </div>
  );
}

/**
 * The technologies as a star map in three constellations. Hovering, focusing or tapping a star
 * shows what it is and what Elder Wand does with it.
 */
export function BuiltOn() {
  const [chosen, setChosen] = useState("ensv2");
  const star = byId.get(chosen) ?? (STARS[0] as Star);
  // The chosen star and every star it is linked to.
  const lit = new Set([chosen]);
  for (const [a, b] of LINKS) {
    if (a === chosen) lit.add(b);
    if (b === chosen) lit.add(a);
  }

  return (
    <Section
      id="built-on"
      kicker="Built on"
      title="The stars it is drawn from"
      lead={<p>Nothing here is new trust. Each piece is a standard, or a contract you can read.</p>}
    >
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.5fr_1fr]">
        <div className="panel relative aspect-[10/7] w-full overflow-hidden rounded-[2rem]">
          <svg
            aria-hidden
            viewBox="0 0 100 70"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full"
          >
            {LINKS.map(([a, b, across]) => {
              const from = byId.get(a);
              const to = byId.get(b);
              if (!from || !to) return null;
              const on = lit.has(a) && lit.has(b);
              return (
                <line
                  key={`${a}-${b}`}
                  x1={from.x}
                  y1={from.y * 0.7}
                  x2={to.x}
                  y2={to.y * 0.7}
                  stroke={on ? "var(--color-gold-bright)" : "var(--color-gold)"}
                  strokeOpacity={on ? 0.9 : 0.25}
                  strokeWidth={on ? 0.35 : 0.2}
                  strokeDasharray={across ? "0.8 0.8" : undefined}
                  className="transition-all duration-500"
                />
              );
            })}
          </svg>
          {GROUPS.map((g) => (
            <p
              key={g.name}
              className={cn("absolute top-3 -translate-x-1/2 whitespace-nowrap label-caps", g.tone)}
              style={{ left: `${g.x}%` }}
            >
              {g.name}
            </p>
          ))}
          {STARS.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === chosen}
              onMouseEnter={() => setChosen(s.id)}
              onFocus={() => setChosen(s.id)}
              onClick={() => setChosen(s.id)}
              className="group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
              style={{ left: `${s.x}%`, top: `${s.y}%` }}
            >
              <span
                className={cn(
                  "block rounded-full transition-all duration-500",
                  s.id === chosen
                    ? "size-4 bg-gold-bright shadow-[0_0_24px_8px_var(--color-gold)]"
                    : lit.has(s.id)
                      ? "size-3 bg-gold shadow-[0_0_14px_3px_var(--color-gold)]"
                      : "size-2.5 animate-breathe bg-parchment shadow-[0_0_10px_2px_var(--color-gold)] group-hover:bg-gold-bright",
                )}
              />
              <span
                className={cn(
                  "hidden whitespace-nowrap font-heading text-sm tracking-wide sm:block",
                  s.id === chosen
                    ? "text-gold-bright"
                    : "text-parchment-dim group-hover:text-parchment",
                )}
              >
                {s.name}
              </span>
            </button>
          ))}
        </div>
        <div aria-live="polite" className="min-h-72">
          <Detail star={star} />
        </div>
      </div>
    </Section>
  );
}
