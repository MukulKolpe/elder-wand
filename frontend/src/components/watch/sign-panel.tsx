"use client";

import { AGENT, APPRENTICE, wandDomain } from "@elder-wand/prover";
import { useState } from "react";
import { keccak256, stringToHex } from "viem";
import { baseSepolia, optimismSepolia } from "viem/chains";
import { useWallet, walletErrorText } from "@/components/wallet/wallet-provider";
import { cn } from "@/lib/utils";
import type { SignatureVerdict } from "@/lib/wand/signature";
import { type NameKey, reasonText, shortAddress } from "@/lib/wand/state";

const CHAINS = [baseSepolia, optimismSepolia];
const WALLETS = { agent: AGENT, apprentice: APPRENTICE } as const;

type Step =
  | { kind: "idle" }
  | { kind: "working"; text: string }
  | { kind: "done"; verdict: SignatureVerdict; signer: string }
  | { kind: "failed"; text: string };

/**
 * Sign with the wand: the visitor signs the wallet's EIP-712 message with their own key, and the
 * L2 wallet is asked, in a free `eth_call` with a fresh proof, whether it accepts. For any key but
 * the one holding the wand the honest answer is no, and the verifier says why.
 */
export function SignPanel({ name }: { name: NameKey }) {
  const { connected, on } = useWallet();
  const [message, setMessage] = useState("Pay 0.01 USDC for one spell.");
  const [chainId, setChainId] = useState<number>(baseSepolia.id);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const target = WALLETS[name];
  const hash = keccak256(stringToHex(message));

  const sign = async () => {
    const chain = CHAINS.find((c) => c.id === chainId);
    if (!chain) return;
    try {
      setStep({ kind: "working", text: `Switching your wallet to ${chain.name}…` });
      const { wallet, account } = await on(chain);
      setStep({ kind: "working", text: "Sign the message in your wallet. It costs nothing." });
      const ecdsa = await wallet.signTypedData({
        account,
        domain: wandDomain(chain.id, target.wallet),
        types: { WandMessage: [{ name: "hash", type: "bytes32" }] },
        primaryType: "WandMessage",
        message: { hash },
      });
      setStep({ kind: "working", text: "Fetching a fresh proof and asking the wallet…" });
      const response = await fetch("/api/signature", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, chainId: chain.id, hash, signer: account, ecdsa }),
      });
      const body = (await response.json()) as SignatureVerdict | { error: string };
      if ("error" in body) throw new Error(body.error);
      setStep({ kind: "done", verdict: body, signer: account });
    } catch (error) {
      setStep({ kind: "failed", text: walletErrorText(error) });
    }
  };

  const working = step.kind === "working";
  return (
    <section aria-labelledby="sign" className="reveal panel rounded-3xl p-6 sm:p-10">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="label-caps text-parchment-faint">Try it with your own key</p>
          <h2 id="sign" className="text-gilded mt-2 text-4xl">
            Sign with the wand
          </h2>
          <p className="mt-4 text-lg text-parchment-dim">
            Your wallet signs {name === "agent" ? AGENT.name : APPRENTICE.name}&apos;s message with
            your key. The site adds a fresh storage proof of Ethereum&apos;s state and asks the L2
            wallet&apos;s <code className="text-gold-bright">isValidSignature</code>, the same check
            an x402 facilitator makes before it takes a payment. It is a free{" "}
            <code className="text-gold-bright">eth_call</code>: nothing is sent and no gas is paid.
          </p>
          <label htmlFor="sign-message" className="mt-6 block label-caps text-gold">
            The message
          </label>
          <input
            id="sign-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-2 w-full rounded-full border border-gold/25 bg-ink-950/60 px-5 py-2.5 text-lg text-parchment focus:border-gold/70 focus:outline-none"
          />
          <p className="mt-2 font-mono text-sm break-all text-parchment-faint">hash {hash}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {CHAINS.map((chain) => (
              <button
                key={chain.id}
                type="button"
                aria-pressed={chainId === chain.id}
                onClick={() => setChainId(chain.id)}
                className={cn(
                  "rounded-full border px-4 py-2 text-base transition-colors",
                  chainId === chain.id
                    ? "border-gold bg-gold/15 text-gold-bright"
                    : "border-gold/25 text-parchment-dim hover:border-gold/60",
                )}
              >
                {chain.name}
              </button>
            ))}
            <button
              type="button"
              disabled={working || !message}
              popoverTarget={connected ? undefined : "wallet-menu"}
              onClick={connected ? sign : undefined}
              className="rounded-full border border-gold bg-gold/20 px-6 py-2 font-heading text-sm tracking-[0.14em] text-gold-bright uppercase shadow-[0_0_24px_-6px_var(--color-gold)] transition-colors hover:bg-gold/30 disabled:opacity-60"
            >
              {connected ? (working ? "Asking…" : "Sign and ask") : "Connect to sign"}
            </button>
          </div>
        </div>

        <div aria-live="polite" className="flex min-h-64 items-center justify-center">
          {step.kind === "idle" && (
            <p className="max-w-sm text-center text-parchment-dim italic">
              The wallet&apos;s answer appears here. Unless your key holds the wand, expect a
              refusal, with the reason read from Ethereum.
            </p>
          )}
          {step.kind === "working" && (
            <p className="animate-breathe text-center text-lg text-parchment">{step.text}</p>
          )}
          {step.kind === "failed" && <p className="text-center text-ember">{step.text}</p>}
          {step.kind === "done" && (
            <div key={step.verdict.answer} className="animate-rise text-center">
              <p
                className={cn(
                  "mx-auto flex size-40 flex-col items-center justify-center rounded-full border-2 font-mono text-xl",
                  step.verdict.accepted
                    ? "border-gold bg-gold/15 text-gold-bright shadow-[0_0_60px_-10px_var(--color-gold)]"
                    : "border-ember/70 bg-ember/10 text-ember",
                )}
              >
                {step.verdict.answer}
                <span className="mt-1 font-heading text-sm tracking-[0.2em] uppercase">
                  {step.verdict.accepted ? "accepts" : "refuses"}
                </span>
              </p>
              <p className="mt-5 text-lg text-parchment">
                {step.verdict.accepted
                  ? `The wallet accepts ${shortAddress(step.signer)}: it holds the wand in Ethereum block ${step.verdict.l1Block.toLocaleString("en-US")}.`
                  : reasonText(step.verdict.reason ?? "")}
              </p>
              {step.verdict.reason && (
                <p className="mt-2 font-mono text-sm text-parchment-faint">{step.verdict.reason}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
