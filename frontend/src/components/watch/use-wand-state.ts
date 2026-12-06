"use client";

import { useEffect, useRef, useState } from "react";
import { chronicle, type Entry } from "@/lib/wand/chronicle";
import type { NameKey, WandState } from "@/lib/wand/state";

export type WandQuery = { name: NameKey; key: string };

/** How many log entries are kept. */
const KEPT = 40;

/** The L2s whose newest checkpoint moved between two readings of the same name and key. */
function newlyCheckpointed(before: WandState | undefined, after: WandState): number[] {
  if (!before || before.key !== after.key || before.nameKey !== after.nameKey) return [];
  return after.chains
    .filter((chain) => {
      const was = before.chains.find((c) => c.id === chain.id)?.checkpoint?.block;
      return was !== undefined && chain.checkpoint !== undefined && chain.checkpoint.block > was;
    })
    .map((chain) => chain.id);
}

/**
 * Polls `/api/wand` for one name and key about once an Ethereum slot, more slowly while the tab is
 * hidden, and starts again at once when either changes. Also keeps a log of what changed between
 * readings, and says which L2s just recorded a checkpoint, so their seals can be stamped.
 */
export function useWandState(query: WandQuery | undefined, everyMs = 12_000) {
  const [state, setState] = useState<WandState>();
  const [error, setError] = useState<string>();
  const [stamped, setStamped] = useState<number[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [asking, setAsking] = useState(false);
  const [nextAt, setNextAt] = useState<number>();
  const last = useRef<WandState>(undefined);
  const name = query?.name;
  const key = query?.key;

  useEffect(() => {
    if (!name || !key) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      setAsking(true);
      try {
        const search = new URLSearchParams({ name, key });
        const response = await fetch(`/api/wand?${search}`, { cache: "no-store" });
        const body = (await response.json()) as WandState | { error: string };
        if (stopped) return;
        if ("error" in body && !("chains" in body)) throw new Error(body.error);
        const next = body as WandState;
        const news = chronicle(last.current, next);
        setStamped(newlyCheckpointed(last.current, next));
        setEntries((old) => [...news.reverse(), ...old].slice(0, KEPT));
        last.current = next;
        setState(next);
        setError(undefined);
      } catch (failure) {
        if (stopped) return;
        setError(failure instanceof Error ? failure.message : String(failure));
      }
      setAsking(false);
      const wait = document.hidden ? everyMs * 4 : everyMs;
      setNextAt(Date.now() + wait);
      timer = setTimeout(poll, wait);
    };

    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [name, key, everyMs]);

  /** Whether the state shown is for another name or key than the one asked about now. */
  const stale =
    state !== undefined &&
    (state.nameKey !== name || state.key.toLowerCase() !== key?.toLowerCase());

  return { state, error, stamped, entries, asking, nextAt, stale };
}
