import { describe, expect, test } from "bun:test";
import { type Address, decodeAbiParameters, type Hex, hexToBigInt, type PublicClient } from "viem";
import fixture from "../../contracts/test/fixtures/sepolia-ens-name.json";
import { encodeEvidence, evidenceParameters } from "../src/evidence";
import { fetchRoleProof } from "../src/proof";

// `cast abi-encode "f((uint256,bytes,(bytes[],bytes[],bytes[],bytes[])))"
//   "(5,0x1234,([0xaa],[0xbb,0xbcbd],[],[0xdd]))"`, the encoding Solidity's `abi.decode` reads.
const SOLIDITY_VECTOR =
  "0x00000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000005000000000000000000000000000000000000000000000000000000000000006000000000000000000000000000000000000000000000000000000000000000a0000000000000000000000000000000000000000000000000000000000000000212340000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000080000000000000000000000000000000000000000000000000000000000000010000000000000000000000000000000000000000000000000000000000000001e00000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000001aa000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000002000000000000000000000000000000000000000000000000000000000000004000000000000000000000000000000000000000000000000000000000000000800000000000000000000000000000000000000000000000000000000000000001bb000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000002bcbd0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000100000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000001dd00000000000000000000000000000000000000000000000000000000000000";

describe("encodeEvidence", () => {
  test("matches Solidity's encoding of IEnsRoleVerifier.Evidence", () => {
    const encoded = encodeEvidence({
      l1Block: 5n,
      header: "0x1234",
      proof: {
        accountProof: ["0xaa"],
        entryProof: ["0xbb", "0xbcbd"],
        expiryProof: [],
        roleProof: ["0xdd"],
      },
    });
    expect(encoded).toBe(SOLIDITY_VECTOR);
  });
});

/** A node that answers from the recorded Sepolia proofs, and records what it was asked. */
function recordedNode() {
  const asked: { slot?: Hex; keys?: readonly Hex[]; block?: bigint } = {};
  const node = {
    getStorageAt: async ({ slot, blockNumber }: { slot: Hex; blockNumber: bigint }) => {
      asked.slot = slot;
      asked.block = blockNumber;
      return fixture.entryWord as Hex;
    },
    getProof: async ({ storageKeys }: { storageKeys: Hex[] }) => {
      asked.keys = storageKeys;
      return {
        storageHash: fixture.registryStorageRoot as Hex,
        accountProof: fixture.accountProof as Hex[],
        storageProof: [
          { proof: fixture.entryProof, value: hexToBigInt(fixture.entryWord as Hex) },
          { proof: fixture.expiryProof, value: hexToBigInt(fixture.expiryWord as Hex) },
          { proof: fixture.roleProof, value: hexToBigInt(fixture.roleWord as Hex) },
        ],
      };
    },
  };
  return { node: node as unknown as PublicClient, asked };
}

describe("fetchRoleProof", () => {
  const query = {
    registry: fixture.registry as Address,
    labelId: hexToBigInt(fixture.labelId as Hex),
    account: fixture.account as Address,
    blockNumber: BigInt(fixture.blockNumber),
  };

  test("asks for the entry, expiry and role slots at the requested block", async () => {
    const { node, asked } = recordedNode();
    await fetchRoleProof(node, query);
    expect(asked.slot).toBe(fixture.entrySlot as Hex);
    expect(asked.block).toBe(query.blockNumber);
    expect(asked.keys).toEqual([
      fixture.entrySlot as Hex,
      fixture.expirySlot as Hex,
      fixture.roleSlot as Hex,
    ]);
  });

  test("returns the roles, expiry and proofs in the verifier's order", async () => {
    const { node } = recordedNode();
    const proved = await fetchRoleProof(node, query);
    expect(proved.roles).toBe(hexToBigInt(fixture.roleWord as Hex));
    expect(proved.expiry).toBe(1_828_033_968n);
    expect(proved.resource).toBe(query.labelId);
    expect(proved.proof.roleProof).toEqual(fixture.roleProof as Hex[]);
    expect(proved.proof.expiryProof).toEqual(fixture.expiryProof as Hex[]);
  });

  test("packs into evidence that decodes back to the same proofs", async () => {
    const { node } = recordedNode();
    const { proof } = await fetchRoleProof(node, query);
    const encoded = encodeEvidence({ l1Block: query.blockNumber, header: "0x", proof });
    const [decoded] = decodeAbiParameters(evidenceParameters, encoded);
    expect(decoded.l1Block).toBe(query.blockNumber);
    expect(decoded.header).toBe("0x");
    expect(decoded.proof.accountProof).toEqual(fixture.accountProof as Hex[]);
  });
});
