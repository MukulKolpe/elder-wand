import { describe, expect, test } from "bun:test";
import { AGENT, APPRENTICE } from "@elder-wand/prover";
import agentJson from "../../contracts/deployments/agent.json";
import walletJson from "../../contracts/deployments/agent-wallet.json";
import apprenticeJson from "../../contracts/deployments/apprentice-wallet.json";
import { L2S, MASTER, NAMES } from "../src/lib/wand/read";
import {
  behind,
  NAME_KEYS,
  PRESETS,
  reasonText,
  span,
  threadOf,
  type Verdict,
} from "../src/lib/wand/state";

const accepts: Verdict = { kind: "accepts", l1Block: 1 };
const missing: Verdict = { kind: "refuses", l1Block: 1, reason: "MissingRoles(0, 16777216)" };
const expired: Verdict = { kind: "refuses", l1Block: 1, reason: "NameExpired(1796552952)" };
const unknown: Verdict = { kind: "unknown", reason: "fetch failed" };

describe("threadOf", () => {
  test.each([
    ["bound", true, accepts],
    ["unravelling", false, accepts],
    ["binding", true, missing],
    ["severed", false, missing],
    ["severed", true, expired],
    ["faint", true, unknown],
    ["bound", undefined, accepts],
    ["severed", undefined, missing],
  ] as const)("%s when Ethereum says %p", (thread, holds, verdict) => {
    expect(threadOf(holds, verdict)).toBe(thread);
  });
});

test("a refusal is told in words, and an unknown one as it came", () => {
  expect(reasonText(missing.reason)).toContain("does not hold the wand");
  expect(reasonText("SupersededState(1, 200, 120)")).toContain("newest checkpoint");
  expect(reasonText("execution reverted")).toBe("execution reverted");
});

test("spans read as seconds, minutes or hours", () => {
  expect(span(45)).toBe("45s");
  expect(span(125)).toBe("2m 05s");
  expect(span(3780)).toBe("1h 03m");
  expect(behind({ block: 10, timestamp: 1_000 }, { block: 5, timestamp: 940 })).toBe(60);
  expect(behind({ block: 10, timestamp: 1_000 }, { block: 11, timestamp: 1_012 })).toBe(0);
});

test("the site watches the agent the deployments record", () => {
  expect(MASTER).toBe(agentJson.agent as typeof MASTER);
  expect(AGENT.registry).toBe(agentJson.registry as typeof AGENT.registry);
  expect(AGENT.wallet).toBe(walletJson.wallet as typeof AGENT.wallet);
  expect(L2S.map((l2) => l2.chain.id)).toEqual([84532, 11155420]);
});

test("the apprentice is the one the deployments record", () => {
  expect(APPRENTICE.wallet).toBe(apprenticeJson.wallet as typeof APPRENTICE.wallet);
  expect(`0x${APPRENTICE.labelId.toString(16)}`).toBe(apprenticeJson.labelId);
  expect(Object.keys(NAMES)).toEqual([...NAME_KEYS]);
});

test("each name offers its holder first and a stranger last", () => {
  expect(PRESETS.agent[0]?.key).toBe(MASTER);
  for (const name of NAME_KEYS) expect(PRESETS[name].at(-1)?.label).toBe("A stranger");
});
