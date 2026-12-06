import {
  type Address,
  encodeAbiParameters,
  getAddress,
  type Hex,
  hexToBigInt,
  keccak256,
  numberToHex,
} from "viem";

/**
 * Where ENSv2's `PermissionedRegistry` keeps roles and names in storage. Mirrors
 * `contracts/src/ens/EnsSlots.sol`; see `docs/ens-storage.md`.
 */

/** `mapping(uint256 resource => mapping(address account => uint256 roleBitmap))`. */
export const ROLES_SLOT = 2n;
/** `mapping(uint256 storageId => Entry)`, two slots per entry. */
export const ENTRIES_SLOT = 264n;

/** Registry roles. Each admin role is the base role shifted left by 128. */
export const REGISTRY_ROLES = {
  REGISTRAR: 1n << 0n,
  REGISTER_RESERVED: 1n << 4n,
  SET_PARENT: 1n << 8n,
  UNREGISTER: 1n << 12n,
  RENEW: 1n << 16n,
  SET_SUBREGISTRY: 1n << 20n,
  SET_RESOLVER: 1n << 24n,
  SET_URI: 1n << 36n,
  CAN_NAME: 1n << 120n,
  UPGRADE: 1n << 124n,
} as const;

/** The admin twin of a base role. */
export const adminOf = (role: bigint): bigint => role << 128n;

const UINT32 = (1n << 32n) - 1n;
const UINT64 = (1n << 64n) - 1n;
const UINT160 = (1n << 160n) - 1n;

/** A name's id with its 32 version bits cleared. Entries are stored under this key. */
export function storageId(anyId: bigint): bigint {
  return anyId ^ (anyId & UINT32);
}

/** The access-control resource of a name at access-control version `version`. */
export function resource(anyId: bigint, version: number): bigint {
  return storageId(anyId) ^ BigInt(version);
}

/** The slot of `_roles[nameResource][account]`. */
export function roleSlot(nameResource: bigint, account: Address): Hex {
  const inner = keccak256(
    encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }], [nameResource, ROLES_SLOT]),
  );
  return keccak256(
    encodeAbiParameters([{ type: "address" }, { type: "bytes32" }], [account, inner]),
  );
}

/** The first slot of a name's entry: `eacVersionId`, `tokenVersionId`, `subregistry`. */
export function entrySlot(anyId: bigint): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }],
      [storageId(anyId), ENTRIES_SLOT],
    ),
  );
}

/** The second slot of a name's entry: `expiry`, `resolver`. */
export function expirySlot(anyId: bigint): Hex {
  return numberToHex(hexToBigInt(entrySlot(anyId)) + 1n, { size: 32 });
}

/** Unpacks the first entry slot. */
export function decodeEntry(word: bigint) {
  return {
    eacVersionId: Number(word & UINT32),
    tokenVersionId: Number((word >> 32n) & UINT32),
    subregistry: toAddress(word >> 64n),
  };
}

/** Unpacks the second entry slot. The name is expired from `expiry` on. */
export function decodeExpiry(word: bigint) {
  return { expiry: word & UINT64, resolver: toAddress(word >> 64n) };
}

function toAddress(value: bigint): Address {
  return getAddress(numberToHex(value & UINT160, { size: 20 }));
}
