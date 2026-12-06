import type { Address } from "viem";
import { baseSepolia, optimismSepolia, sepolia } from "viem/chains";

/**
 * Elder Wand's contracts. They were deployed through the CREATE2 deployer with one salt, so each
 * has the same address on every chain listed in `L2_CHAINS`. Matches `contracts/deployments/`.
 */
export const DEPLOYMENT = {
  oracle: "0xD176Db95C8572CCB72719f81B24916E74Dfc59C1",
  verifier: "0xAe8b35bB517A63e4DE31D137f003ac2Dd663933E",
  factory: "0x0e4e763d7CE861A0063aED82488E838f438Ea8bd",
} as const satisfies Record<string, Address>;

/** The chain whose ENSv2 names the wallets obey. */
export const L1_CHAIN = sepolia;

/** The L2s the contracts are deployed to. */
export const L2_CHAINS = [baseSepolia, optimismSepolia] as const;

/** Where `L1Block` lives on every OP Stack chain. */
export const L1_BLOCK: Address = "0x4200000000000000000000000000000000000015";

/** ENSv2's .eth registry on Sepolia. */
export const ETH_REGISTRY: Address = "0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4";

/** A name in the agent registry, and the wallet that obeys whoever holds its wand role. */
export type WandName = {
  name: string;
  label: string;
  registry: Address;
  labelId: bigint;
  roleBitmap: bigint;
  maxAge: bigint;
  maxLag: bigint;
  wallet: Address;
};

/**
 * `agent.elderwand.eth` and the wallet that obeys it. Whoever holds `SET_RESOLVER` on the name
 * holds the wand. Matches `contracts/deployments/agent.json` and `agent-wallet.json`.
 */
export const AGENT = {
  name: "agent.elderwand.eth",
  label: "agent",
  registry: "0xe57152dd39038d55f045edf6769FE1ab75244764",
  labelId: 0x314c1dfbbccab41a44cf9fefc21e632eb8e01bc0346d4414114d4c3dd0e9fdf1n,
  roleBitmap: 1n << 24n,
  maxAge: 3600n,
  maxLag: 120n,
  wallet: "0x326AA7cbE29c05F2F748d61C0C06969151e68B1f",
} as const satisfies WandName;

/**
 * `apprentice.elderwand.eth`, which the owner of `elderwand.eth` hands out one term at a time.
 * Whoever holds `SET_RESOLVER` on it during a term is its wallet's master, so every apprentice
 * inherits the same wallet. Matches `contracts/deployments/apprentice-wallet.json`.
 */
export const APPRENTICE = {
  name: "apprentice.elderwand.eth",
  label: "apprentice",
  registry: AGENT.registry,
  labelId: 0xb148c7932e7a642cd78ac70b216a2c01a45c86554ff5c3fb44a7c399b72a134fn,
  roleBitmap: AGENT.roleBitmap,
  maxAge: 3600n,
  maxLag: 120n,
  wallet: "0xEDa9399b3f2E798d484CB41244E0D00187Ef7546",
} as const satisfies WandName;

/** Circle's USDC on Base Sepolia, EIP-712 name "USDC", version "2". */
export const BASE_SEPOLIA_USDC: Address = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

/**
 * An Ethereum Sepolia RPC that serves `eth_getProof` for blocks behind the head. The L2s trail
 * Sepolia by up to about 25 blocks, and some public nodes only prove the head block.
 */
export const DEFAULT_PROOF_RPC = "https://sepolia.gateway.tenderly.co";
