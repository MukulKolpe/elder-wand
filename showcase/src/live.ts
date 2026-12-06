import { checkpointOnce, DEFAULT_PROOF_RPC } from "@elder-wand/prover";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { decodePaymentResponseHeader } from "@x402/fetch";
import {
  type Address,
  type Chain,
  createPublicClient,
  createWalletClient,
  type Hex,
  http,
  type PrivateKeyAccount,
  type PublicClient,
  type WalletClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, optimismSepolia, sepolia } from "viem/chains";
import { createApp, DEFAULT_FACILITATOR } from "./server";
import { reasonOf } from "./wand";

/** Reads a private key from the environment, or stops and says what it is for. */
export function keyFromEnv(name: string, purpose: string): PrivateKeyAccount {
  const key = process.env[name];
  if (!key) {
    console.error(`set ${name}: ${purpose}`);
    process.exit(1);
  }
  return privateKeyToAccount(key as Hex);
}

/** An L2 the run watches, with the key that pays its gas. */
export type L2 = { name: string; client: PublicClient; payer: WalletClient };

function l2(name: string, chain: Chain, url: string | undefined, payer: PrivateKeyAccount): L2 {
  return {
    name,
    client: createPublicClient({ chain, transport: http(url || undefined) }) as PublicClient,
    payer: createWalletClient({ account: payer, chain, transport: http(url || undefined) }),
  };
}

/**
 * Clients for a live run. `owner` owns `elderwand.eth`: it sends the Ethereum transactions, and
 * pays the gas of checkpoints and relayed executions on the L2s, which any funded key could do.
 */
export function liveClients(owner: PrivateKeyAccount) {
  const l1Url = process.env.SEPOLIA_RPC_URL || DEFAULT_PROOF_RPC;
  return {
    proofs: createPublicClient({
      chain: sepolia,
      transport: http(process.env.SEPOLIA_PROOF_RPC_URL || DEFAULT_PROOF_RPC),
    }) as PublicClient,
    l1: createPublicClient({ chain: sepolia, transport: http(l1Url) }) as PublicClient,
    l1Owner: createWalletClient({ account: owner, chain: sepolia, transport: http(l1Url) }),
    base: l2("Base Sepolia", baseSepolia, process.env.BASE_SEPOLIA_RPC_URL, owner),
    op: l2("OP Sepolia", optimismSepolia, process.env.OP_SEPOLIA_RPC_URL, owner),
  };
}

/**
 * Checkpoints the Ethereum block each L2 holds and caches `registry`'s storage root there, as a
 * keeper would. The L2 often moves to a newer Ethereum block between reading and sending, so each
 * chain gets a few tries. Returns the last error for a chain that still failed.
 */
export function checkpointEach(proofs: PublicClient, l2s: readonly L2[], registry: Address) {
  return Promise.all(
    l2s.map(async (chain) => {
      let failure = new Error(`no checkpoint on ${chain.name}`);
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          return await checkpointOnce(proofs, chain.client, chain.payer, {
            registries: [registry],
          });
        } catch (error) {
          failure = new Error(`no checkpoint on ${chain.name}: ${reasonOf(error)}`);
          await sleep(3000);
        }
      }
      return failure;
    }),
  );
}

/** Serves the spell API on a free local port, paying `payTo` through the x402 facilitator. */
export function serveSpells(payTo: Address) {
  const url = process.env.FACILITATOR_URL || DEFAULT_FACILITATOR;
  const app = createApp({ payTo, facilitator: new HTTPFacilitatorClient({ url }) });
  return Bun.serve({ port: 0, fetch: app.fetch });
}

/** Why a 402 response refused the payment, from its `PAYMENT-REQUIRED` header. */
export function refusalOf(response: Response): string | undefined {
  const header = response.headers.get("PAYMENT-REQUIRED");
  if (!header) return undefined;
  try {
    return (JSON.parse(atob(header)) as { error?: string }).error;
  } catch {
    return undefined;
  }
}

/**
 * Buys one spell with `pay` and says how it went, without throwing. The facilitator's node can be
 * a block behind the checkpoint the evidence names, so a refusal is tried once more.
 */
export async function buySpell(pay: (url: string) => Promise<Response>, url: string, tries = 2) {
  let why = "";
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const response = await pay(url);
      const header = response.headers.get("PAYMENT-RESPONSE");
      const body = await response.text();
      if (response.ok && header) {
        const { spell } = JSON.parse(body) as { spell: string };
        return { paid: true as const, tx: decodePaymentResponseHeader(header).transaction, spell };
      }
      why = `${response.status} ${refusalOf(response) ?? body}`;
    } catch (error) {
      why = reasonOf(error);
    }
    if (attempt < tries) await sleep(4000);
  }
  return { paid: false as const, why: `${why} (tried ${tries} times)`.slice(0, 200) };
}

/** `hh:mm:ss` in UTC, for a unix time in seconds. */
export function clockOf(seconds: bigint | number) {
  return new Date(Number(seconds) * 1000).toISOString().slice(11, 19);
}

/** A span of seconds as `+5m48s`. */
export function span(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `+${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
}

export const nowSeconds = () => Math.floor(Date.now() / 1000);

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Prints lines stamped with the UTC time and the time since `start`. */
export function timeline(start = nowSeconds()) {
  return (line: string) =>
    console.log(`${clockOf(nowSeconds())} ${span(nowSeconds() - start)}  ${line}`);
}
