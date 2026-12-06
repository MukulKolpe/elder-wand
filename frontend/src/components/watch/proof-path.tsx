import type { CSSProperties, ReactNode } from "react";
import { RuneWord } from "@/components/magic/runes";
import { cn } from "@/lib/utils";
import { blockText } from "@/lib/wand/chronicle";
import { type ChainState, type ProofNode, reasonText, type WandState } from "@/lib/wand/state";
import styles from "./proof-path.module.css";

const SHAPE: Record<ProofNode["kind"], string> = {
  branch: "M8 1L15 5V11L8 15L1 11V5Z",
  extension: "M2 4H14V12H2Z",
  leaf: "M8 1L15 8L8 15L1 8Z",
};

function Stones({ nodes }: { nodes: ProofNode[] }) {
  return (
    <span className="mt-2 flex flex-wrap gap-1.5">
      {nodes.map((node) => (
        <svg key={node.hash} viewBox="0 0 16 16" className="size-5 text-moon" role="img">
          <title>{`${node.kind} ${node.hash}`}</title>
          <path
            d={SHAPE[node.kind]}
            fill="color-mix(in oklab, currentColor 22%, transparent)"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </svg>
      ))}
    </span>
  );
}

function count(nodes: ProofNode[]): string {
  const of = (kind: ProofNode["kind"]) => nodes.filter((n) => n.kind === kind).length;
  const parts = (["branch", "extension", "leaf"] as const)
    .map((kind) => [of(kind), kind] as const)
    .filter(([n]) => n > 0)
    .map(([n, kind]) => `${n} ${kind}${n === 1 ? "" : kind === "branch" ? "es" : "s"}`);
  return `${nodes.length} nodes: ${parts.join(", ")}`;
}

type Step = { title: string; note: string; body: ReactNode; tone?: string };

function Row({ step, at }: { step: Step; at: number }) {
  return (
    <li
      className={cn("relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4", styles.step)}
      style={{ "--at": at } as CSSProperties}
    >
      <span
        className={cn(
          "relative z-10 mt-1 grid size-10 place-items-center rounded-full border bg-ink-900 font-heading text-sm",
          step.tone ?? "border-gold/50 text-gold",
        )}
      >
        {at + 1}
      </span>
      <div className="pb-6">
        <p className="text-lg text-parchment">{step.title}</p>
        <p className="text-sm text-parchment-dim">{step.note}</p>
        <div className="mt-2">{step.body}</div>
      </div>
    </li>
  );
}

/**
 * The proof one L2's verifier just checked, from the Ethereum block hash the L2 holds down to the
 * key's role slot. Hashes are written in runes; trie nodes as stones: a hexagon for a branch, a
 * square for an extension, a diamond for a leaf.
 */
export function ProofPath({ chain, state }: { chain: ChainState; state: WandState }) {
  const { verdict } = chain;
  const { role, readAt } = state;
  const trail = verdict.kind === "unknown" ? undefined : verdict.trail;
  if (verdict.kind === "unknown" || !trail) {
    return (
      <p className="text-parchment-dim italic">
        No proof this time: the verifier could not be asked.
      </p>
    );
  }
  const wanted = BigInt(state.roleBitmap);
  const roles = BigInt(trail.roles);
  const hash = (hex: string) => (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-gold-bright">
      <RuneWord hex={hex} count={10} />
      <code className="font-mono text-sm text-parchment-faint">{hex.slice(0, 12)}…</code>
    </span>
  );
  const steps: Step[] = [
    {
      title: `Ethereum block ${blockText(verdict.l1Block)}`,
      note: `Its hash, which ${chain.name}'s L1Block holds right now.`,
      body: hash(trail.blockHash),
    },
    {
      title: "State root",
      note: "From that block's header, which hashes to the line above.",
      body: hash(trail.stateRoot),
    },
    {
      title: "Account proof",
      note: `${count(trail.account)}, from the state root down to the registry contract.`,
      body: <Stones nodes={trail.account} />,
    },
    {
      title: "Registry's storage root",
      note: "Where the account proof ends: the root of the registry's own storage.",
      body: hash(trail.storageRoot),
    },
    {
      title: "Role proof",
      note: `${count(trail.role)}, from the storage root to the key's role slot.`,
      body: <Stones nodes={trail.role} />,
    },
    {
      title: roles === 0n ? "No roles" : `Roles ${trail.roles}`,
      note:
        roles === 0n
          ? "The path ends where the key's slot would be, and it is empty."
          : `${(roles & wanted) === wanted ? "Includes" : "Lacks"} ${role}, the wand. The verifier then checks the term and how old the evidence is.`,
      body: (
        <p
          className={cn("text-lg", verdict.kind === "accepts" ? "text-gold-bright" : "text-ember")}
        >
          {verdict.kind === "accepts"
            ? "The wallet accepts the key."
            : `The wallet refuses. ${reasonText(verdict.reason)}`}
        </p>
      ),
      tone: verdict.kind === "accepts" ? "border-gold text-gold-bright" : "border-ember text-ember",
    },
  ];
  return (
    <div className={styles.path}>
      <span key={readAt} aria-hidden className={styles.spark} />
      <ol>
        {steps.map((step, at) => (
          <Row key={`${readAt}-${step.title}`} step={step} at={at} />
        ))}
      </ol>
    </div>
  );
}
