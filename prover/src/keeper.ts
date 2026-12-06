import type { Address, Hex, PublicClient, WalletClient } from "viem";
import { oracleAbi } from "./abi";
import { DEPLOYMENT } from "./chains";
import { readHeldBlock } from "./evidence";
import { fetchHeader } from "./header";

export type CheckpointResult = {
  /** The Ethereum block the L2 held. */
  l1Block: bigint;
  /** The checkpoint transaction, or null if the block was already recorded. */
  txHash: Hex | null;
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

/**
 * Records the Ethereum block `l2` holds right now in its oracle, unless it is already there. The
 * header is checked against both the Ethereum node and the L2 before anything is sent.
 */
export async function checkpointOnce(
  l1: PublicClient,
  l2: PublicClient,
  wallet: WalletClient,
  oracle: Address = DEPLOYMENT.oracle,
): Promise<CheckpointResult> {
  const held = await readHeldBlock(l2);
  if (await isCheckpointed(l2, held.number, oracle)) return { l1Block: held.number, txHash: null };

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
  const txHash = await wallet.writeContract(request);
  const receipt = await l2.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`checkpoint ${txHash} reverted`);
  return { l1Block: held.number, txHash };
}

/**
 * Checkpoints every `intervalMs` until `signal` aborts. A failed round is reported and retried
 * on the next one: the L2 often moves to a newer Ethereum block between reading and sending.
 */
export async function runKeeper(options: {
  l1: PublicClient;
  l2: PublicClient;
  wallet: WalletClient;
  intervalMs: number;
  signal?: AbortSignal;
  onRound?: (result: CheckpointResult | Error) => void;
}) {
  const { l1, l2, wallet, intervalMs, signal, onRound } = options;
  while (!signal?.aborted) {
    try {
      onRound?.(await checkpointOnce(l1, l2, wallet));
    } catch (error) {
      onRound?.(error instanceof Error ? error : new Error(String(error)));
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}
