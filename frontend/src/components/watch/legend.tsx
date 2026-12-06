import type { ReactNode } from "react";
import { RuneKey } from "@/components/magic/runes";
import type { Thread as ThreadState } from "@/lib/wand/state";
import { Thread } from "./thread";
import { WaxSeal } from "./wax-seal";

const THREADS: { state: ThreadState; title: string; body: string }[] = [
  {
    state: "bound",
    title: "Gold and flowing",
    body: "Ethereum grants the wand, and the wallet accepts the key.",
  },
  {
    state: "unravelling",
    title: "Fraying in ember",
    body: "Ethereum has taken the wand back, but this L2 has not seen that block yet.",
  },
  {
    state: "binding",
    title: "Pale",
    body: "Ethereum has granted the wand, and the grant is still on its way to this L2.",
  },
  { state: "severed", title: "Cut", body: "The wallet refuses, as Ethereum says it should." },
];

const STONES = [
  { d: "M8 1L15 5V11L8 15L1 11V5Z", name: "Branch", body: "a fork with sixteen ways down" },
  { d: "M2 4H14V12H2Z", name: "Extension", body: "a shared stretch of path" },
  { d: "M8 1L15 8L8 15L1 8Z", name: "Leaf", body: "where the path ends at a value" },
];

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="panel rounded-3xl p-6 sm:p-7">
      <h3 className="text-xl text-gold">{title}</h3>
      <div className="mt-4">{children}</div>
    </div>
  );
}

/** How to read the stage, the seals and the proofs, each next to a working sample. */
export function Legend() {
  return (
    <section aria-labelledby="legend" className="reveal">
      <h2 id="legend" className="text-gilded text-center text-4xl">
        How to read this page
      </h2>
      <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Column title="The threads">
          <ul className="grid gap-4">
            {THREADS.map((t) => (
              <li key={t.state} className="grid grid-cols-[6rem_1fr] items-center gap-4">
                <svg aria-hidden viewBox="0 0 96 24" className="w-24 overflow-visible">
                  <Thread
                    id={0}
                    state={t.state}
                    across
                    from={{ x: 2, y: 12 }}
                    to={{ x: 94, y: 12 }}
                  />
                </svg>
                <p>
                  <span className="text-parchment">{t.title}.</span>{" "}
                  <span className="text-parchment-dim">{t.body}</span>
                </p>
              </li>
            ))}
          </ul>
        </Column>
        <Column title="The seal">
          <div className="flex items-start gap-5">
            <WaxSeal label="A checkpoint" className="shrink-0" />
            <p className="text-parchment-dim">
              A checkpoint: an Ethereum block whose header someone showed the L2's oracle, which
              then wrote down its state root. Transactions pay against checkpoints. When a keeper
              records a newer one, the seal is pressed again before your eyes.
            </p>
          </div>
          <p className="mt-4 text-parchment-dim">
            On the timescale under each wallet, <span className="text-moon">◆ L2 sees</span> is how
            far behind Ethereum the L2 runs, and <span className="text-gold">◆ Checkpoint</span> how
            old the newest seal is. Past the ember hatching, an hour, the wallet will not pay.
          </p>
        </Column>
        <Column title="Runes and stones">
          <p className="text-parchment-dim">
            Hashes are written in runes, one per hex digit. A bare stave is 0, and each branch adds
            8, 4, 2 or 1.
          </p>
          <RuneKey className="mt-4 sm:grid-cols-8" />
          <ul className="mt-5 grid gap-2">
            {STONES.map((s) => (
              <li key={s.name} className="flex items-center gap-3">
                <svg aria-hidden viewBox="0 0 16 16" className="size-5 shrink-0 text-moon">
                  <path d={s.d} fill="none" stroke="currentColor" strokeWidth="1.3" />
                </svg>
                <span>
                  <span className="text-parchment">{s.name}</span>{" "}
                  <span className="text-parchment-dim">node: {s.body}.</span>
                </span>
              </li>
            ))}
          </ul>
        </Column>
      </div>
    </section>
  );
}
