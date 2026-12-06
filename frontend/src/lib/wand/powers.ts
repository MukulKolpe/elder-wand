import { AGENT, adminOf, REGISTRY_ROLES, registryAbi } from "@elder-wand/prover";
import type { Address } from "viem";

/** What an account may do from the owner console. */
export type Powers = {
  account: Address;
  /** Give or take back the wand on `agent.elderwand.eth`. */
  grant: boolean;
  /** Hire a key as `apprentice.elderwand.eth` for a term. */
  hire: boolean;
};

const WAND_ADMIN = adminOf(REGISTRY_ROLES.SET_RESOLVER);
const HIRING = REGISTRY_ROLES.REGISTRAR | REGISTRY_ROLES.UNREGISTER;

/**
 * Powers from an account's roles on the agent's name and on the registry's root. Granting the
 * wand needs its admin role on either; hiring needs `REGISTRAR` and `UNREGISTER` on the root.
 */
export function powersFrom(nameRoles: bigint, rootRoles: bigint) {
  return {
    grant: ((nameRoles | rootRoles) & WAND_ADMIN) === WAND_ADMIN,
    hire: (rootRoles & HIRING) === HIRING,
  };
}

/** Reads the account's roles from the agent registry on Sepolia. Root roles sit under id 0. */
export async function powersOf(account: Address): Promise<Powers> {
  const { ethereumNode } = await import("./read");
  const l1 = ethereumNode();
  const roles = (id: bigint) =>
    l1.readContract({
      address: AGENT.registry,
      abi: registryAbi,
      functionName: "roles",
      args: [id, account],
    });
  const [nameRoles, rootRoles] = await Promise.all([roles(AGENT.labelId), roles(0n)]);
  return { account, ...powersFrom(nameRoles, rootRoles) };
}
