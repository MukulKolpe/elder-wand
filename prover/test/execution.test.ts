import { describe, expect, test } from "bun:test";
import { encodeFunctionData, erc20Abi, type Hex, keccak256, recoverAddress, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, optimismSepolia } from "viem/chains";
import { AGENT, APPRENTICE, BASE_SEPOLIA_USDC } from "../src/chains";
import { type Call, decodeWandSignature, signExecution, wandExecutionDigest } from "../src/wallet";

const master = privateKeyToAccount(keccak256(toHex("elder-wand test master")));
const evidence: Hex = "0xe71dece0";
const deadline = 1_800_000_000n;

// The agent pays its apprentice 0.05 USDC, then sends it 7 wei.
const calls: Call[] = [
  {
    target: BASE_SEPOLIA_USDC,
    value: 0n,
    data: encodeFunctionData({
      abi: erc20Abi,
      functionName: "transfer",
      args: [APPRENTICE.wallet, 50_000n],
    }),
  },
  { target: APPRENTICE.wallet, value: 7n, data: "0x" },
];

describe("wandExecutionDigest", () => {
  // Read from the deployed agent wallet with `executionDigest(calls, nonce, deadline)`.
  test("matches the wallet on Base Sepolia", () => {
    expect(wandExecutionDigest(baseSepolia.id, AGENT.wallet, { calls, nonce: 3n, deadline })).toBe(
      "0x2a19d0cb7b2091063aa8f557ab793b5ae45077986258580b69661c540528d397",
    );
  });

  test("matches the wallet on OP Sepolia with no calls", () => {
    const execution = { calls: [], nonce: 0n, deadline };
    expect(wandExecutionDigest(optimismSepolia.id, AGENT.wallet, execution)).toBe(
      "0x6103ccf47503f3927aed9a0e0bf37d706e5ff1ac036b1bb0f6cdf71a3bd93649",
    );
  });

  test("changes with the nonce, so a signature runs once", () => {
    const first = wandExecutionDigest(baseSepolia.id, AGENT.wallet, { calls, nonce: 3n, deadline });
    const next = wandExecutionDigest(baseSepolia.id, AGENT.wallet, { calls, nonce: 4n, deadline });
    expect(next).not.toBe(first);
  });
});

describe("signExecution", () => {
  test("signs the execution digest with the master and attaches the evidence", async () => {
    const execution = { calls, nonce: 3n, deadline };
    const options = {
      wallet: AGENT.wallet,
      chainId: baseSepolia.id,
      master,
      evidence: async () => evidence,
    };
    const signature = decodeWandSignature(await signExecution(options, execution));
    expect(signature.master).toBe(master.address);
    expect(signature.evidence).toBe(evidence);

    const digest = wandExecutionDigest(baseSepolia.id, AGENT.wallet, execution);
    expect(await recoverAddress({ hash: digest, signature: signature.ecdsa })).toBe(master.address);
  });
});
