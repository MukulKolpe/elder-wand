import { type Address, encodeAbiParameters, type Hex, type PublicClient } from "viem";
import { l1BlockAbi } from "./abi";
import { L1_BLOCK } from "./chains";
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

/**
 * Evidence from an Ethereum block already checkpointed in the L2's oracle. It stays valid for as
 * long as the caller's `maxAge` allows.
 */
export async function buildCheckpointEvidence(
  l1: PublicClient,
  query: NameAndAccount & { l1Block: bigint },
): Promise<BuiltEvidence> {
  const proved = await fetchRoleProof(l1, { ...query, blockNumber: query.l1Block });
  return {
    ...proved,
    l1Block: query.l1Block,
    evidence: encodeEvidence({ l1Block: query.l1Block, header: "0x", proof: proved.proof }),
  };
}
