"use client";

import {
  AGENT,
  APPRENTICE,
  grantRoles,
  hire,
  type Landed,
  type RegistryWriter,
  revokeRoles,
} from "@elder-wand/prover";
import { useEffect, useState } from "react";
import { getAddress, isAddress } from "viem";
import { sepolia } from "viem/chains";
import { useWallet, walletErrorText } from "@/components/wallet/wallet-provider";
import { NEW_TAB } from "@/lib/links";
import { cn } from "@/lib/utils";
import { blockText } from "@/lib/wand/chronicle";
import type { Powers } from "@/lib/wand/powers";
import { PRESETS, shortAddress, type WandState } from "@/lib/wand/state";

const SEPOLIA_TX = "https://eth-sepolia.blockscout.com/tx";
const MASTER = PRESETS.agent[0]?.key ?? "";
const TERMS = [5, 10, 30] as const;
const ARRIVAL = "about 2 minutes on OP Sepolia and about 5 on Base Sepolia";

type Step =
  | { kind: "idle" }
  | { kind: "working"; text: string }
  | { kind: "done"; landed: Landed; text: string; watch: string }
  | { kind: "failed"; text: string };

const field =
  "w-full rounded-full border border-gold/25 bg-ink-950/60 px-5 py-2.5 font-mono text-base text-parchment focus:border-gold/70 focus:outline-none";
const action =
  "rounded-full border px-5 py-2 font-heading text-sm tracking-[0.14em] whitespace-nowrap uppercase transition-colors disabled:opacity-60";

/**
 * The owner's console. It appears only for a key that holds power over the names on Ethereum: the
 * admin of the wand on `agent.elderwand.eth` may give it or take it back, and a registrar on the
 * root may hire a key as `apprentice.elderwand.eth` for a few minutes. Every action is one
 * transaction on Sepolia, sent and signed in the visitor's own wallet, and nothing on any L2.
 */
