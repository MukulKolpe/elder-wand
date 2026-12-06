import { describe, expect, test } from "bun:test";
import { type BuiltEvidence, encodeEvidence } from "@elder-wand/prover";
import { keccak256, toRlp } from "viem";
import { parseQuery, QueryError, queryId } from "../src/lib/wand/query";
import { MASTER } from "../src/lib/wand/read";
import { STRANGER } from "../src/lib/wand/state";
import { nodeKind, nodesOf, trailOf } from "../src/lib/wand/trail";

const root = keccak256("0x01");
const branch = toRlp(Array.from({ length: 17 }, () => "0x" as const));

describe("nodeKind", () => {
  test.each([
    ["branch", branch],
    ["leaf", toRlp(["0x20aa", "0x01"])],
    ["leaf", toRlp(["0x3a", "0x01"])],
    ["extension", toRlp(["0x00ab", root])],
    ["extension", toRlp(["0x1a", root])],
  ] as const)("reads a %s", (kind, node) => {
    expect(nodeKind(node)).toBe(kind);
  });

  test("rejects what is not a trie node", () => {
    expect(() => nodeKind(toRlp(["0x01", "0x02", "0x03"]))).toThrow("not a trie node");
  });

  test("names each node by its hash", () => {
    expect(nodesOf([branch])).toEqual([{ hash: keccak256(branch), kind: "branch" }]);
  });
});

test("a trail starts at the header's hash and state root", () => {
  const header = toRlp([keccak256("0x02"), keccak256("0x03"), "0x00", root, "0x05"]);
  const proof = { accountProof: [branch], entryProof: [], expiryProof: [], roleProof: [branch] };
  const built: BuiltEvidence = {
    roles: 1n << 24n,
    expiry: 1828082196n,
    resource: 0n,
    storageRoot: keccak256("0x04"),
    proof,
    l1Block: 12n,
    evidence: encodeEvidence({ l1Block: 0n, header, proof }),
  };
  expect(trailOf(built)).toEqual({
    blockHash: keccak256(header),
    stateRoot: root,
    account: [{ hash: keccak256(branch), kind: "branch" }],
    storageRoot: keccak256("0x04"),
    role: [{ hash: keccak256(branch), kind: "branch" }],
    roles: "0x1000000",
    expiry: 1828082196,
  });
});

describe("parseQuery", () => {
  const parse = (query: string) => parseQuery(new URLSearchParams(query));

  test("defaults to the agent and its master", () => {
    expect(parse("")).toEqual({ name: "agent", key: MASTER });
  });

  test("defaults the apprentice to the last apprentice's key", () => {
    expect(parse("name=apprentice").key).toBe("0x815ac024E844d1D038e23BCFc4617071a8eEA50c");
  });

  test("takes any casing and returns the checksum", () => {
    expect(parse(`key=${STRANGER.toLowerCase()}`).key).toBe(STRANGER);
  });

  test.each(["name=owner", "key=0x12", "key=hello"])("refuses %s", (query) => {
    expect(() => parse(query)).toThrow(QueryError);
  });

  test("keeps one cache entry per name and key, whatever the casing", () => {
    expect(queryId({ name: "agent", key: STRANGER })).toBe(`agent:${STRANGER.toLowerCase()}`);
  });
});
