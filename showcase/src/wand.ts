import {
  BASE_SEPOLIA_USDC,
  checkpointEvidenceSource,
  DEPLOYMENT,
  type HashSigner,
  type LatestEvidence,
  toWandSigner,
  verifierAbi,
  type WandName,
} from "@elder-wand/prover";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import {
  type Address,
  BaseError,
  ContractFunctionRevertedError,
  erc20Abi,
  formatUnits,
  type Hex,
  type PublicClient,
} from "viem";
import { baseSepolia } from "viem/chains";
import { NETWORK } from "./server";

export type EvidenceSource = () => Promise<LatestEvidence>;

/** Why a contract refused, from its revert. */
export function reasonOf(error: unknown): string {
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data) {
      return `${revert.data.errorName}(${(revert.data.args ?? []).join(", ")})`;
    }
    return error.details || error.shortMessage;
  }
  return error instanceof Error ? error.message : String(error);
}

/** Evidence that `master` holds `name`'s wand, from the newest checkpoint in `l2`'s oracle. */
export function wandEvidence(
  l1: PublicClient,
  l2: PublicClient,
  name: WandName,
  master: Address,
): EvidenceSource {
  return checkpointEvidenceSource(l1, l2, {
    registry: name.registry,
    labelId: name.labelId,
    account: master,
  });
}

export type Verdict = { obeys: true } | { obeys: false; reason: string };

/** Asks the verifier on `l2` whether `evidence` shows `master` holding `name`'s wand. */
export async function verdictOf(
  l2: PublicClient,
  name: WandName,
  master: Address,
  evidence: Hex,
): Promise<Verdict> {
  const { registry, labelId, roleBitmap, maxAge, maxLag } = name;
  try {
    await l2.readContract({
      address: DEPLOYMENT.verifier,
      abi: verifierAbi,
      functionName: "verify",
      args: [{ registry, labelId, account: master, roleBitmap, maxAge, maxLag }, evidence],
    });
    return { obeys: true };
  } catch (error) {
    return { obeys: false, reason: reasonOf(error) };
  }
}

/**
 * Builds evidence from the newest checkpoint and asks the verifier about it, so a refusal shows
 * up with its reason rather than as a failed payment.
 */
export async function checkTheWand(
  l2: PublicClient,
  name: WandName,
  master: Address,
  evidence: EvidenceSource,
) {
  const built = await evidence();
  return {
    l1Block: built.l1Block,
    age: BigInt(Math.floor(Date.now() / 1000)) - built.l1Timestamp,
    evidenceBytes: (built.evidence.length - 2) / 2,
    cachedRoot: built.cachedRoot,
    ...(await verdictOf(l2, name, master, built.evidence)),
  };
}

/** A wallet's USDC on Base Sepolia, written out. */
export async function usdcOf(l2: PublicClient, wallet: Address) {
  const balance = await l2.readContract({
    address: BASE_SEPOLIA_USDC,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [wallet],
  });
  return { balance, text: `${formatUnits(balance, 6)} USDC` };
}

/**
 * A fetch that pays x402 requests from `name`'s wallet on Base Sepolia. `master` signs, and
 * `evidence` supplies the proof that it holds the wand.
 */
export function payingFetch(
  name: WandName,
  master: HashSigner,
  evidence: () => Promise<Hex>,
  baseFetch: typeof fetch = fetch,
) {
  const signer = toWandSigner({ wallet: name.wallet, chainId: baseSepolia.id, master, evidence });
  return wrapFetchWithPayment(
    baseFetch,
    new x402Client().register(NETWORK, new ExactEvmScheme(signer)),
  );
}
