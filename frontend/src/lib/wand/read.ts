import {
  AGENT,
  APPRENTICE,
  BASE_SEPOLIA_USDC,
  buildHeaderEvidence,
  DEFAULT_PROOF_RPC,
  DEPLOYMENT,
  oracleAbi,
  readHeldBlock,
  registryAbi,
  verifierAbi,
  type WandName,
} from "@elder-wand/prover";
import {
  type Address,
  BaseError,
  type Chain,
  ContractFunctionRevertedError,
  createPublicClient,
  erc20Abi,
  formatUnits,
  http,
  type PublicClient,
  toHex,
} from "viem";
import { baseSepolia, optimismSepolia, sepolia } from "viem/chains";
import { queryId, type WandQuery } from "./query";
import type { ChainState, EthereumState, NameKey, Verdict, WandState } from "./state";
import { trailOf } from "./trail";

/** The key that holds `agent.elderwand.eth`'s wand. Matches `contracts/deployments/agent.json`. */
export const MASTER: Address = "0xCf337613F7029ea7146888E85fCA98295DA9CA8e";

export const NAMES: Record<NameKey, WandName> = { agent: AGENT, apprentice: APPRENTICE };

type L2 = { chain: Chain; url?: string; explorer: string; usdc?: Address };

export const L2S: L2[] = [
  {
    chain: baseSepolia,
    url: process.env.BASE_SEPOLIA_RPC_URL,
    explorer: "https://base-sepolia.blockscout.com",
    usdc: BASE_SEPOLIA_USDC,
  },
  {
    chain: optimismSepolia,
    url: process.env.OP_SEPOLIA_RPC_URL,
    explorer: "https://optimism-sepolia.blockscout.com",
  },
];

export const client = (chain: Chain, url?: string) =>
  createPublicClient({ chain, transport: http(url || undefined) }) as PublicClient;

/** The Ethereum node the site reads from, and the one it fetches proofs from. */
export const ethereumNode = () => client(sepolia, process.env.SEPOLIA_RPC_URL || DEFAULT_PROOF_RPC);
export const proofNode = () =>
  client(sepolia, process.env.SEPOLIA_PROOF_RPC_URL || DEFAULT_PROOF_RPC);

export function reasonOf(error: unknown): { reverted: boolean; reason: string } {
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data) {
      const args = (revert.data.args ?? []).join(", ");
      return { reverted: true, reason: `${revert.data.errorName}(${args})` };
    }
    return { reverted: false, reason: error.details || error.shortMessage };
  }
  return { reverted: false, reason: error instanceof Error ? error.message : String(error) };
}

/** Whether the key holds the wand on Ethereum right now, and until when the name runs. */
async function readEthereum(
  l1: PublicClient,
  name: WandName,
  key: Address,
): Promise<EthereumState> {
  const head = await l1.getBlock();
  const read = { address: name.registry, abi: registryAbi, blockNumber: head.number } as const;
  const [roles, expiry] = await Promise.all([
    l1.readContract({ ...read, functionName: "roles", args: [name.labelId, key] }),
    l1.readContract({ ...read, functionName: "getExpiry", args: [name.labelId] }),
  ]);
  return {
    block: Number(head.number),
    timestamp: Number(head.timestamp),
    holds: (roles & name.roleBitmap) === name.roleBitmap,
    expiry: Number(expiry),
  };
}

/**
 * Asks the L2's verifier, with a fresh proof from the Ethereum block the L2 holds now, whether the
 * key holds the wand. The same check the wallet makes before it signs off on anything. The proof
 * comes back with the verdict, so the page can show the path it took.
 */
