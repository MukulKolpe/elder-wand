import { expect, test } from "bun:test";
import { chronicle } from "../src/lib/wand/chronicle";
import type { ChainState, WandState } from "../src/lib/wand/state";

const chain = (over: Partial<ChainState> = {}): ChainState => ({
  id: 84532,
  name: "Base Sepolia",
  explorer: "https://base-sepolia.blockscout.com",
  wallet: "0x326AA7cbE29c05F2F748d61C0C06969151e68B1f",
  held: { block: 100, timestamp: 1_000 },
  checkpoint: { block: 90, timestamp: 880 },
  verdict: { kind: "accepts", l1Block: 100 },
  ...over,
});

const reading = (over: Partial<WandState> = {}, chains = [chain()]): WandState => ({
  readAt: 2_000,
  nameKey: "agent",
  name: "agent.elderwand.eth",
  wallet: "0x326AA7cbE29c05F2F748d61C0C06969151e68B1f",
  key: "0xCf337613F7029ea7146888E85fCA98295DA9CA8e",
  role: "SET_RESOLVER",
  roleBitmap: "0x1000000",
  maxAge: 3600,
  ethereum: { block: 105, timestamp: 1_060, holds: true, expiry: 9_999_999_999 },
  chains,
  ...over,
});

const texts = (before: WandState | undefined, after: WandState) =>
  chronicle(before, after).map((entry) => entry.text);

test("the first reading opens the log with each wallet's verdict", () => {
  expect(texts(undefined, reading())).toEqual([
    "Watching agent.elderwand.eth for the key 0xCf33…CA8e.",
    "Base Sepolia's wallet accepts the key.",
  ]);
});

test("a different key starts the log again", () => {
  const stranger = reading({ key: "0x000000000000000000000000000000000000dEaD" });
  expect(chronicle(reading(), stranger)[0]?.kind).toBe("start");
});

test("the same reading twice records nothing", () => {
  expect(texts(reading(), reading({ readAt: 2_012 }))).toEqual([]);
});

test("records a revocation, a newer view, a checkpoint and a refusal, Ethereum first", () => {
  const after = reading(
    {
      readAt: 2_012,
      ethereum: { block: 106, timestamp: 1_072, holds: false, expiry: 9_999_999_999 },
    },
    [
      chain({
        held: { block: 103, timestamp: 1_036 },
        checkpoint: { block: 101, timestamp: 1_012 },
        verdict: { kind: "refuses", l1Block: 103, reason: "MissingRoles(0, 16777216)" },
      }),
    ],
  );
  expect(texts(reading(), after)).toEqual([
    "Ethereum block 106 takes the wand from 0xCf33…CA8e.",
    "Base Sepolia now sees Ethereum block 103, 3 newer.",
    "A keeper checkpointed Ethereum block 101 on Base Sepolia.",
    "Base Sepolia's wallet refuses. The key does not hold the wand in the Ethereum block this L2 holds.",
  ]);
});

test("a refusal for the same reason is not news, whatever its arguments", () => {
  const refusing = (expiry: number) =>
    reading({}, [
      chain({ verdict: { kind: "refuses", l1Block: 1, reason: `NameExpired(${expiry})` } }),
    ]);
  expect(texts(refusing(1), refusing(2))).toEqual([]);
});

test("ids stay unique within a reading", () => {
  const ids = chronicle(
    undefined,
    reading({}, [chain(), chain({ id: 11155420, name: "OP Sepolia" })]),
  ).map((entry) => entry.id);
  expect(new Set(ids).size).toBe(ids.length);
});
