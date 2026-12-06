"use client";

import { oracleAbi } from "@elder-wand/prover";
import { useState } from "react";
import { type Hex, parseEventLogs } from "viem";
import { baseSepolia, optimismSepolia } from "viem/chains";
import { useWallet, walletErrorText } from "@/components/wallet/wallet-provider";
import { NEW_TAB } from "@/lib/links";
import { cn } from "@/lib/utils";
import { blockText } from "@/lib/wand/chronicle";
import type { Seal } from "@/lib/wand/seal";

const CHAINS = [baseSepolia, optimismSepolia];

type Step =
  | { kind: "idle" }
  | { kind: "working"; text: string; hash?: Hex }
  | { kind: "done"; hash: Hex; block?: number }
  | { kind: "failed"; text: string; hash?: Hex };

type Props = { chainId: number; chainName: string; explorer: string; urgent: boolean };

/**
 * Lets a visitor checkpoint an L2 from their own wallet: the site builds the transaction, the
 * wallet sends it, and the oracle checks the header against L1Block, so no one has to be trusted.
 */
export function PressSeal({ chainId, chainName, explorer, urgent }: Props) {
  const { connected, on } = useWallet();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const chain = CHAINS.find((c) => c.id === chainId);

  const press = async () => {
    if (!chain) return;
    let hash: Hex | undefined;
    try {
      setStep({ kind: "working", text: `Switching your wallet to ${chainName}…` });
      const { wallet, reader, account } = await on(chain);
      setStep({ kind: "working", text: "Fetching the headers of the Ethereum blocks it holds…" });
      const response = await fetch(`/api/seal?chain=${chainId}`, { cache: "no-store" });
      const seal = (await response.json()) as Seal | { error: string };
      if ("error" in seal) throw new Error(seal.error);
      setStep({ kind: "working", text: "Confirm the transaction in your wallet…" });
      hash = await wallet.sendTransaction({ account, chain, to: seal.to, data: seal.data });
      setStep({ kind: "working", text: "Pressing the seal…", hash });
      const receipt = await reader.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The transaction reverted.");
      const [sealed] = parseEventLogs({
        abi: oracleAbi,
        eventName: "Checkpointed",
        logs: receipt.logs,
      });
      setStep({ kind: "done", hash, block: sealed ? Number(sealed.args.number) : undefined });
    } catch (error) {
      setStep({ kind: "failed", text: walletErrorText(error, chainName), hash });
    }
  };

  const working = step.kind === "working";
  const link = "hash" in step && step.hash && (
    <a
      href={`${explorer}/tx/${step.hash}`}
      {...NEW_TAB}
      className="ml-1 text-parchment-dim underline underline-offset-4 hover:text-gold"
    >
      transaction ↗
    </a>
  );

  return (
    <div className="mt-5 rounded-2xl border border-gold/15 bg-ink-950/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-sm text-sm text-parchment-dim">
          Anyone can checkpoint. Your wallet hands {chainName} the header of the Ethereum block it
          holds, and the oracle checks it against L1Block.
        </p>
        <button
          type="button"
          disabled={working}
          popoverTarget={connected ? undefined : "wallet-menu"}
          onClick={connected ? press : undefined}
          className={cn(
            "rounded-full border px-5 py-2 font-heading text-sm tracking-[0.14em] whitespace-nowrap uppercase transition-colors disabled:opacity-60",
            urgent
              ? "border-gold bg-gold/20 text-gold-bright shadow-[0_0_24px_-6px_var(--color-gold)] hover:bg-gold/30"
              : "border-gold/40 text-gold-bright hover:bg-gold/10",
          )}
        >
          {connected ? (working ? "Pressing…" : "Press the seal") : "Connect to press"}
        </button>
      </div>
      {step.kind !== "idle" && (
        <p
          aria-live="polite"
          className={cn(
            "mt-3 text-sm",
            step.kind === "failed"
              ? "text-ember"
              : step.kind === "done"
                ? "text-gold-bright"
                : "text-parchment",
          )}
        >
          {step.kind === "working" && step.text}
          {step.kind === "done" &&
            (step.block
              ? `Sealed: ${chainName} now holds a checkpoint of Ethereum block ${blockText(step.block)}. The seal above presses at the next reading.`
              : "Already sealed: someone checkpointed that block just before you.")}
          {step.kind === "failed" && step.text}
          {link}
        </p>
      )}
    </div>
  );
}
