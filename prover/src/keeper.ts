import { type Address, type Hex, type PublicClient, type WalletClient, zeroHash } from "viem";
import { oracleAbi, verifierAbi } from "./abi";
import { DEPLOYMENT } from "./chains";
import { readHeldBlock } from "./evidence";
import { fetchHeader } from "./header";

export type CheckpointResult = {
  /** The Ethereum block the L2 held. */
  l1Block: bigint;
  /** The checkpoint transaction, or null if the block was already recorded. */
  txHash: Hex | null;
  /** One entry per registry asked for: the caching transaction, or null if already cached. */
  cachedRoots: { registry: Address; txHash: Hex | null }[];
};

export type KeeperOptions = {
  /** Registries whose storage roots to cache at each checkpoint, so evidence can be smaller. */
  registries?: readonly Address[];
  oracle?: Address;
  verifier?: Address;
};

/** True if the oracle on `l2` has recorded Ethereum block `number`. */
export async function isCheckpointed(
  l2: PublicClient,
  number: bigint,
  oracle: Address = DEPLOYMENT.oracle,
) {
  // `stateRootAt` reverts with `UnknownBlock` for a block that was never recorded.
  try {
    await l2.readContract({
      address: oracle,
      abi: oracleAbi,
      functionName: "stateRootAt",
      args: [number],
    });
    return true;
  } catch {
    return false;
  }
}

async function send(
  l2: PublicClient,
  wallet: WalletClient,
  request: Parameters<WalletClient["writeContract"]>[0],
) {
  const txHash = await wallet.writeContract(request);
  const receipt = await l2.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`${txHash} reverted`);
  return txHash;
}

/**
 * Caches `registry`'s storage root at checkpointed block `l1Block` in the verifier, proved from
 * Ethereum's state root. Evidence for names in that registry can then leave out the account
 * proof. Returns null if the root is already cached.
 */
export async function cacheStorageRoot(
  l1: PublicClient,
  l2: PublicClient,
  wallet: WalletClient,
  registry: Address,
  l1Block: bigint,
  verifier: Address = DEPLOYMENT.verifier,
): Promise<Hex | null> {
  const cached = await l2.readContract({
    address: verifier,
    abi: verifierAbi,
    functionName: "storageRootAt",
    args: [registry, l1Block],
  });
  if (cached !== zeroHash) return null;

  const { accountProof } = await l1.getProof({
    address: registry,
    storageKeys: [],
    blockNumber: l1Block,
  });
  const { request } = await l2.simulateContract({
    account: wallet.account,
    address: verifier,
    abi: verifierAbi,
    functionName: "cacheStorageRoot",
    args: [registry, l1Block, accountProof],
  });
  return send(l2, wallet, request);
}

/**
 * Records the Ethereum block `l2` holds right now in its oracle, unless it is already there, then
 * caches the storage roots of `registries` at that block. The header is checked against both the
 * Ethereum node and the L2 before anything is sent.
 */
export async function checkpointOnce(
  l1: PublicClient,
  l2: PublicClient,
  wallet: WalletClient,
  {
    registries = [],
    oracle = DEPLOYMENT.oracle,
    verifier = DEPLOYMENT.verifier,
  }: KeeperOptions = {},
): Promise<CheckpointResult> {
  const held = await readHeldBlock(l2);
  let txHash: Hex | null = null;

  if (!(await isCheckpointed(l2, held.number, oracle))) {
    const { header, hash } = await fetchHeader(l1, held.number);
    if (hash.toLowerCase() !== held.hash.toLowerCase()) {
      throw new Error(`the L2 holds ${held.hash} for block ${held.number}, Ethereum says ${hash}`);
    }
    // Simulating first catches an L2 that has already moved on, before any gas is spent.
    const { request } = await l2.simulateContract({
      account: wallet.account,
      address: oracle,
      abi: oracleAbi,
      functionName: "checkpoint",
      args: [header],
    });
    txHash = await send(l2, wallet, request);
  }

  const cachedRoots = [];
  for (const registry of registries) {
    const rootTx = await cacheStorageRoot(l1, l2, wallet, registry, held.number, verifier);
    cachedRoots.push({ registry, txHash: rootTx });
  }
  return { l1Block: held.number, txHash, cachedRoots };
}

/**
 * Checkpoints every `intervalMs` until `signal` aborts. A failed round is reported and retried
 * on the next one: the L2 often moves to a newer Ethereum block between reading and sending.
 */
export async function runKeeper(
  options: KeeperOptions & {
    l1: PublicClient;
    l2: PublicClient;
    wallet: WalletClient;
    intervalMs: number;
    signal?: AbortSignal;
    onRound?: (result: CheckpointResult | Error) => void;
  },
) {
  const { l1, l2, wallet, intervalMs, signal, onRound, ...keeperOptions } = options;
  while (!signal?.aborted) {
    try {
      onRound?.(await checkpointOnce(l1, l2, wallet, keeperOptions));
    } catch (error) {
      onRound?.(error instanceof Error ? error : new Error(String(error)));
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
