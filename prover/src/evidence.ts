import { type Address, encodeAbiParameters, type Hex, type PublicClient, zeroHash } from "viem";
import { l1BlockAbi, oracleAbi, verifierAbi } from "./abi";
import { DEPLOYMENT, L1_BLOCK } from "./chains";
import { fetchHeader } from "./header";
import { fetchRoleProof, type ProvedRoles, type RoleProof } from "./proof";

/** `IEnsRoleVerifier.Evidence`, which `verify` takes ABI-encoded. */
export const evidenceParameters = [
  {
    type: "tuple",
    components: [
      { name: "l1Block", type: "uint256" },
      { name: "header", type: "bytes" },
      {
        name: "proof",
        type: "tuple",
        components: [
          { name: "accountProof", type: "bytes[]" },
          { name: "entryProof", type: "bytes[]" },
          { name: "expiryProof", type: "bytes[]" },
          { name: "roleProof", type: "bytes[]" },
        ],
      },
    ],
  },
] as const;

export type Evidence = {
  /** The checkpointed Ethereum block. Ignored when `header` is set. */
  l1Block: bigint;
  /** The header of the block the L2 holds now, or `0x` to use a checkpoint. */
  header: Hex;
  proof: RoleProof;
};

export function encodeEvidence(evidence: Evidence): Hex {
  return encodeAbiParameters(evidenceParameters, [evidence]);
}

/** The Ethereum block an L2 holds, read at a single L2 block so the fields agree. */
export async function readHeldBlock(l2: PublicClient) {
  const blockNumber = await l2.getBlockNumber();
  const read = <F extends "number" | "hash" | "timestamp">(functionName: F) =>
    l2.readContract({ address: L1_BLOCK, abi: l1BlockAbi, functionName, blockNumber });
  const [number, hash, timestamp] = await Promise.all([
    read("number"),
    read("hash"),
    read("timestamp"),
  ]);
  return { number, hash, timestamp, l2Block: blockNumber };
}

type NameAndAccount = { registry: Address; labelId: bigint; account: Address };

export type BuiltEvidence = ProvedRoles & {
  /** The Ethereum block the proofs are for. */
  l1Block: bigint;
  /** For header evidence, the L2 block that held `l1Block`. An `eth_call` pinned to it passes. */
  l2Block?: bigint;
  evidence: Hex;
};

/**
 * Evidence from the Ethereum block the L2 holds right now, carrying that block's header. The L2
 * accepts it only while it still holds that block, often just one Ethereum slot, so pin an
 * `eth_call` to `l2Block`. Use `buildCheckpointEvidence` for transactions.
 */
export async function buildHeaderEvidence(
  l1: PublicClient,
  l2: PublicClient,
  query: NameAndAccount,
): Promise<BuiltEvidence> {
  const held = await readHeldBlock(l2);
  const { header, hash } = await fetchHeader(l1, held.number);
  if (hash.toLowerCase() !== held.hash.toLowerCase()) {
    throw new Error(`the L2 holds ${held.hash} for block ${held.number}, Ethereum says ${hash}`);
  }
  const proved = await fetchRoleProof(l1, { ...query, blockNumber: held.number });
  return {
    ...proved,
    l1Block: held.number,
    l2Block: held.l2Block,
    evidence: encodeEvidence({ l1Block: 0n, header, proof: proved.proof }),
  };
}

type Contracts = { oracle?: Address; verifier?: Address };

/** The oracle's newest checkpoint, and whether `registry`'s storage root is cached for it. */
export async function readLatestCheckpoint(
  l2: PublicClient,
  registry: Address,
  { oracle = DEPLOYMENT.oracle, verifier = DEPLOYMENT.verifier }: Contracts = {},
) {
  const [l1Block, , l1Timestamp] = await l2.readContract({
    address: oracle,
    abi: oracleAbi,
    functionName: "latest",
  });
  const root = await l2.readContract({
    address: verifier,
    abi: verifierAbi,
    functionName: "storageRootAt",
    args: [registry, l1Block],
  });
  return { l1Block, l1Timestamp, cachedRoot: root !== zeroHash };
}

export type LatestEvidence = BuiltEvidence & { l1Timestamp: bigint; cachedRoot: boolean };

/**
 * Evidence from the newest Ethereum block in the L2's oracle. Run a keeper so that block stays
 * younger than the wallet's `maxAge`. If the keeper also cached the registry's storage root for
 * that block, the evidence leaves out the account proof.
 */
export async function buildLatestCheckpointEvidence(
  l1: PublicClient,
  l2: PublicClient,
  query: NameAndAccount,
  contracts: Contracts = {},
): Promise<LatestEvidence> {
  const latest = await readLatestCheckpoint(l2, query.registry, contracts);
  return { ...(await buildCheckpointEvidence(l1, { ...query, ...latest })), ...latest };
}

/**
 * Like `buildLatestCheckpointEvidence`, but fetches the proofs once per checkpoint. Public Sepolia
 * nodes only prove blocks near the head (Tenderly's gateway about 40 blocks back), so proofs
 * fetched while a checkpoint is recent keep working after the node stops serving that block.
 */
export function checkpointEvidenceSource(
  l1: PublicClient,
  l2: PublicClient,
  query: NameAndAccount,
  contracts: Contracts = {},
): () => Promise<LatestEvidence> {
  let last: LatestEvidence | undefined;
  return async () => {
    const latest = await readLatestCheckpoint(l2, query.registry, contracts);
    if (last?.l1Block !== latest.l1Block || last.cachedRoot !== latest.cachedRoot) {
      last = { ...(await buildCheckpointEvidence(l1, { ...query, ...latest })), ...latest };
    }
    return last;
  };
}

/**
 * Evidence from an Ethereum block already checkpointed in the L2's oracle. It stays valid for as
 * long as the caller's `maxAge` allows.
 *
 * With `cachedRoot`, the account proof is left out and the verifier uses the registry's storage
 * root cached for that block. That makes the evidence about half the size, which matters when it
 * travels in an HTTP header as x402 payments do, and saves about 240k gas.
 */
export async function buildCheckpointEvidence(
  l1: PublicClient,
  query: NameAndAccount & { l1Block: bigint; cachedRoot?: boolean },
): Promise<BuiltEvidence> {
  const proved = await fetchRoleProof(l1, { ...query, blockNumber: query.l1Block });
  const proof = query.cachedRoot ? { ...proved.proof, accountProof: [] } : proved.proof;
  return {
    ...proved,
    l1Block: query.l1Block,
    evidence: encodeEvidence({ l1Block: query.l1Block, header: "0x", proof }),
  };
}
