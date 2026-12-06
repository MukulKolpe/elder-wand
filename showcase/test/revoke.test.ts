import { expect, test } from "bun:test";
import { type Marks, noteRound } from "../src/revoke";

test("a revocation's timeline on one L2, round by round", () => {
  const rounds = [
    { at: 30, seen: false, checkpointed: false, obeys: true },
    { at: 330, seen: true, checkpointed: false, obeys: true },
    { at: 360, seen: true, checkpointed: true, obeys: true }, // the old evidence still works
    { at: 480, seen: true, checkpointed: true, obeys: false }, // superseded
    { at: 510, seen: true, checkpointed: true, obeys: false },
  ];
  let marks: Marks = {};
  for (const { at, ...round } of rounds) marks = noteRound(marks, round, at);
  expect(marks).toEqual({ seen: 330, checkpointed: 360, lastObeyed: 360, refused: 480 });
});

test("a wallet that obeys again is no longer counted as refusing", () => {
  const refused = noteRound({}, { seen: true, checkpointed: true, obeys: false }, 60);
  expect(noteRound(refused, { seen: true, checkpointed: true, obeys: true }, 90)).toEqual({
    seen: 60,
    checkpointed: 60,
    lastObeyed: 90,
    refused: undefined,
  });
});
