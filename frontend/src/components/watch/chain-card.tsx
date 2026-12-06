import type { ReactNode, Ref } from "react";
import { NEW_TAB } from "@/lib/links";
import { cn } from "@/lib/utils";
import { blockText } from "@/lib/wand/chronicle";
import {
  behind,
  type ChainState,
  type EthereumState,
  reasonText,
  shortAddress,
  span,
  THREAD_WORDS,
  type Thread,
} from "@/lib/wand/state";
import { LagBar } from "./lag-bar";
import { PressSeal } from "./press-seal";
import { WaxSeal } from "./wax-seal";

const DOT: Record<Thread, string> = {
  bound: "bg-gold shadow-[0_0_14px_var(--color-gold)]",
  unravelling: "bg-ember animate-pulse",
  binding: "bg-moon animate-pulse",
  severed: "bg-ember-deep",
  faint: "bg-parchment-faint",
};

type Props = {
  chain: ChainState;
  thread: Thread;
  ethereum?: EthereumState;
  readAt: number;
  /** The wallet's limit on how old a checkpoint it pays against may be. */
  maxAge: number;
  stamped: boolean;
  ref?: Ref<HTMLDivElement>;
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-gold/10 py-2 last:border-0">
      <dt className="text-parchment-dim">{label}</dt>
      <dd className="text-right font-mono text-parchment">{children}</dd>
    </div>
  );
}

/** One L2 and the wallet on it: its verdict, how far back it sees, its newest checkpoint. */
export function ChainCard({ chain, thread, ethereum, readAt, maxAge, stamped, ref }: Props) {
  const { verdict, held, checkpoint } = chain;
  const age = checkpoint ? readAt - checkpoint.timestamp : undefined;
  const tooOld = age !== undefined && age > maxAge;
  const view = held && ethereum ? behind(ethereum, held) : undefined;
  return (
    <div ref={ref} className="panel relative z-10 rounded-3xl p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="label-caps text-parchment-faint">Wallet on</p>
          <h3 className="mt-1 text-2xl text-parchment">{chain.name}</h3>
          <a
            href={`${chain.explorer}/address/${chain.wallet}`}
            {...NEW_TAB}
            className="font-mono text-sm text-parchment-dim underline-offset-4 hover:text-gold hover:underline"
          >
            {shortAddress(chain.wallet)} ↗
          </a>
        </div>
        {checkpoint && (
          <WaxSeal
            key={checkpoint.block}
            stamped={stamped}
            label={`Checkpoint of Ethereum block ${checkpoint.block}`}
            className="-mt-1 shrink-0"
          />
        )}
      </div>

      <p className="mt-5 flex items-center gap-3 font-heading text-xl tracking-wide">
        <span className={cn("inline-block size-3.5 shrink-0 rounded-full", DOT[thread])} />
        <span
          className={
            thread === "severed" || thread === "unravelling" ? "text-ember" : "text-gold-bright"
          }
        >
          {THREAD_WORDS[thread]}
        </span>
      </p>
      {verdict.kind !== "accepts" && (
        <p className="mt-1 text-parchment-dim">{reasonText(verdict.reason)}</p>
      )}

      <LagBar view={view} checkpoint={age} maxAge={maxAge} className="mt-2" />

      <dl>
        <Fact label="Sees Ethereum block">
          {held ? blockText(held.block) : "…"}
          {view !== undefined && (
            <span className="text-parchment-faint"> · {span(view)} behind</span>
          )}
        </Fact>
        <Fact label="Newest checkpoint">
          {checkpoint ? blockText(checkpoint.block) : "…"}
          {age !== undefined && (
            <span className={tooOld ? "text-ember" : "text-parchment-faint"}>
              {" "}
              · {span(age)} old
            </span>
          )}
        </Fact>
        {chain.usdc !== undefined && <Fact label="Wallet holds">{chain.usdc} USDC</Fact>}
      </dl>
      {tooOld && (
        <p className="mt-3 text-sm text-ember">
          Older than the wallet allows ({span(maxAge)}), so it cannot pay until someone checkpoints
          a newer block. Nobody has lately: you can.
        </p>
      )}
      <PressSeal
        chainId={chain.id}
        chainName={chain.name}
        explorer={chain.explorer}
        urgent={tooOld}
      />
    </div>
  );
}
