import {
  buildHeaderEvidence,
  DEPLOYMENT,
  encodeWandSignature,
  verifierAbi,
  wandAccountAbi,
} from "@elder-wand/prover";
import { type Address, getAddress, type Hex, isAddress, isHex } from "viem";
import { QueryError } from "./query";
import { NAME_KEYS, type NameKey } from "./state";

/** What `isValidSignature` returns when it accepts: ERC-1271's magic value. */
export const MAGIC: Hex = "0x1626ba7e";

/** A visitor's signature over a wallet's `WandMessage`, to be checked on one L2. */
export type SignatureCheck = {
  name: NameKey;
  chainId: number;
  /** The hash the visitor asked the wallet to sign. */
  hash: Hex;
  /** The key that signed, and so the key that must hold the wand. */
  signer: Address;
  /** The signer's EIP-712 signature over the wallet's `WandMessage(hash)`. */
  ecdsa: Hex;
};

export type SignatureVerdict = {
  chainId: number;
  accepted: boolean;
  /** What `isValidSignature` returned. */
  answer: Hex;
  /** Why it refused, from the verifier, when it did. */
  reason?: string;
  /** The Ethereum block the proof was for. */
  l1Block: number;
};

/** Reads a check from a request body, refusing anything malformed with a `QueryError`. */
export function parseSignatureCheck(body: unknown): SignatureCheck {
  const b = (body ?? {}) as Record<string, unknown>;
  const name = String(b.name);
  if (!(NAME_KEYS as readonly string[]).includes(name)) {
    throw new QueryError(`unknown name "${name}": use agent or apprentice`);
  }
  const chainId = Number(b.chainId);
  if (!Number.isInteger(chainId)) throw new QueryError("chainId must be a chain id");
  if (!isHex(b.hash) || b.hash.length !== 66) throw new QueryError("hash must be 32 bytes");
  if (typeof b.signer !== "string" || !isAddress(b.signer, { strict: false })) {
    throw new QueryError("signer must be an address");
  }
  if (!isHex(b.ecdsa) || b.ecdsa.length !== 132) throw new QueryError("ecdsa must be 65 bytes");
  return {
    name: name as NameKey,
    chainId,
    hash: b.hash,
    signer: getAddress(b.signer),
    ecdsa: b.ecdsa,
  };
}

/**
 * Asks the name's wallet on one L2 whether it accepts the signature, exactly as an x402
 * facilitator or any contract would: `isValidSignature(hash, abi.encode(signer, ecdsa, proof))`,
 * with a fresh proof from the Ethereum block that L2 holds. A free `eth_call`, nothing is sent.
 * The wallet only answers yes or no, so on a no the verifier is asked the same question for why.
 */
export async function checkSignature(check: SignatureCheck): Promise<SignatureVerdict> {
  const { client, L2S, NAMES, proofNode, reasonOf } = await import("./read");
  const l2 = L2S.find((c) => c.chain.id === check.chainId);
  if (!l2) throw new QueryError(`no wallet on chain ${check.chainId}`);
  const name = NAMES[check.name];
  const reader = client(l2.chain, l2.url);
  const query = { registry: name.registry, labelId: name.labelId, account: check.signer };
  const built = await buildHeaderEvidence(proofNode(), reader, query);
  const at = { blockNumber: built.l2Block } as const;
  const signature = encodeWandSignature({
    master: check.signer,
    ecdsa: check.ecdsa,
    evidence: built.evidence,
  });
  const answer = await reader.readContract({
    address: name.wallet,
    abi: wandAccountAbi,
    functionName: "isValidSignature",
    args: [check.hash, signature],
    ...at,
  });
  const verdict = { chainId: check.chainId, answer, l1Block: Number(built.l1Block) };
  if (answer === MAGIC) return { ...verdict, accepted: true };

  let reason = "The signature does not match the key, or was made for another wallet or chain.";
  try {
    const { roleBitmap, maxAge, maxLag } = name;
    await reader.readContract({
      address: DEPLOYMENT.verifier,
      abi: verifierAbi,
      functionName: "verify",
      args: [{ ...query, roleBitmap, maxAge, maxLag }, built.evidence],
      ...at,
    });
  } catch (error) {
    reason = reasonOf(error).reason;
  }
  return { ...verdict, accepted: false, reason };
}
