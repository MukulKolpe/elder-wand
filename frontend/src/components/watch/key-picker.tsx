"use client";

import { type FormEvent, useState } from "react";
import { useWallet } from "@/components/wallet/wallet-provider";
import { cn } from "@/lib/utils";
import { NAME_KEYS, PRESETS, shortAddress } from "@/lib/wand/state";
import type { WandQuery } from "./use-wand-state";

const NAMES = {
  agent: {
    title: "agent.elderwand.eth",
    blurb: "An agent's name. Its master's key holds the wand, and its wallet pays for things.",
  },
  apprentice: {
    title: "apprentice.elderwand.eth",
    blurb:
      "Lent out one short term at a time. The last term is over, so every wallet refuses every key.",
  },
} as const;

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

const CHIP =
  "rounded-full border px-4 py-2 text-base transition-colors focus-visible:outline-2 disabled:opacity-60";
const CHOSEN = "border-gold bg-gold/15 text-gold-bright shadow-[0_0_20px_-6px_var(--color-gold)]";
const OTHER = "border-gold/25 text-parchment-dim hover:border-gold/60 hover:text-parchment";

type Props = { query?: WandQuery; asking: boolean; onChange: (query: WandQuery) => void };

/**
 * Choose which name to watch and which key to ask about: the key that holds the wand, a stranger,
 * or any address. Each L2's verifier is asked about that key with a fresh proof.
 */
export function KeyPicker({ query, asking, onChange }: Props) {
  const [typed, setTyped] = useState("");
  const { connected } = useWallet();
  const name = query?.name ?? "agent";
  const preset = PRESETS[name].find((p) => p.key.toLowerCase() === query?.key.toLowerCase());
  const mine =
    connected !== undefined && connected.account.toLowerCase() === query?.key.toLowerCase();
  const valid = ADDRESS.test(typed.trim());

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid) onChange({ name, key: typed.trim() });
  };

  return (
    <section aria-label="Choose a name and a key" className="panel rounded-3xl p-6 sm:p-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <h2 className="label-caps text-gold">1 · The name on Ethereum</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {NAME_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={name === key}
                onClick={() => onChange({ name: key, key: PRESETS[key][0]?.key ?? "" })}
                className={cn(CHIP, "font-mono", name === key ? CHOSEN : OTHER)}
              >
                {NAMES[key].title}
              </button>
            ))}
          </div>
          <p className="mt-4 text-parchment-dim">{NAMES[name].blurb}</p>
        </div>

        <div>
          <h2 className="label-caps text-gold">2 · The key that asks the wallet to sign</h2>
          <div className="mt-4 flex flex-wrap gap-3">
            {PRESETS[name].map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={preset?.key === p.key}
                onClick={() => onChange({ name, key: p.key })}
                className={cn(CHIP, preset?.key === p.key ? CHOSEN : OTHER)}
              >
                {p.label}{" "}
                <span className="font-mono text-sm opacity-70">{shortAddress(p.key)}</span>
              </button>
            ))}
            {connected ? (
              <button
                type="button"
                aria-pressed={mine}
                onClick={() => onChange({ name, key: connected.account })}
                className={cn(CHIP, mine ? CHOSEN : OTHER)}
              >
                Your key{" "}
                <span className="font-mono text-sm opacity-70">
                  {shortAddress(connected.account)}
                </span>
              </button>
            ) : (
              <button
                type="button"
                popoverTarget="wallet-menu"
                className={cn(CHIP, OTHER, "border-dashed")}
              >
                Your key: connect a wallet
              </button>
            )}
          </div>
          <form onSubmit={submit} className="mt-4 flex gap-3">
            <label className="sr-only" htmlFor="any-key">
              Any address
            </label>
            <input
              id="any-key"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="or paste any address, 0x…"
              spellCheck={false}
              autoComplete="off"
              className="min-w-0 flex-1 rounded-full border border-gold/25 bg-ink-950/60 px-5 py-2 font-mono text-base text-parchment placeholder:text-parchment-faint focus:border-gold/70 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!valid}
              className={cn(
                CHIP,
                "font-heading tracking-[0.12em] uppercase",
                valid ? CHOSEN : OTHER,
              )}
            >
              Ask
            </button>
          </form>
          <p className="mt-4 min-h-7 text-parchment-dim" aria-live="polite">
            {asking && (
              <span className="mr-2 inline-block size-2 animate-ping rounded-full bg-gold" />
            )}
            {preset
              ? preset.expect
              : mine
                ? "Your own key. Unless the name's owner gave it the wand, every wallet refuses it."
                : query
                  ? `Asking about ${shortAddress(query.key)}. Unless the name granted it the wand, every wallet refuses.`
                  : "…"}
          </p>
        </div>
      </div>
    </section>
  );
}