async function verdictOn(
  proofs: PublicClient,
  l2: PublicClient,
  name: WandName,
  key: Address,
): Promise<Verdict> {
  const query = { registry: name.registry, labelId: name.labelId, account: key };
  let built: Awaited<ReturnType<typeof buildHeaderEvidence>>;
  try {
    built = await buildHeaderEvidence(proofs, l2, query);
  } catch (error) {
    return { kind: "unknown", reason: reasonOf(error).reason };
  }
  const l1Block = Number(built.l1Block);
  const trail = trailOf(built);
  try {
    const { roleBitmap, maxAge, maxLag } = name;
    await l2.readContract({
      address: DEPLOYMENT.verifier,
      abi: verifierAbi,
      functionName: "verify",
      args: [{ ...query, roleBitmap, maxAge, maxLag }, built.evidence],
      blockNumber: built.l2Block,
    });
    return { kind: "accepts", l1Block, trail };
  } catch (error) {
    const { reverted, reason } = reasonOf(error);
    return reverted ? { kind: "refuses", l1Block, reason, trail } : { kind: "unknown", reason };
  }
}

async function readChain(
  proofs: PublicClient,
  l2: L2,
  name: WandName,
  key: Address,
): Promise<ChainState> {
  const c = client(l2.chain, l2.url);
  const [held, latest, usdc, verdict] = await Promise.allSettled([
    readHeldBlock(c),
    c.readContract({ address: DEPLOYMENT.oracle, abi: oracleAbi, functionName: "latest" }),
    l2.usdc
      ? c.readContract({
          address: l2.usdc,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [name.wallet],
        })
      : Promise.reject(new Error("no USDC here")),
    verdictOn(proofs, c, name, key),
  ]);
  return {
    id: l2.chain.id,
    name: l2.chain.name,
    explorer: l2.explorer,
    wallet: name.wallet,
    usdc: usdc.status === "fulfilled" ? formatUnits(usdc.value, 6) : undefined,
    held:
      held.status === "fulfilled"
        ? { block: Number(held.value.number), timestamp: Number(held.value.timestamp) }
        : undefined,
    checkpoint:
      latest.status === "fulfilled"
        ? { block: Number(latest.value[0]), timestamp: Number(latest.value[2]) }
        : undefined,
    verdict:
      verdict.status === "fulfilled"
        ? verdict.value
        : { kind: "unknown", reason: reasonOf(verdict.reason).reason },
  };
}

/** Reads the name on Ethereum and the wallet on each L2, all at once. */
export async function readWandState({ name: nameKey, key }: WandQuery): Promise<WandState> {
  const name = NAMES[nameKey];
  const l1 = ethereumNode();
  const proofs = proofNode();
  const [ethereum, ...chains] = await Promise.all([
    readEthereum(l1, name, key).catch((error: unknown) => ({ error: reasonOf(error).reason })),
    ...L2S.map((l2) => readChain(proofs, l2, name, key)),
  ]);
  return {
    readAt: Math.floor(Date.now() / 1000),
    nameKey,
    name: name.name,
    wallet: name.wallet,
    key,
    role: "SET_RESOLVER",
    roleBitmap: toHex(name.roleBitmap),
    maxAge: Number(name.maxAge),
    ethereum,
    chains: chains as ChainState[],
  };
}

/** How many name and key pairs are kept at once. Visitors mostly ask about the presets. */
const KEPT = 24;
const cache = new Map<string, { at: number; state: Promise<WandState> }>();

/**
 * The wand's state for one name and key, read at most once per `maxAgeMs` however many pages
 * ask, so visitors share one set of RPC calls. A failed read is not kept.
 */
export function currentWandState(query: WandQuery, maxAgeMs = 8000): Promise<WandState> {
  const id = queryId(query);
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at <= maxAgeMs) return hit.state;
  const state = readWandState(query);
  cache.delete(id);
  cache.set(id, { at: Date.now(), state });
  for (const old of cache.keys()) {
    if (cache.size <= KEPT) break;
    cache.delete(old);
  }
  state.catch(() => {
    if (cache.get(id)?.state === state) cache.delete(id);
  });
  return state;
}
