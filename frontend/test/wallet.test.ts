import { describe, expect, test } from "bun:test";
import { adminOf, DEPLOYMENT, oracleAbi, REGISTRY_ROLES } from "@elder-wand/prover";
import { decodeFunctionData, type Hex, multicall3Abi } from "viem";
import { walletErrorText } from "../src/components/wallet/wallet-provider";
import { powersFrom } from "../src/lib/wand/powers";
import { QueryError } from "../src/lib/wand/query";
import { AHEAD, sealBlocks, sealCalldata } from "../src/lib/wand/seal";
import { parseSignatureCheck } from "../src/lib/wand/signature";

describe("the seal", () => {
  test("carries the held block and up to AHEAD more, never past Ethereum's head", () => {
    expect(sealBlocks(100n, 200n)).toEqual([100n, 101n, 102n, 103n, 104n, 105n]);
    expect(sealBlocks(100n, 100n + AHEAD)).toHaveLength(Number(AHEAD) + 1);
    expect(sealBlocks(100n, 102n)).toEqual([100n, 101n, 102n]);
    expect(sealBlocks(100n, 100n)).toEqual([100n]);
  });

  test("checkpoints every header through Multicall3, each allowed to fail", () => {
    const headers: Hex[] = ["0xf90201aa", "0xf90201bb"];
    const outer = decodeFunctionData({ abi: multicall3Abi, data: sealCalldata(headers) });
    expect(outer.functionName).toBe("aggregate3");
    const calls = outer.args[0] as readonly {
      target: string;
      allowFailure: boolean;
      callData: Hex;
    }[];
    const carried = calls.map((call) => {
      expect(call.target).toBe(DEPLOYMENT.oracle);
      expect(call.allowFailure).toBe(true);
      const inner = decodeFunctionData({ abi: oracleAbi, data: call.callData });
      expect(inner.functionName).toBe("checkpoint");
      return inner.args?.[0];
    });
    expect(carried).toEqual(headers);
  });
});

describe("a signature check", () => {
  const good = {
    name: "agent",
    chainId: 84532,
    hash: `0x${"ab".repeat(32)}`,
    signer: "0xcf337613f7029ea7146888e85fca98295da9ca8e",
    ecdsa: `0x${"cd".repeat(65)}`,
  };

  test("reads a well-formed body and checksums the signer", () => {
    const check = parseSignatureCheck(good);
    expect(check.signer).toBe("0xCf337613F7029ea7146888E85fCA98295DA9CA8e");
    expect(check.chainId).toBe(84532);
  });

  test.each([
    ["an unknown name", { name: "nobody" }],
    ["a chain that is not a number", { chainId: "base" }],
    ["a short hash", { hash: "0xabcd" }],
    ["a signer that is not an address", { signer: "0x1234" }],
    ["a short signature", { ecdsa: `0x${"cd".repeat(64)}` }],
  ])("refuses %s", (_, change) => {
    expect(() => parseSignatureCheck({ ...good, ...change })).toThrow(QueryError);
  });

  test("refuses an empty body", () => {
    expect(() => parseSignatureCheck(undefined)).toThrow(QueryError);
  });
});

describe("the owner's powers", () => {
  const { REGISTRAR, UNREGISTER, SET_RESOLVER } = REGISTRY_ROLES;
  const wandAdmin = adminOf(SET_RESOLVER);

  test("the deployer's roles give both powers", () => {
    // What Sepolia holds for the deployer: 1<<152 on the name, 0x11101 on the root.
    expect(powersFrom(1n << 152n, 0x11101n)).toEqual({ grant: true, hire: true });
  });

  test("granting needs the wand's admin role on the name or the root", () => {
    expect(powersFrom(wandAdmin, 0n).grant).toBe(true);
    expect(powersFrom(0n, wandAdmin).grant).toBe(true);
    expect(powersFrom(SET_RESOLVER, 0n).grant).toBe(false);
  });

  test("hiring needs both REGISTRAR and UNREGISTER on the root", () => {
    expect(powersFrom(0n, REGISTRAR | UNREGISTER).hire).toBe(true);
    expect(powersFrom(0n, REGISTRAR).hire).toBe(false);
    expect(powersFrom(REGISTRAR | UNREGISTER, 0n).hire).toBe(false);
  });

  test("the master holds the wand but no power over it", () => {
    expect(powersFrom(SET_RESOLVER, 0n)).toEqual({ grant: false, hire: false });
  });
});

describe("wallet errors", () => {
  test("a refusal in the wallet", () => {
    expect(walletErrorText({ code: 4001, message: "User rejected the request." })).toBe(
      "You declined in your wallet. Nothing was sent.",
    );
  });

  test("no gas names the chain", () => {
    expect(walletErrorText(new Error("insufficient funds for gas"), "Base Sepolia")).toBe(
      "Your wallet needs a little Base Sepolia ETH to pay for gas.",
    );
  });

  test("anything else keeps its first line", () => {
    expect(walletErrorText(new Error("execution reverted\nat block 9"))).toBe("execution reverted");
  });
});
