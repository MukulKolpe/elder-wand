import { DEPLOYMENT, fetchHeader, L1_BLOCK, l1BlockAbi, oracleAbi } from "@elder-wand/prover";
import { type Address, encodeFunctionData, type Hex, multicall3Abi } from "viem";
import { QueryError } from "./query";

/** Multicall3, which every OP Stack chain carries at this address. */
export const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

/**
 * How many Ethereum blocks past the one the L2 holds a seal also carries. The oracle only takes
 * the header of the block the L2 holds at that moment, and the L2 moves on every slot or so, often
 * while the visitor is still reading the wallet's prompt. The next blocks already exist on
 * Ethereum, so the transaction carries them too and whichever is current is the one that lands.
 */
export const AHEAD = 5n;

/** A transaction that checkpoints whichever of `headers` the L2 holds when it runs. */
export type Seal = { chainId: number; to: Address; data: Hex; first: number; last: number };

/** `aggregate3` over `checkpoint(header)` for each header, each allowed to fail. */
export function sealCalldata(headers: readonly Hex[], oracle: Address = DEPLOYMENT.oracle): Hex {
  return encodeFunctionData({
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [
      headers.map((header) => ({
        target: oracle,
        allowFailure: true,
        callData: encodeFunctionData({
          abi: oracleAbi,
          functionName: "checkpoint",
          args: [header],
        }),
      })),
    ],
  });
}

/** The blocks a seal carries: the one the L2 holds, and up to `AHEAD` more that Ethereum has. */
export function sealBlocks(held: bigint, head: bigint): bigint[] {
  const last = held + AHEAD < head ? held + AHEAD : head;
  const blocks: bigint[] = [];
  for (let n = held; n <= last; n++) blocks.push(n);
  return blocks;
}

/** Builds the seal for one L2, reading the block it holds and the headers from Ethereum. */
export async function buildSeal(chainId: number): Promise<Seal> {
  // Imported here so the pure helpers above stay free of server-only reads.
  const { client, ethereumNode, L2S } = await import("./read");
  const l2 = L2S.find((c) => c.chain.id === chainId);
  if (!l2) throw new QueryError(`no wallet on chain ${chainId}: use Base Sepolia or OP Sepolia`);
  const l1 = ethereumNode();
  const [held, head] = await Promise.all([
    client(l2.chain, l2.url).readContract({
      address: L1_BLOCK,
      abi: l1BlockAbi,
      functionName: "number",
    }),
    l1.getBlockNumber(),
  ]);
  const blocks = sealBlocks(held, head);
  const headers = await Promise.all(blocks.map(async (n) => (await fetchHeader(l1, n)).header));
  return {
    chainId,
    to: MULTICALL3,
    data: sealCalldata(headers),
    first: Number(blocks[0]),
    last: Number(blocks[blocks.length - 1]),
  };
}
