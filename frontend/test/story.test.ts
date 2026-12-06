import { expect, test } from "bun:test";
import { runePath } from "../src/components/magic/runes";
import { tokenize } from "../src/lib/highlight";
import { clockOf, RUNS, threadAt } from "../src/lib/wand/runs";

test("colours comments, strings, numbers, keywords, types and calls", () => {
  const kinds = tokenize('const pay = wrap(fetch, "eip155:84532"); // pays\nnew X402(1n << 24n)')
    .filter((t) => t.kind !== "plain")
    .map((t) => `${t.kind}:${t.text}`);
  expect(kinds).toEqual([
    "keyword:const",
    "call:wrap",
    'string:"eip155:84532"',
    "comment:// pays",
    "keyword:new",
    "call:X402",
    "number:1n",
    "number:24n",
  ]);
});

test("keeps every character, in order", () => {
  const code = "bool holds = verifier.hasRoles(q, evidence); # done\n";
  expect(
    tokenize(code)
      .map((t) => t.text)
      .join(""),
  ).toBe(code);
});

test("each run's lanes start before zero and change at the measured times", () => {
  const revoke = RUNS.find((run) => run.id === "revoke");
  const op = revoke?.lanes.find((lane) => lane.chain === "OP Sepolia");
  if (!op) throw new Error("no OP Sepolia lane");
  expect(threadAt(op, -1)).toBe("bound");
  expect(threadAt(op, 185)).toBe("unravelling");
  expect(threadAt(op, 186)).toBe("severed");
  for (const run of RUNS) expect(run.start).toBeLessThan(0);
});

test("run clocks read either side of zero", () => {
  expect(clockOf(142)).toBe("+2m 22s");
  expect(clockOf(-90)).toBe("−1m 30s");
  expect(clockOf(0)).toBe("0s");
});

test("a rune has one branch per set bit", () => {
  expect(runePath(0)).toBe("M6 1V19");
  expect(runePath(15).split("M")).toHaveLength(6);
  expect(runePath(9)).toBe("M6 1V19M6 7L1.5 2.5M6 13L10.5 17.5");
});
