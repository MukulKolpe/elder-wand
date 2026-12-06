import { expect, test } from "bun:test";
import baseSepolia from "../../contracts/deployments/84532.json";
import opSepolia from "../../contracts/deployments/11155420.json";
import { DEPLOYMENT, L2_CHAINS } from "../src/chains";

test("the addresses match every recorded deployment", () => {
  const recorded = [baseSepolia, opSepolia];
  expect(recorded.map((d) => d.chainId).sort()).toEqual(L2_CHAINS.map((c) => c.id).sort());
  for (const d of recorded) {
    expect({ oracle: d.oracle, verifier: d.verifier, factory: d.factory }).toEqual(DEPLOYMENT);
  }
});
