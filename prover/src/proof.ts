import { type Address, type Hex, hexToBigInt, type PublicClient } from "viem";
import { decodeEntry, decodeExpiry, entrySlot, expirySlot, resource, roleSlot } from "./slots";

/** The four Merkle proofs `EnsRoleProof` reads, in the order its `Proof` struct holds them. */
export type RoleProof = {
  accountProof: readonly Hex[];
  entryProof: readonly Hex[];
  expiryProof: readonly Hex[];
  roleProof: readonly Hex[];
};

export type RoleQuery = {
  /** The ENSv2 registry that holds the name. */
  registry: Address;
  /** The name's labelhash, token id or resource in that registry. */
  labelId: bigint;
  /** The account whose roles are proved. */
  account: Address;
  /** The Ethereum block to prove against. */
  blockNumber: bigint;
};

/** What the proofs show, alongside the proofs themselves. */
export type ProvedRoles = {
  roles: bigint;
  expiry: bigint;
  resource: bigint;
  storageRoot: Hex;
  proof: RoleProof;
};

/**
 * Fetches the proofs of an account's roles on an ENSv2 name at one Ethereum block. The role slot
 * depends on the name's access-control version, so the entry is read first.
 */
export async function fetchRoleProof(client: PublicClient, query: RoleQuery): Promise<ProvedRoles> {
  const { registry, labelId, account, blockNumber } = query;
  const entry = entrySlot(labelId);
  const expiry = expirySlot(labelId);

  const entryWord = hexToBigInt(
    (await client.getStorageAt({ address: registry, slot: entry, blockNumber })) ?? "0x0",
  );
  const nameResource = resource(labelId, decodeEntry(entryWord).eacVersionId);
  const role = roleSlot(nameResource, account);

  const result = await client.getProof({
    address: registry,
    storageKeys: [entry, expiry, role],
    blockNumber,
  });
  const [entryProof, expiryProof, roleProof] = result.storageProof;
  if (!entryProof || !expiryProof || !roleProof) {
    throw new Error(`node returned ${result.storageProof.length} storage proofs, expected 3`);
  }
  if (entryProof.value !== entryWord) {
    throw new Error(`node disagrees with itself about the entry of ${labelId} at ${blockNumber}`);
  }

  return {
    roles: roleProof.value,
    expiry: decodeExpiry(expiryProof.value).expiry,
    resource: nameResource,
    storageRoot: result.storageHash,
    proof: {
      accountProof: result.accountProof,
      entryProof: entryProof.proof,
      expiryProof: expiryProof.proof,
      roleProof: roleProof.proof,
    },
  };
}
