import { type BuiltEvidence, evidenceParameters } from "@elder-wand/prover";
import { decodeAbiParameters, fromRlp, type Hex, keccak256, toHex } from "viem";
import type { ProofNode, ProofTrail } from "./state";

/**
 * What a Merkle-Patricia trie node is, read from its RLP. A branch has 17 items. A leaf and an
 * extension have two, and the first nibble of the path says which: 2 or 3 for a leaf, 0 or 1 for
 * an extension.
 */
export function nodeKind(node: Hex): ProofNode["kind"] {
  const items = fromRlp(node, "hex");
  if (items.length === 17) return "branch";
  const path = items[0];
  if (items.length !== 2 || typeof path !== "string" || path.length < 4) {
    throw new Error(`not a trie node: ${node.slice(0, 18)}…`);
  }
  return Number.parseInt(path.charAt(2), 16) >= 2 ? "leaf" : "extension";
}

export function nodesOf(proof: readonly Hex[]): ProofNode[] {
  return proof.map((node) => ({ hash: keccak256(node), kind: nodeKind(node) }));
}

/**
 * The path a header evidence takes from the block the L2 holds to the key's roles. The block hash
 * is the header's keccak, which `L1Block` holds; the state root is the header's fourth field.
 */
export function trailOf(built: BuiltEvidence): ProofTrail {
  const [{ header }] = decodeAbiParameters(evidenceParameters, built.evidence);
  const stateRoot = fromRlp(header, "hex")[3];
  if (typeof stateRoot !== "string") throw new Error("the header has no state root");
  return {
    blockHash: keccak256(header),
    stateRoot,
    account: nodesOf(built.proof.accountProof),
    storageRoot: built.storageRoot,
    role: nodesOf(built.proof.roleProof),
    roles: toHex(built.roles),
    expiry: Number(built.expiry),
  };
}
