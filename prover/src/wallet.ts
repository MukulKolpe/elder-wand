import {
  type Address,
  decodeAbiParameters,
  encodeAbiParameters,
  type Hex,
  hashTypedData,
  type TypedDataDefinition,
} from "viem";

/** A wallet's EIP-712 domain. Each wallet has its own, so a signature fits only one wallet. */
export function wandDomain(chainId: number, wallet: Address) {
  return { name: "Elder Wand", version: "1", chainId, verifyingContract: wallet } as const;
}

const wandMessageTypes = { WandMessage: [{ name: "hash", type: "bytes32" }] } as const;

/**
 * What the master signs so the wallet accepts `hash` in `isValidSignature`. Matches
 * `WandAccount.messageDigest`.
 */
export function wandMessageDigest(chainId: number, wallet: Address, hash: Hex): Hex {
  return hashTypedData({
    domain: wandDomain(chainId, wallet),
    types: wandMessageTypes,
    primaryType: "WandMessage",
    message: { hash },
  });
}

const signatureParameters = [
  { name: "master", type: "address" },
  { name: "ecdsa", type: "bytes" },
  { name: "evidence", type: "bytes" },
] as const;

/** The parts of a wallet signature. */
export type WandSignature = {
  /** The key that holds the wand. */
  master: Address;
  /** The master's signature over `wandMessageDigest`. */
  ecdsa: Hex;
  /** Proof that the master holds the wallet's roles. Not signed, so anyone may refresh it. */
  evidence: Hex;
};

/** `abi.encode(master, ecdsa, evidence)`, the signature a wallet takes. */
export function encodeWandSignature({ master, ecdsa, evidence }: WandSignature): Hex {
  return encodeAbiParameters(signatureParameters, [master, ecdsa, evidence]);
}

export function decodeWandSignature(signature: Hex): WandSignature {
  const [master, ecdsa, evidence] = decodeAbiParameters(signatureParameters, signature);
  return { master, ecdsa, evidence };
}

/** Anything that signs raw hashes, such as viem's `privateKeyToAccount`. */
export type HashSigner = {
  address: Address;
  sign(parameters: { hash: Hex }): Promise<Hex>;
};

export type WandSignerOptions = {
  wallet: Address;
  chainId: number;
  /** The key that holds the wand. */
  master: HashSigner;
  /** Called once per signature, for evidence that the master holds the wallet's roles. */
  evidence: () => Promise<Hex>;
};

/** Signs `hash` so that the wallet's `isValidSignature(hash, signature)` accepts it. */
export async function signForWallet(options: WandSignerOptions, hash: Hex): Promise<Hex> {
  const { wallet, chainId, master, evidence } = options;
  const [ecdsa, proof] = await Promise.all([
    master.sign({ hash: wandMessageDigest(chainId, wallet, hash) }),
    evidence(),
  ]);
  return encodeWandSignature({ master: master.address, ecdsa, evidence: proof });
}

/** One call a wallet makes. */
export type Call = { target: Address; value: bigint; data: Hex };

const executeTypes = {
  Execute: [
    { name: "calls", type: "Call[]" },
    { name: "nonce", type: "uint256" },
    { name: "deadline", type: "uint256" },
  ],
  Call: [
    { name: "target", type: "address" },
    { name: "value", type: "uint256" },
    { name: "data", type: "bytes" },
  ],
} as const;

/**
 * What the master signs so the wallet runs `calls` in `executeWithSignature`. Matches
 * `WandAccount.executionDigest`.
 */
export function wandExecutionDigest(
  chainId: number,
  wallet: Address,
  execution: { calls: readonly Call[]; nonce: bigint; deadline: bigint },
): Hex {
  return hashTypedData({
    domain: wandDomain(chainId, wallet),
    types: executeTypes,
    primaryType: "Execute",
    message: { ...execution, calls: [...execution.calls] },
  });
}

/**
 * Signs `calls` for `executeWithSignature` at the wallet's current `nonce`. The master needs no
 * gas: anyone may send the signature, and may refresh the evidence in it before they do.
 */
export async function signExecution(
  options: WandSignerOptions,
  execution: { calls: readonly Call[]; nonce: bigint; deadline: bigint },
): Promise<Hex> {
  const { wallet, chainId, master, evidence } = options;
  const [ecdsa, proof] = await Promise.all([
    master.sign({ hash: wandExecutionDigest(chainId, wallet, execution) }),
    evidence(),
  ]);
  return encodeWandSignature({ master: master.address, ecdsa, evidence: proof });
}

/** EIP-712 data in the loose shape signing libraries pass around. */
type LooseTypedData = {
  domain?: Record<string, unknown>;
  types: Record<string, unknown>;
  primaryType: string;
  message: Record<string, unknown>;
};

/**
 * A signer whose address is the wallet, not the key behind it. It signs EIP-712 data the way an
 * ERC-1271 contract expects, so anything that asks for `{ address, signTypedData }`, such as
 * x402's `ClientEvmSigner`, pays from the wallet with no changes.
 */
export function toWandSigner(options: WandSignerOptions) {
  return {
    address: options.wallet,
    signTypedData(typedData: LooseTypedData): Promise<Hex> {
      return signForWallet(options, hashTypedData(typedData as TypedDataDefinition));
    },
  };
}

export type WandSigner = ReturnType<typeof toWandSigner>;
