import { describe, expect, test } from "bun:test";
import { type Address, getAddress, type Hex, hexToBigInt } from "viem";
import fixture from "../../contracts/test/fixtures/sepolia-ens-name.json";
import {
  adminOf,
  decodeEntry,
  decodeExpiry,
  entrySlot,
  expirySlot,
  REGISTRY_ROLES,
  resource,
  roleSlot,
  storageId,
} from "../src/slots";

// The same live .eth name the Solidity tests prove, from Sepolia block 12279140.
const labelId = hexToBigInt(fixture.labelId as Hex);
const holder = fixture.account as Address;
const nonHolder = fixture.nonHolder as Address;

describe("ENSv2 slots", () => {
  test("match the slots read from the live registry", () => {
    const nameResource = resource(
      labelId,
      decodeEntry(hexToBigInt(fixture.entryWord as Hex)).eacVersionId,
    );
    expect(entrySlot(labelId)).toBe(fixture.entrySlot as Hex);
    expect(expirySlot(labelId)).toBe(fixture.expirySlot as Hex);
    expect(roleSlot(nameResource, holder)).toBe(fixture.roleSlot as Hex);
    expect(roleSlot(nameResource, nonHolder)).toBe(fixture.nonHolderRoleSlot as Hex);
  });

  test("decode the name's expiry and resolver", () => {
    const { expiry, resolver } = decodeExpiry(hexToBigInt(fixture.expiryWord as Hex));
    expect(expiry).toBe(1_828_033_968n);
    expect(resolver).toBe(getAddress("0xf9dab2582ca57d82fce69ca7a7bd285fffad27cf"));
  });

  test("decode the holder's roles as a name owner's set", () => {
    const { SET_SUBREGISTRY, SET_RESOLVER } = REGISTRY_ROLES;
    const canTransferAdmin = adminOf(1n << 28n);
    const owner =
      SET_SUBREGISTRY |
      SET_RESOLVER |
      adminOf(SET_SUBREGISTRY) |
      adminOf(SET_RESOLVER) |
      canTransferAdmin;
    expect(hexToBigInt(fixture.roleWord as Hex)).toBe(owner);
  });

  test("clear only the version bits", () => {
    const versioned = labelId | 0xdeadbeefn;
    expect(storageId(versioned)).toBe(labelId);
    expect(entrySlot(versioned)).toBe(entrySlot(labelId));
    expect(resource(versioned, 7)).toBe(labelId | 7n);
  });

  test("unpack every entry field", () => {
    const subregistry = 0x1234567890abcdef1234567890abcdef12345678n;
    const word = (subregistry << 64n) | (5n << 32n) | 3n;
    expect(decodeEntry(word)).toEqual({
      eacVersionId: 3,
      tokenVersionId: 5,
      subregistry: getAddress("0x1234567890abcdef1234567890abcdef12345678"),
    });
  });
});
