"use client";

import { useEffect, useState } from "react";
import { NAME_KEYS, type NameKey, PRESETS } from "@/lib/wand/state";
import { Allegiance } from "./allegiance";
import { ChronicleLog } from "./chronicle-log";
import { KeyPicker } from "./key-picker";
import { OwnerConsole } from "./owner-console";
import { ProofPath } from "./proof-path";
import { SignPanel } from "./sign-panel";
import { useWandState, type WandQuery } from "./use-wand-state";

const TITLES: Record<NameKey, string> = {
  agent: "agent.elderwand.eth",
  apprentice: "apprentice.elderwand.eth",
};

/** The query in the address bar, so a choice of name and key can be shared as a link. */
function fromLocation(): WandQuery {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get("name");
  const name = NAME_KEYS.find((n) => n === raw) ?? "agent";
  return { name, key: params.get("key") ?? PRESETS[name][0]?.key ?? "" };
}

/** The live part of /watch: pick a name and key, see each wallet's verdict, its proof, and the log. */
export function WatchRoom() {
  const [query, setQuery] = useState<WandQuery>();
  const { state, error, stamped, entries, asking, stale } = useWandState(query);

  useEffect(() => setQuery(fromLocation()), []);

  const choose = (next: WandQuery) => {
    setQuery(next);
    const search = new URLSearchParams({ name: next.name, key: next.key });
    window.history.replaceState(null, "", `?${search}`);
  };

  const shown = stale ? undefined : state;
  return (
    <div className="grid grid-cols-1 gap-16">
      <KeyPicker query={query} asking={asking} onChange={choose} />

      <Allegiance
        state={state}
        error={error}
        stamped={stamped}
        name={TITLES[query?.name ?? "agent"]}
        stale={stale}
      />

      <section aria-labelledby="proofs" className="reveal">
        <h2 id="proofs" className="text-gilded text-center text-4xl">
          The proof each wallet just checked
        </h2>
        <p className="mx-auto mt-4 max-w-3xl text-center text-lg text-parchment-dim">
          Nothing here is trusted. Each verifier took the header of the Ethereum block its L2 holds,
          checked it hashes to what L1Block says, then walked these Merkle-Patricia proofs from the
          state root to the key's role slot. Hover a stone to see its hash.
        </p>
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {(shown?.chains ?? []).map((chain) => (
            <div key={chain.id} className="panel rounded-3xl p-6 sm:p-8">
              <h3 className="text-2xl text-parchment">{chain.name}</h3>
              <div className="mt-6">
                <ProofPath chain={chain} state={shown as NonNullable<typeof shown>} />
              </div>
            </div>
          ))}
          {!shown && (
            <p className="animate-breathe text-center text-parchment-dim italic lg:col-span-2">
              Fetching fresh proofs from Sepolia…
            </p>
          )}
        </div>
      </section>

      <SignPanel name={query?.name ?? "agent"} />

      <OwnerConsole state={shown} />

      <ChronicleLog entries={entries} />
    </div>
  );
}
