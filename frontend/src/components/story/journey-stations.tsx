import type { ReactNode } from "react";
import { RuneWord } from "@/components/magic/runes";
import { cn } from "@/lib/utils";

export type Station = {
  short: string;
  where: "On Ethereum" | "On each L2";
  title: string;
  icon: string;
  body: ReactNode;
  art: ReactNode;
};

const MONO = "font-mono text-sm sm:text-base";

function Ledger({ rows, title }: { title: string; rows: [string, ReactNode, boolean?][] }) {
  return (
    <div className="rounded-2xl border border-gold/20 bg-ink-950/70 p-5">
      <p className="label-caps text-parchment-faint">{title}</p>
      <dl className="mt-3 grid gap-2">
        {rows.map(([k, v, lit]) => (
          <div
            key={k}
            className={cn(
              "flex flex-wrap justify-between gap-x-4 rounded-lg px-3 py-1.5",
              lit && "bg-gold/10 shadow-[0_0_24px_-8px_var(--color-gold)] ring-1 ring-gold/50",
            )}
          >
            <dt className={cn(MONO, "text-parchment-dim")}>{k}</dt>
            <dd className={cn(MONO, lit ? "text-gold-bright" : "text-parchment")}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Arrow({ label }: { label: string }) {
  return (
    <p className="my-2 text-center font-mono text-sm text-gold">
      ↓ <span className="text-parchment-dim">{label}</span>
    </p>
  );
}

const STONES = [
  "M8 1L15 5V11L8 15L1 11V5Z",
  "M8 1L15 5V11L8 15L1 11V5Z",
  "M8 1L15 5V11L8 15L1 11V5Z",
  "M8 1L15 8L8 15L1 8Z",
];

export const STATIONS: Station[] = [
  {
    short: "The name",
    where: "On Ethereum",
    title: "The wand is a role on an ENSv2 name",
    icon: "M12 3l2.2 6.8H21l-5.5 4 2.1 6.7L12 16.4 6.4 20.5l2.1-6.7L3 9.8h6.8z",
    body: (
      <>
        <p>
          ENSv2 gives every name roles, the way a contract gives out permissions. The owner of{" "}
          <code className="text-gold-bright">agent.elderwand.eth</code> grants a key the{" "}
          <code className="text-gold-bright">SET_RESOLVER</code> role, and the registry writes it
          into one storage slot. Elder Wand calls that role the wand.
        </p>
        <p className="mt-4">
          The name also has a term. When it ends, the registry treats every role on it as gone.
        </p>
      </>
    ),
    art: (
      <Ledger
        title="PermissionedRegistry on Sepolia"
        rows={[
          ["name", "agent.elderwand.eth"],
          ["roles[0xCf33…CA8e]", "SET_RESOLVER ✦", true],
          ["roles[anyone else]", "none"],
          ["expiry", "2027-12-06"],
        ]}
      />
    ),
  },
  {
    short: "The block",
    where: "On Ethereum",
    title: "Every block seals all of Ethereum's state",
    icon: "M12 2l9 5v10l-9 5-9-5V7zm0 0v20M3 7l9 5 9-5",
    body: (
      <>
        <p>
          Each Ethereum block header carries a <em>state root</em>: the top of a Merkle-Patricia
          trie over every account and every storage slot, the registry's role slot included.
        </p>
        <p className="mt-4">
          Change one slot and the root changes. So a short proof, a path of trie nodes from the root
          to the slot, shows what the slot held in that block. Any node will serve one through{" "}
          <code className="text-gold-bright">eth_getProof</code> (EIP-1186).
        </p>
      </>
    ),
    art: (
      <div>
        <Ledger
          title="Block header"
          rows={[
            ["parentHash", "0x9f1c…"],
            ["stateRoot", "0x3b7f…", true],
            ["number", "12,282,328"],
            ["timestamp", "1796560992"],
          ]}
        />
        <Arrow label="keccak256 of the header" />
        <div className="flex items-center justify-center gap-3 text-gold-bright">
          <RuneWord hex="0bc73ad44f" count={10} />
          <span className="font-mono text-parchment-dim">block hash</span>
        </div>
      </div>
    ),
  },
  {
    short: "The L2 knows",
    where: "On each L2",
    title: "Every OP Stack chain already holds Ethereum's block hash",
    icon: "M4 7h16v10H4zM8 7V4m8 3V4M8 20v-3m8 3v-3",
    body: (
      <>
        <p>
          To build its own blocks, every OP Stack chain writes the newest Ethereum block it has seen
          into a system contract, <code className="text-gold-bright">L1Block</code> at{" "}
          <code className="text-gold-bright">0x4200…0015</code>: its number, time and hash.
        </p>
        <p className="mt-4">
          Nobody sends it and nobody relays it. It is part of how the chain works, so trusting it is
          trusting the L2 itself. It trails Ethereum by a minute or so on OP Sepolia, about five on
          Base Sepolia.
        </p>
      </>
    ),
    art: (
      <div className="grid gap-3">
        {[12282328, 12282327, 12282326].map((n, i) => (
          <div
            key={n}
            className={cn(
              "flex items-center justify-between rounded-xl border px-4 py-3",
              i === 0 ? "border-gold/60 bg-gold/10" : "border-moon/20 bg-ink-950/60 opacity-70",
            )}
          >
            <span className="font-heading text-parchment">L2 block</span>
            <span className={cn(MONO, "text-parchment-dim")}>
              L1Block.number = <span className="text-gold-bright">{n.toLocaleString("en-US")}</span>
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    short: "The checkpoint",
    where: "On each L2",
    title: "Anyone can write Ethereum's state root down",
    icon: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18m0 4l1.4 3.6L17 12l-3.6 1.4L12 17l-1.4-3.6L7 12l3.6-1.4z",
    body: (
      <>
        <p>
          Elder Wand's oracle takes a block header from anyone. It hashes it, checks the hash
          against what L1Block holds, and records that block's state root and time. A forged header
          cannot match, so the caller needs no trust. About 116k gas.
        </p>
        <p className="mt-4">
          A keeper does this every minute or so. Wallets accept proofs against a checkpoint for an
          hour, and a revoked key loses the wallet two minutes after a newer one lands.
        </p>
      </>
    ),
    art: (
      <div>
        <Ledger title="Header from anyone" rows={[["keccak256", "0x0bc7…3ad4"]]} />
        <Arrow label="equals L1Block.hash()?" />
        <Ledger
          title="L1StateOracle.checkpoint"
          rows={[
            ["block", "12,282,328"],
            ["stateRoot", "0x3b7f…", true],
            ["timestamp", "1796560992"],
          ]}
        />
      </div>
    ),
  },
  {
    short: "The wallet accepts",
    where: "On each L2",
    title: "The wallet checks the proof before every signature",
    icon: "M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5zm-3.5 10l2.5 2.5 5-5",
    body: (
      <>
        <p>
          The agent signs with its master key and attaches the proof. The wallet's ERC-1271{" "}
          <code className="text-gold-bright">isValidSignature</code> recovers the master, then walks
          the proof from the checkpointed state root to the registry, and on to the master's role
          slot and the name's expiry slot.
        </p>
        <p className="mt-4">
          Role held, term running, state fresh: the signature is valid. Anything else, and the
          wallet refuses. About 270k gas with the registry's root cached.
        </p>
      </>
    ),
    art: (
      <div className="rounded-2xl border border-gold/20 bg-ink-950/70 p-5">
        <p className="label-caps text-parchment-faint">The proof, root to slot</p>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-moon">
          {STONES.map((d, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed picture of a path.
            <svg key={i} viewBox="0 0 16 16" className="size-7" aria-hidden>
              <path
                d={d}
                fill="color-mix(in oklab, currentColor 20%, transparent)"
                stroke="currentColor"
              />
            </svg>
          ))}
          <span className="font-mono text-gold-bright">→ SET_RESOLVER</span>
        </div>
        <Arrow label="isValidSignature(hash, signature)" />
        <p className="text-center font-mono text-2xl text-gold-bright glow-gold">0x1626ba7e ✦</p>
        <p className="mt-1 text-center text-parchment-dim">the magic value: valid</p>
      </div>
    ),
  },
];
