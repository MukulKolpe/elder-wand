import {
  type Address,
  type Hex,
  keccak256,
  type PublicClient,
  parseAbi,
  toHex,
  type WalletClient,
  zeroAddress,
} from "viem";

/** The parts of an ENSv2 `PermissionedRegistry` the showcase reads and writes. */
export const registryAbi = parseAbi([
  "function register(string label, address owner, address registry, address resolver, uint256 roleBitmap, uint64 expiry) returns (uint256 tokenId)",
  "function unregister(uint256 anyId)",
  "function grantRoles(uint256 anyId, uint256 roleBitmap, address account) returns (bool)",
  "function revokeRoles(uint256 anyId, uint256 roleBitmap, address account) returns (bool)",
  "function roles(uint256 anyId, address account) view returns (uint256)",
  "function getExpiry(uint256 anyId) view returns (uint64)",
  "error LabelAlreadyRegistered(string label)",
  "error LabelExpired(uint256 tokenId)",
  "error CannotSetPastExpiry(uint64 expiry)",
  "error EACUnauthorizedAccountRoles(uint256 resource, uint256 roleBitmap, address account)",
]);

/** A label's id in an ENSv2 registry: its labelhash as a number. */
export function labelIdOf(label: string): bigint {
  return BigInt(keccak256(toHex(label)));
}

/** A transaction that landed on Ethereum. */
export type Landed = { txHash: Hex; block: bigint; timestamp: bigint };

/** Who writes to a registry: its address, a node to read from, and a key with roles in it. */
export type RegistryWriter = { l1: PublicClient; owner: WalletClient; registry: Address };

async function send(
  { l1, owner, registry }: RegistryWriter,
  call: { functionName: string; args: readonly unknown[] },
): Promise<Landed> {
  // Simulating first surfaces the registry's error before any gas is spent.
  const { request } = await l1.simulateContract({
    account: owner.account,
    address: registry,
    abi: registryAbi,
    ...call,
  } as Parameters<PublicClient["simulateContract"]>[0]);
  const txHash = await owner.writeContract(request as Parameters<WalletClient["writeContract"]>[0]);
  const receipt = await l1.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== "success") throw new Error(`${txHash} reverted`);
  const { timestamp } = await l1.getBlock({ blockNumber: receipt.blockNumber });
  return { txHash, block: receipt.blockNumber, timestamp };
}

/**
 * What a hire has to do at time `now`: end a term that is still running, since a registered name
 * cannot be registered again, then register the next one to end `term` seconds later.
 */
export function planHire(now: bigint, currentExpiry: bigint, term: bigint) {
  return { endCurrentTerm: currentExpiry > now, expiry: now + term };
}

export type Hire = {
  label: string;
  /** The key that will hold the wand for the term. */
  apprentice: Address;
  /** The roles it gets, and nothing else: it can neither renew the name nor pass it on. */
  roleBitmap: bigint;
  /** Seconds from now until the name expires. */
  term: bigint;
};

/**
 * Makes `apprentice` the owner of `label` for one term, holding only `roleBitmap`. The owner key
 * needs `REGISTRAR` and `UNREGISTER` on the registry's root. When the term ends, the name lapses
 * and the roles with it, and the next registration starts from a new access-control version.
 */
export async function hire(writer: RegistryWriter, { label, apprentice, roleBitmap, term }: Hire) {
  const id = labelIdOf(label);
  const [{ timestamp: now }, currentExpiry] = await Promise.all([
    writer.l1.getBlock(),
    writer.l1.readContract({
      address: writer.registry,
      abi: registryAbi,
      functionName: "getExpiry",
      args: [id],
    }),
  ]);
  const plan = planHire(now, currentExpiry, term);
  const ended = plan.endCurrentTerm
    ? await send(writer, { functionName: "unregister", args: [id] })
    : null;
  const registered = await send(writer, {
    functionName: "register",
    args: [label, apprentice, zeroAddress, zeroAddress, roleBitmap, plan.expiry],
  });
  return { ...registered, expiry: plan.expiry, ended };
}

/** Takes `roleBitmap` on `labelId` away from `account`. The owner key needs its admin roles. */
export function revokeRoles(
  writer: RegistryWriter,
  { labelId, roleBitmap, account }: { labelId: bigint; roleBitmap: bigint; account: Address },
) {
  return send(writer, { functionName: "revokeRoles", args: [labelId, roleBitmap, account] });
}

/** Gives `roleBitmap` on `labelId` to `account`. The owner key needs its admin roles. */
export function grantRoles(
  writer: RegistryWriter,
  { labelId, roleBitmap, account }: { labelId: bigint; roleBitmap: bigint; account: Address },
) {
  return send(writer, { functionName: "grantRoles", args: [labelId, roleBitmap, account] });
}
