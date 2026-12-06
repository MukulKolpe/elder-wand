import type { ReactNode } from "react";
import { Thread } from "@/components/watch/thread";
import { cn } from "@/lib/utils";
import { Section } from "./section";
import styles from "./why.module.css";

const CHAINS = [
  { name: "Base", y: 50 },
  { name: "OP", y: 130 },
  { name: "Any L2", y: 210 },
];

/** A key: a ring for the bow, a shaft, two teeth. */
const KEY = "M-8 0a8 8 0 1 0 16 0a8 8 0 1 0-16 0M8 0H32M25 0V7M31 0V5";

function Chain({ x, y, name }: { x: number; y: number; name: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect
        x="-46"
        y="-20"
        width="92"
        height="40"
        rx="12"
        fill="var(--color-ink-800)"
        stroke="var(--color-moon)"
        strokeOpacity="0.45"
      />
      <text textAnchor="middle" y="6" className="fill-parchment font-heading text-[15px]">
        {name}
      </text>
    </g>
  );
}

/** Today: one key per chain, each its own secret, each revoked on its own. */
function Scattered() {
  return (
    <svg
      viewBox="0 0 400 260"
      className="w-full"
      role="img"
      aria-label="Three chains, each with its own key"
    >
      {CHAINS.map((c, i) => (
        <path
          key={c.name}
          className={styles.tangle}
          d={`M${110 + i * 8} ${40 + i * 80} C200 ${c.y + 40} 230 ${c.y - 30} 300 ${c.y}`}
        />
      ))}
      {CHAINS.map((c, i) => (
        <g
          key={c.name}
          className={styles.key}
          transform={`translate(${70 + i * 10} ${36 + i * 80})`}
        >
          <path d={KEY} fill="none" stroke="var(--color-ember)" strokeWidth="1.6" />
        </g>
      ))}
      {CHAINS.map((c) => (
        <Chain key={c.name} x={330} y={c.y} name={c.name} />
      ))}
    </svg>
  );
}

/** With Elder Wand: one name on Ethereum, a thread of proof to each chain. */
function Bound() {
  return (
    <svg
      viewBox="0 0 400 260"
      className="w-full"
      role="img"
      aria-label="One name on Ethereum holding all three chains"
    >
      {CHAINS.map((c, i) => (
        <Thread
          key={c.name}
          id={i}
          state="bound"
          across
          from={{ x: 132, y: 130 }}
          to={{ x: 284, y: c.y }}
        />
      ))}
      <circle
        cx="80"
        cy="130"
        r="52"
        fill="var(--color-ink-800)"
        stroke="var(--color-gold)"
        strokeOpacity="0.6"
      />
      <circle cx="80" cy="130" r="30" fill="url(#why-orb)" />
      <defs>
        <radialGradient id="why-orb">
          <stop offset="0" stopColor="#ffe6a8" />
          <stop offset="0.4" stopColor="#f2c46d" stopOpacity="0.6" />
          <stop offset="1" stopColor="#f2c46d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <text x="80" y="204" textAnchor="middle" className="fill-gold font-heading text-[14px]">
        One name
      </text>
      {CHAINS.map((c) => (
        <Chain key={c.name} x={330} y={c.y} name={c.name} />
      ))}
    </svg>
  );
}

function Side({
  title,
  tone,
  art,
  points,
}: {
  title: string;
  tone: "ember" | "gold";
  art: ReactNode;
  points: string[];
}) {
  return (
    <article className="panel reveal rounded-3xl p-7 sm:p-9">
      <h3 className={cn("text-2xl", tone === "ember" ? "text-ember" : "text-gold-bright")}>
        {title}
      </h3>
      <div className="my-6">{art}</div>
      <ul className="grid gap-3 text-lg">
        {points.map((p) => (
          <li key={p} className="flex gap-3">
            <span aria-hidden className={tone === "ember" ? "text-ember" : "text-gold"}>
              {tone === "ember" ? "✕" : "✦"}
            </span>
            <span className="text-parchment-dim">{p}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function Why() {
  return (
    <Section
      id="why"
      kicker="Why"
      title="An agent's power should live in one place"
      lead={
        <p>
          Agents hold wallets on many chains. Today each wallet answers to its own key, so giving an
          agent power, or taking it away, has to be done chain by chain, or through a bridge you
          have to trust. Elder Wand puts that power in one ENS name on Ethereum.
        </p>
      }
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <Side
          title="Without it"
          tone="ember"
          art={<Scattered />}
          points={[
            "A separate key or multisig on every chain, each one a secret to guard.",
            "Revoking a leaked key is a race: a transaction on every chain while it keeps spending.",
            "Or a bridge, relayer or oracle network in the middle that you must trust and pay.",
            "Nothing ends on its own. Lending power for an hour means remembering to take it back.",
          ]}
        />
        <Side
          title="With Elder Wand"
          tone="gold"
          art={<Bound />}
          points={[
            "One ENSv2 name on Ethereum says which key may act for the agent.",
            "Revoke once on Ethereum, and each L2's wallet refuses as soon as that L2 sees the block.",
            "Give the name a term, and when it ends every wallet refuses at that second, with no transaction.",
            "No bridge and no relayer: every OP Stack L2 already holds Ethereum's latest block hash.",
          ]}
        />
      </div>
    </Section>
  );
}
