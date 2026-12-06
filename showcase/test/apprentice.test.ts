import { describe, expect, test } from "bun:test";
import { AFTER_END, LAST_CALL, nextWake } from "../src/apprentice";
import { clockOf, refusalOf, span } from "../src/live";

describe("nextWake", () => {
  const end = 10_000;

  test("waits a full round while the end is far off", () => {
    expect(nextWake(5_000, 90, end)).toBe(5_090);
  });

  test("wakes for a last payment just before the term ends", () => {
    expect(nextWake(end - 60, 90, end)).toBe(end - LAST_CALL);
  });

  test("wakes just after the term ends, to see the first refusal", () => {
    expect(nextWake(end - LAST_CALL, 90, end)).toBe(end + AFTER_END);
  });

  test("looks every few seconds once the term is over", () => {
    expect(nextWake(end + AFTER_END, 90, end)).toBe(end + AFTER_END + 5);
  });
});

test("a refused payment says why", () => {
  const required = btoa(JSON.stringify({ error: "invalid_exact_evm_payload_signature" }));
  const refused = new Response("{}", { status: 402, headers: { "PAYMENT-REQUIRED": required } });
  expect(refusalOf(refused)).toBe("invalid_exact_evm_payload_signature");
  expect(refusalOf(new Response("{}", { status: 402 }))).toBeUndefined();
});

test("times read as UTC clocks and spans", () => {
  expect(clockOf(1_796_549_832n)).toBe("09:37:12");
  expect(span(348)).toBe("+5m48s");
  expect(span(7)).toBe("+0m07s");
});
