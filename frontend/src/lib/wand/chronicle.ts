import { type ChainState, reasonText, shortAddress, type Verdict, type WandState } from "./state";

/** What kind of change an entry records. */
export type EntryKind = "start" | "ethereum" | "view" | "checkpoint" | "verdict";

/** One line of the live log. `id` is unique within a page visit. */
export type Entry = { id: string; at: number; kind: EntryKind; chain?: string; text: string };

/** `12,282,328`. */
export function blockText(block: number): string {
  return block.toLocaleString("en-US");
}

function verdictText(chain: string, verdict: Verdict): string {
  if (verdict.kind === "accepts") return `${chain}'s wallet accepts the key.`;
  if (verdict.kind === "refuses") return `${chain}'s wallet refuses. ${reasonText(verdict.reason)}`;
  return `${chain}'s verifier could not be asked just now.`;
}

function sameVerdict(a: Verdict, b: Verdict): boolean {
  if (a.kind !== b.kind) return false;
  // Refusals differ when their error does, not when their arguments do.
  if (a.kind === "refuses" && b.kind === "refuses") {
    return a.reason.split("(")[0] === b.reason.split("(")[0];
  }
  return true;
}

function changesOn(was: ChainState, now: ChainState, entry: Make): Entry[] {
  const out: Entry[] = [];
  if (now.held && was.held && now.held.block > was.held.block) {
    const step = now.held.block - was.held.block;
    out.push(
      entry(
        "view",
        `${now.name} now sees Ethereum block ${blockText(now.held.block)}, ${step} newer.`,
        now.name,
      ),
    );
  }
  if (now.checkpoint && was.checkpoint && now.checkpoint.block > was.checkpoint.block) {
    out.push(
      entry(
        "checkpoint",
        `A keeper checkpointed Ethereum block ${blockText(now.checkpoint.block)} on ${now.name}.`,
        now.name,
      ),
    );
  }
  if (!sameVerdict(was.verdict, now.verdict)) {
    out.push(entry("verdict", verdictText(now.name, now.verdict), now.name));
  }
  return out;
}

type Make = (kind: EntryKind, text: string, chain?: string) => Entry;

/**
 * What changed between two readings, in the order a reader would want it: Ethereum first, then
 * each L2. A reading of a different name or key starts the log again.
 */
export function chronicle(before: WandState | undefined, after: WandState): Entry[] {
  const entry: Make = (kind, text, chain) => ({
    id: `${after.readAt}:${kind}:${chain ?? "ethereum"}`,
    at: after.readAt,
    kind,
    chain,
    text,
  });
  const key = shortAddress(after.key);
  if (
    !before ||
    before.nameKey !== after.nameKey ||
    before.key.toLowerCase() !== after.key.toLowerCase()
  ) {
    const opening = [entry("start", `Watching ${after.name} for the key ${key}.`)];
    return opening.concat(
      after.chains.map((c) => entry("verdict", verdictText(c.name, c.verdict), c.name)),
    );
  }

  const out: Entry[] = [];
  const was = "holds" in before.ethereum ? before.ethereum : undefined;
  const now = "holds" in after.ethereum ? after.ethereum : undefined;
  if (was && now && was.holds !== now.holds) {
    const what = now.holds ? `grants the wand to ${key}` : `takes the wand from ${key}`;
    out.push(entry("ethereum", `Ethereum block ${blockText(now.block)} ${what}.`));
  }
  for (const chain of after.chains) {
    const previous = before.chains.find((c) => c.id === chain.id);
    if (previous) out.push(...changesOn(previous, chain, entry));
  }
  return out;
}
