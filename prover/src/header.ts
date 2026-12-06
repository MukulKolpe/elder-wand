import { type Hex, hexToBigInt, keccak256, numberToHex, type PublicClient, toRlp } from "viem";

/**
 * Ethereum block header fields in RLP order. Each fork appends fields at the end, so a block from
 * before a fork simply stops early. Sepolia blocks carry all 23.
 */
export const HEADER_FIELDS = [
  "parentHash",
  "sha3Uncles",
  "miner",
  "stateRoot",
  "transactionsRoot",
  "receiptsRoot",
  "logsBloom",
  "difficulty",
  "number",
  "gasLimit",
  "gasUsed",
  "timestamp",
  "extraData",
  "mixHash",
  "nonce",
  "baseFeePerGas",
  "withdrawalsRoot",
  "blobGasUsed",
  "excessBlobGas",
  "parentBeaconBlockRoot",
  "requestsHash",
  "blockAccessListHash",
  "slotNumber",
] as const;

/** Fields RLP-encodes as minimal big-endian integers rather than as fixed bytes. */
const INTEGER_FIELDS = new Set<string>([
  "difficulty",
  "number",
  "gasLimit",
  "gasUsed",
  "timestamp",
  "baseFeePerGas",
  "blobGasUsed",
  "excessBlobGas",
  "slotNumber",
]);

/** A block exactly as `eth_getBlockByNumber` returns it. */
export type RpcBlock = { hash: Hex; number: Hex; stateRoot: Hex; timestamp: Hex } & Record<
  string,
  unknown
>;

/** The header does not hash to the block hash: the node returned a field this code skips. */
export class HeaderHashMismatch extends Error {
  constructor(
    readonly expected: Hex,
    readonly actual: Hex,
  ) {
    super(`header hashes to ${actual}, block hash is ${expected}`);
  }
}

/**
 * RLP-encodes a block's header and checks that it hashes to the block hash. Nodes leave out
 * fields from before a fork and add new ones after it; the hash check catches a field this code
 * does not know yet.
 */
export function encodeHeader(block: RpcBlock): Hex {
  const items: Hex[] = [];
  for (const field of HEADER_FIELDS) {
    const value = block[field];
    if (value === undefined || value === null) break;
    if (typeof value !== "string" || !value.startsWith("0x")) {
      throw new TypeError(`header field ${field} is not hex: ${String(value)}`);
    }
    items.push(INTEGER_FIELDS.has(field) ? minimalInteger(value as Hex) : (value as Hex));
  }

  const header = toRlp(items);
  const actual = keccak256(header);
  if (actual !== block.hash.toLowerCase()) throw new HeaderHashMismatch(block.hash, actual);
  return header;
}

/** Fetches block `number` from an Ethereum node and returns its checked header. */
export async function fetchHeader(client: PublicClient, number: bigint) {
  const block = (await client.request({
    method: "eth_getBlockByNumber",
    params: [numberToHex(number), false],
  })) as unknown as RpcBlock | null;
  if (block === null) throw new Error(`block ${number} not found`);
  return {
    header: encodeHeader(block),
    hash: block.hash,
    stateRoot: block.stateRoot,
    timestamp: hexToBigInt(block.timestamp),
  };
}

function minimalInteger(value: Hex): Hex {
  const n = hexToBigInt(value);
  if (n === 0n) return "0x";
  const digits = n.toString(16);
  return `0x${digits.length % 2 === 0 ? digits : `0${digits}`}`;
}
