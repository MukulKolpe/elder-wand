/**
 * The wand's state as `/api/wand` returns it, and how the page reads it. Plain numbers and strings
 * only, so it travels as JSON and the browser never needs viem.
 */

/** The two names the site can watch. */
export type NameKey = "agent" | "apprentice";

export const NAME_KEYS: readonly NameKey[] = ["agent", "apprentice"];

/** One node of a Merkle-Patricia proof: its keccak hash, and what kind of node it is. */
export type ProofNode = { hash: string; kind: "branch" | "extension" | "leaf" };

/**
 * The proof a verdict was reached with, as a path from the Ethereum block the L2 holds down to the
 * key's roles: block hash, state root, the account proof to the registry, the registry's storage
 * root, and the storage proof to the key's role slot.
 */
export type ProofTrail = {
  blockHash: string;
  stateRoot: string;
  account: ProofNode[];
  storageRoot: string;
  role: ProofNode[];
  /** The roles the proof shows the key holds, as a hex bitmap. */
  roles: string;
  /** When the name's term ends, as the proof shows it. */
  expiry: number;
};

/** What one L2's verifier said when asked whether the key holds the wand. */
export type Verdict =
  | { kind: "accepts"; l1Block: number; trail?: ProofTrail }
  | { kind: "refuses"; l1Block: number; reason: string; trail?: ProofTrail }
  | { kind: "unknown"; reason: string };

/** An Ethereum block: its number and unix time in seconds. */
export type BlockMark = { block: number; timestamp: number };

export type ChainState = {
  id: number;
  name: string;
  explorer: string;
  wallet: string;
  /** The wallet's USDC, where the chain has the USDC the showcase pays with. */
  usdc?: string;
  /** The Ethereum block the L2's `L1Block` holds now. */
  held?: BlockMark;
  /** The newest Ethereum block checkpointed in the L2's oracle. */
  checkpoint?: BlockMark;
  verdict: Verdict;
};

export type EthereumState = BlockMark & { holds: boolean; expiry: number };

export type WandState = {
  /** When the server read it, unix seconds. */
  readAt: number;
  nameKey: NameKey;
  name: string;
  /** The wallet bound to the name, the same address on every L2. */
  wallet: string;
  /** The key asked about. */
  key: string;
  role: string;
  /** The roles the key must hold, as a hex bitmap. */
  roleBitmap: string;
  /** How old, in seconds, the Ethereum state behind a payment may be. */
  maxAge: number;
  ethereum: EthereumState | { error: string };
  chains: ChainState[];
};

/** A key the page offers to try, and what the visitor should expect to see. */
export type KeyPreset = { label: string; key: string; expect: string };

/** A key that holds nothing anywhere, for seeing a refusal. */
export const STRANGER = "0x000000000000000000000000000000000000dEaD";

export const PRESETS: Record<NameKey, KeyPreset[]> = {
  agent: [
    {
      label: "The master",
      key: "0xCf337613F7029ea7146888E85fCA98295DA9CA8e",
      expect: "Holds the wand, so every wallet accepts it.",
    },
    { label: "A stranger", key: STRANGER, expect: "Holds nothing, so every wallet refuses." },
  ],
  apprentice: [
    {
      label: "The last apprentice",
      key: "0x815ac024E844d1D038e23BCFc4617071a8eEA50c",
      expect: "Its role is still in storage, but the term is over, so every wallet refuses.",
    },
    { label: "A stranger", key: STRANGER, expect: "Holds nothing, so every wallet refuses." },
  ],
};

/**
 * The thread between the name and one wallet:
 * - `bound`: Ethereum grants the wand and the wallet accepts the key.
 * - `unravelling`: Ethereum has revoked it, but the wallet has not seen that yet.
 * - `binding`: Ethereum grants it, but the wallet has not seen the grant yet.
 * - `severed`: the wallet refuses, as Ethereum says it should.
 * - `faint`: the check could not be made just now.
 */
export type Thread = "bound" | "unravelling" | "binding" | "severed" | "faint";

export function threadOf(holdsOnEthereum: boolean | undefined, verdict: Verdict): Thread {
  if (verdict.kind === "unknown") return "faint";
  if (verdict.kind === "accepts") return holdsOnEthereum === false ? "unravelling" : "bound";
  // An expired name is refused on every chain at once, whatever the roles say.
  if (verdict.reason.startsWith("NameExpired")) return "severed";
  return holdsOnEthereum === true ? "binding" : "severed";
}

export const THREAD_WORDS: Record<Thread, string> = {
  bound: "Accepts",
  unravelling: "Still accepts: the revocation has not reached it",
  binding: "Not yet: the grant has not reached it",
  severed: "Refuses",
  faint: "Can't tell right now",
};

const REASONS: [prefix: string, text: string][] = [
  ["MissingRoles", "The key does not hold the wand in the Ethereum block this L2 holds."],
  ["NameExpired", "The name's term is over."],
  ["SupersededState", "The evidence is too far behind the newest checkpoint."],
  ["StaleState", "The evidence is older than the wallet's one-hour limit."],
  ["HeaderNotCurrent", "The L2 moved to a newer Ethereum block during the check."],
  ["distance to target block", "The proof node no longer serves the block this L2 holds."],
];

/** A refusal or failure in words, keeping the raw reason when it is not one we know. */
export function reasonText(reason: string): string {
  const known = REASONS.find(([prefix]) => reason.includes(prefix));
  return known ? known[1] : reason;
}

/** How far an L2's view trails Ethereum, in seconds. */
export function behind(ethereum: BlockMark, held: BlockMark): number {
  return Math.max(0, ethereum.timestamp - held.timestamp);
}

/** A span of seconds as `45s`, `2m 05s` or `1h 03m`. */
export function span(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m`;
}

/** `0x326A…8B1f`. */
export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
