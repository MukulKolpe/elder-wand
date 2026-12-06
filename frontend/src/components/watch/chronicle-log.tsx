import { cn } from "@/lib/utils";
import type { Entry, EntryKind } from "@/lib/wand/chronicle";

const MARK: Record<EntryKind, { glyph: string; tone: string; label: string }> = {
  start: { glyph: "✦", tone: "text-gold-bright", label: "Started" },
  ethereum: { glyph: "◆", tone: "text-gold", label: "Ethereum" },
  view: { glyph: "◇", tone: "text-moon", label: "L2 view" },
  checkpoint: { glyph: "❂", tone: "text-ember", label: "Checkpoint" },
  verdict: { glyph: "⚖", tone: "text-verdigris", label: "Verdict" },
};

function clock(at: number): string {
  return new Date(at * 1000).toISOString().slice(11, 19);
}

/**
 * Everything that changed while the page was open, newest first: the wand granted or taken on
 * Ethereum, each L2 catching up a block, keepers checkpointing, wallets changing their minds.
 */
export function ChronicleLog({ entries }: { entries: Entry[] }) {
  return (
    <section aria-label="What changed while you watched" className="panel rounded-3xl p-6 sm:p-8">
      <h2 className="text-2xl text-gold">The chronicle</h2>
      <p className="mt-2 text-parchment-dim">
        What changed while you watched, newest first, in UTC. Leave the page open: every Ethereum
        block or so, each L2 catches up and the log grows.
      </p>
      <ol aria-live="polite" className="mt-6 grid max-h-[28rem] gap-1 overflow-y-auto pr-2">
        {entries.length === 0 && (
          <li className="animate-breathe text-parchment-faint italic">
            Waiting for the first reading…
          </li>
        )}
        {entries.map((entry, at) => {
          const mark = MARK[entry.kind];
          return (
            <li
              key={entry.id}
              className={cn(
                "grid grid-cols-[5.5rem_1.5rem_1fr] items-baseline gap-2 rounded-lg px-2 py-1.5",
                at === 0 && "animate-rise bg-gold/5",
              )}
            >
              <time className="font-mono text-sm text-parchment-faint">{clock(entry.at)}</time>
              <span title={mark.label} className={cn("text-center", mark.tone)}>
                <span aria-hidden>{mark.glyph}</span>
                <span className="sr-only">{mark.label}</span>
              </span>
              <span className="text-parchment">{entry.text}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
