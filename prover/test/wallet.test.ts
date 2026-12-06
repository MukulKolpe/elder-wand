import { describe, expect, test } from "bun:test";
import {
  type Address,
  type Hex,
  hashTypedData,
  keccak256,
  parseSignature,
  recoverAddress,
  toHex,
  zeroAddress,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, optimismSepolia } from "viem/chains";
import agentJson from "../../contracts/deployments/agent.json";
import walletJson from "../../contracts/deployments/agent-wallet.json";
import { AGENT, BASE_SEPOLIA_USDC } from "../src/chains";
import {
  decodeWandSignature,
  encodeWandSignature,
  signForWallet,
  toWandSigner,
  wandMessageDigest,
} from "../src/wallet";

const hash = keccak256(toHex("elder wand live check"));
const master = privateKeyToAccount(keccak256(toHex("elder-wand test master")));
const evidence: Hex = "0xe71dece0";
const options = {
  wallet: AGENT.wallet,
  chainId: baseSepolia.id,
  master,
  evidence: async () => evidence,
};

test("the agent constants match the recorded name and wallet", () => {
  expect(agentJson.agentName).toBe(AGENT.name);
  expect(agentJson.registry).toBe(AGENT.registry);
  expect(BigInt(agentJson.agentLabelId)).toBe(AGENT.labelId);
  expect(BigInt(agentJson.roleBitmap)).toBe(AGENT.roleBitmap);
  expect(walletJson.wallet).toBe(AGENT.wallet);
  expect(BigInt(walletJson.maxAge)).toBe(AGENT.maxAge);
  expect(BigInt(walletJson.maxLag)).toBe(AGENT.maxLag);
});

describe("wandMessageDigest", () => {
  // Read from the deployed wallet with `messageDigest(hash)` on each chain.
  test("matches the wallet on Base Sepolia", () => {
    expect(wandMessageDigest(baseSepolia.id, AGENT.wallet, hash)).toBe(
      "0x3ebd1b9108144fe76d72394643da87b293b1c3becac04ac231dd199e8af4c675",
    );
  });

  test("matches the wallet on OP Sepolia", () => {
    expect(wandMessageDigest(optimismSepolia.id, AGENT.wallet, hash)).toBe(
      "0xa0dd491c3693d9182d4a219f36aa8aeceaccd18862128cb5ee47e886e1d50b48",
    );
  });

  test("differs for another wallet", () => {
    expect(wandMessageDigest(baseSepolia.id, zeroAddress, hash)).not.toBe(
      wandMessageDigest(baseSepolia.id, AGENT.wallet, hash),
    );
  });
});

describe("signForWallet", () => {
  test("signs the wallet's digest with the master and attaches the evidence", async () => {
    const signature = decodeWandSignature(await signForWallet(options, hash));
    expect(signature.master).toBe(master.address);
    expect(signature.evidence).toBe(evidence);

    const digest = wandMessageDigest(baseSepolia.id, AGENT.wallet, hash);
    expect(await recoverAddress({ hash: digest, signature: signature.ecdsa })).toBe(master.address);
  });

  test("produces the 65-byte, low-s form the wallet accepts", async () => {
    const { ecdsa } = decodeWandSignature(await signForWallet(options, hash));
    expect((ecdsa.length - 2) / 2).toBe(65);
    const { s, v } = parseSignature(ecdsa);
    const halfOrder = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0n;
    expect(BigInt(s) <= halfOrder).toBe(true);
    expect([27n, 28n]).toContain(v ?? 0n);
  });

  test("round-trips through the encoding", () => {
    const parts = { master: master.address, ecdsa: "0x1234" as Hex, evidence };
    expect(decodeWandSignature(encodeWandSignature(parts))).toEqual(parts);
  });
});

describe("toWandSigner", () => {
  const authorization = {
    domain: {
      name: "USDC",
      version: "2",
      chainId: baseSepolia.id,
      verifyingContract: BASE_SEPOLIA_USDC,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: {
      from: AGENT.wallet,
      to: agentJson.owner as Address,
      value: 10_000n,
      validAfter: 0n,
      validBefore: 1_900_000_000n,
      nonce: keccak256(toHex("nonce")),
    },
  } as const;

  test("has the wallet's address, not the key's", () => {
    expect(toWandSigner(options).address).toBe(AGENT.wallet);
  });

  test("signs EIP-712 data as the wallet's isValidSignature expects", async () => {
    const signed = await toWandSigner(options).signTypedData(authorization);
    expect(signed).toBe(await signForWallet(options, hashTypedData(authorization)));
  });
});
