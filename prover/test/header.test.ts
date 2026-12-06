import { describe, expect, test } from "bun:test";
import { type Hex, keccak256 } from "viem";
import headerFixture from "../../contracts/test/fixtures/sepolia-ens-name.json";
import { encodeHeader, HEADER_FIELDS, HeaderHashMismatch, type RpcBlock } from "../src/header";
import block from "./fixtures/sepolia-block-12279140.json";

const rpcBlock = block as RpcBlock;

describe("encodeHeader", () => {
  test("rebuilds the header the Solidity tests use, byte for byte", () => {
    expect(encodeHeader(rpcBlock)).toBe(headerFixture.header as Hex);
  });

  test("hashes to the block hash", () => {
    expect(keccak256(encodeHeader(rpcBlock))).toBe(headerFixture.blockHash as Hex);
  });

  test("covers all 23 Sepolia header fields", () => {
    expect(HEADER_FIELDS).toHaveLength(23);
    for (const field of HEADER_FIELDS) expect(rpcBlock[field]).toBeDefined();
  });

  test("refuses a header that leaves out a field", () => {
    const { slotNumber: _, ...withoutSlot } = rpcBlock;
    expect(() => encodeHeader(withoutSlot as RpcBlock)).toThrow(HeaderHashMismatch);
  });

  test("refuses a field it cannot read", () => {
    expect(() => encodeHeader({ ...rpcBlock, gasUsed: 12 })).toThrow(TypeError);
  });

  test("refuses a block whose hash does not match", () => {
    const wrong = { ...rpcBlock, hash: keccak256("0x00") };
    expect(() => encodeHeader(wrong)).toThrow(HeaderHashMismatch);
  });
});
