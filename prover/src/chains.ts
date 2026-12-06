import type { Address } from "viem";
import { baseSepolia, optimismSepolia, sepolia } from "viem/chains";

/**
 * Elder Wand's contracts. They were deployed through the CREATE2 deployer with one salt, so each
 * has the same address on every chain listed in `L2_CHAINS`. Matches `contracts/deployments/`.
 */
export const DEPLOYMENT = {
  oracle: "0xD176Db95C8572CCB72719f81B24916E74Dfc59C1",
  verifier: "0x84066725442256706E544A02555974540CC151B2",
  factory: "0x67a7e3024F47B2a98c6A3B0762622E21a1523e2d",
} as const satisfies Record<string, Address>;

/** The chain whose ENSv2 names the wallets obey. */
export const L1_CHAIN = sepolia;

/** The L2s the contracts are deployed to. */
export const L2_CHAINS = [baseSepolia, optimismSepolia] as const;

/** Where `L1Block` lives on every OP Stack chain. */
export const L1_BLOCK: Address = "0x4200000000000000000000000000000000000015";

/** ENSv2's .eth registry on Sepolia. */
export const ETH_REGISTRY: Address = "0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4";

/** Circle's USDC on Base Sepolia, EIP-712 name "USDC", version "2". */
export const BASE_SEPOLIA_USDC: Address = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

/**
 * An Ethereum Sepolia RPC that serves `eth_getProof` for blocks behind the head. The L2s trail
 * Sepolia by up to about 25 blocks, and some public nodes only prove the head block.
 */
export const DEFAULT_PROOF_RPC = "https://sepolia.gateway.tenderly.co";
