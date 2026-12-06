import { describe, expect, test } from "bun:test";
import { type Address, toFunctionSelector } from "viem";
import agentJson from "../../contracts/deployments/agent.json";
import apprenticeJson from "../../contracts/deployments/apprentice-wallet.json";
import { AGENT, APPRENTICE } from "../src/chains";
import { labelIdOf, planHire, registryAbi } from "../src/registry";

test("the apprentice constants match the recorded wallet", () => {
  expect(apprenticeJson.registry as Address).toBe(APPRENTICE.registry);
  expect(BigInt(apprenticeJson.labelId)).toBe(APPRENTICE.labelId);
  expect(BigInt(apprenticeJson.roleBitmap)).toBe(APPRENTICE.roleBitmap);
  expect(BigInt(apprenticeJson.maxAge)).toBe(APPRENTICE.maxAge);
  expect(BigInt(apprenticeJson.maxLag)).toBe(APPRENTICE.maxLag);
  expect(apprenticeJson.wallet as Address).toBe(APPRENTICE.wallet);
});

test("label ids are labelhashes", () => {
  expect(labelIdOf("agent")).toBe(BigInt(agentJson.agentLabelId));
  expect(labelIdOf(AGENT.label)).toBe(AGENT.labelId);
  expect(labelIdOf(APPRENTICE.label)).toBe(APPRENTICE.labelId);
});

describe("planHire", () => {
  test("registers straight away once the last term is over", () => {
    expect(planHire(1_000n, 1_000n, 900n)).toEqual({ endCurrentTerm: false, expiry: 1_900n });
    expect(planHire(1_000n, 0n, 900n)).toEqual({ endCurrentTerm: false, expiry: 1_900n });
  });

  test("ends a term that is still running first", () => {
    expect(planHire(1_000n, 1_001n, 900n)).toEqual({ endCurrentTerm: true, expiry: 1_900n });
  });
});

test("the registry calls match ENSv2's PermissionedRegistry", () => {
  // Selectors from the ABI of the verified UserRegistry implementation on Sepolia's Blockscout.
  const selectors = Object.fromEntries(
    registryAbi
      .filter((item) => item.type === "function")
      .map((item) => [item.name, toFunctionSelector(item)]),
  );
  expect(selectors).toEqual({
    register: "0x85f3e643",
    unregister: "0xa02b161e",
    grantRoles: "0x7c300586",
    revokeRoles: "0xdfa70d8b",
    roles: "0x5adf4724",
    getExpiry: "0x13c72608",
  });
});