export function OwnerConsole({ state }: { state?: WandState }) {
  const { connected, on } = useWallet();
  const [powers, setPowers] = useState<Powers>();
  const [key, setKey] = useState(MASTER);
  const [apprentice, setApprentice] = useState("");
  const [term, setTerm] = useState<number>(TERMS[0]);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const account = connected?.account;

  useEffect(() => {
    setPowers(undefined);
    if (!account) return;
    let live = true;
    fetch(`/api/powers?key=${account}`, { cache: "no-store" })
      .then((response) => response.json() as Promise<Powers | { error: string }>)
      .then((body) => live && !("error" in body) && setPowers(body))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [account]);

  if (!powers || powers.account !== account || !(powers.grant || powers.hire)) return null;

  const run = async (text: string, act: (writer: RegistryWriter) => Promise<Step>) => {
    try {
      setStep({ kind: "working", text: "Switching your wallet to Sepolia…" });
      const { wallet, reader } = await on(sepolia);
      setStep({ kind: "working", text });
      setStep(await act({ l1: reader, owner: wallet, registry: AGENT.registry }));
    } catch (error) {
      setStep({ kind: "failed", text: walletErrorText(error, "Sepolia") });
    }
  };

  const target = isAddress(key, { strict: false }) ? getAddress(key) : undefined;
  const watching = state?.nameKey === "agent" && target && state.key === target;
  const holds = watching && "holds" in state.ethereum ? state.ethereum.holds : undefined;
  const roles = { labelId: AGENT.labelId, roleBitmap: AGENT.roleBitmap };

  const give = (grant: boolean) =>
    target &&
    run("Confirm the transaction in your wallet…", async (writer) => {
      const landed = await (grant ? grantRoles : revokeRoles)(writer, {
        ...roles,
        account: target,
      });
      const text = grant
        ? `${shortAddress(target)} holds the wand on Ethereum. Each L2 accepts it once its L1Block reaches that block: ${ARRIVAL}.`
        : `${shortAddress(target)} no longer holds the wand on Ethereum. Each L2 refuses it once its L1Block reaches that block: ${ARRIVAL}. A payment proved from an older checkpoint still passes until a newer one is pressed, so press the seal on both L2s above.`;
      return { kind: "done", landed, text, watch: `/watch?name=agent&key=${target}` };
    });

  const hired = isAddress(apprentice, { strict: false }) ? getAddress(apprentice) : undefined;
  const hireIt = () =>
    hired &&
    run("Confirm in your wallet: twice if a term is still running, to end it first…", async (w) => {
      const landed = await hire(w, {
        label: APPRENTICE.label,
        apprentice: hired,
        roleBitmap: APPRENTICE.roleBitmap,
        term: BigInt(term * 60),
      });
      const until = new Date(Number(landed.expiry) * 1000).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const text = `${APPRENTICE.name} is ${shortAddress(hired)}'s until ${until}. Each L2 accepts it once its L1Block reaches that block: ${ARRIVAL}. When the term ends, every L2 refuses it on its own.`;
      return { kind: "done", landed, text, watch: `/watch?name=apprentice&key=${hired}` };
    });

  const working = step.kind === "working";
  return (
    <section aria-labelledby="console" className="reveal panel rounded-3xl p-6 sm:p-10">
      <p className="label-caps text-gold">Your key holds power over these names</p>
      <h2 id="console" className="text-gilded mt-2 text-4xl">
        The owner&apos;s console
      </h2>
      <p className="mt-4 max-w-3xl text-lg text-parchment-dim">
        One transaction on Ethereum, signed in your wallet, and every L2 follows by itself. Nothing
        is sent to any L2.
      </p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        {powers.grant && (
          <div className="rounded-2xl border border-gold/15 bg-ink-950/40 p-5 sm:p-6">
            <h3 className="text-2xl text-parchment">Give or take back the wand</h3>
            <p className="mt-2 text-parchment-dim">
              The role <code className="text-gold-bright">SET_RESOLVER</code> on {AGENT.name}.
            </p>
            <label htmlFor="console-key" className="mt-5 block label-caps text-gold">
              The key
            </label>
            <input
              id="console-key"
              value={key}
              onChange={(e) => setKey(e.target.value.trim())}
              spellCheck={false}
              className={cn(field, "mt-2")}
            />
            {holds !== undefined && (
              <p className="mt-2 text-sm text-parchment-faint">
                On Ethereum now: {holds ? "holds the wand" : "does not hold the wand"}.
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={working || !target}
                onClick={() => give(true)}
                className={cn(action, "border-gold bg-gold/20 text-gold-bright hover:bg-gold/30")}
              >
                Grant the wand
              </button>
              <button
                type="button"
                disabled={working || !target}
                onClick={() => give(false)}
                className={cn(action, "border-ember/60 text-ember hover:bg-ember/10")}
              >
                Take it back
              </button>
            </div>
          </div>
        )}

        {powers.hire && (
          <div className="rounded-2xl border border-gold/15 bg-ink-950/40 p-5 sm:p-6">
            <h3 className="text-2xl text-parchment">Hire an apprentice</h3>
            <p className="mt-2 text-parchment-dim">
              {APPRENTICE.name} for a term. It lapses on its own, with no transaction to end it.
            </p>
            <label htmlFor="console-apprentice" className="mt-5 block label-caps text-gold">
              The apprentice&apos;s key
            </label>
            <input
              id="console-apprentice"
              value={apprentice}
              onChange={(e) => setApprentice(e.target.value.trim())}
              placeholder="0x…"
              spellCheck={false}
              className={cn(field, "mt-2")}
            />
            <div className="mt-5 flex flex-wrap items-center gap-3">
              {TERMS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  aria-pressed={term === minutes}
                  onClick={() => setTerm(minutes)}
                  className={cn(
                    "rounded-full border px-4 py-2 text-base transition-colors",
                    term === minutes
                      ? "border-gold bg-gold/15 text-gold-bright"
                      : "border-gold/25 text-parchment-dim hover:border-gold/60",
                  )}
                >
                  {minutes} min
                </button>
              ))}
              <button
                type="button"
                disabled={working || !hired}
                onClick={hireIt}
                className={cn(action, "border-gold bg-gold/20 text-gold-bright hover:bg-gold/30")}
              >
                Hire for {term} min
              </button>
            </div>
          </div>
        )}
      </div>

      {step.kind !== "idle" && (
        <p
          aria-live="polite"
          className={cn(
            "mt-6 text-lg",
            step.kind === "failed"
              ? "text-ember"
              : step.kind === "done"
                ? "text-gold-bright"
                : "animate-breathe text-parchment",
          )}
        >
          {step.kind === "done" ? (
            <>
              Landed in Ethereum block {blockText(Number(step.landed.block))}. {step.text}{" "}
              <a
                href={`${SEPOLIA_TX}/${step.landed.txHash}`}
                {...NEW_TAB}
                className="text-parchment-dim underline underline-offset-4 hover:text-gold"
              >
                transaction ↗
              </a>{" "}
              <a
                href={step.watch}
                className="text-parchment-dim underline underline-offset-4 hover:text-gold"
              >
                watch it spread
              </a>
            </>
          ) : (
            step.text
          )}
        </p>
      )}
    </section>
  );
}
