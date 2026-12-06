import { type FacilitatorClient, HTTPFacilitatorClient } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { Hono } from "hono";
import { type Address, getAddress } from "viem";
import agent from "../../contracts/deployments/agent.json";

/** Base Sepolia, as x402 names networks (CAIP-2). */
export const NETWORK = "eip155:84532";

/** What one spell costs, in USDC. */
export const PRICE = "$0.01";

/** The public x402 facilitator. It verifies and settles testnet payments and pays the gas. */
export const DEFAULT_FACILITATOR = "https://x402.org/facilitator";

const spells = [
  { spell: "Ward of the Quiet Ledger", effect: "Every coin you spend leaves a receipt." },
  { spell: "Lantern of First Light", effect: "Shows the newest block before anyone asks." },
  { spell: "Knot of Borrowed Hands", effect: "Lends your will to another, until you untie it." },
  { spell: "Mirror of Plain Proof", effect: "Whatever it shows, anyone can check." },
] as const;

export type AppOptions = {
  /** Who gets paid. */
  payTo: Address;
  facilitator: FacilitatorClient;
  /** Ask the facilitator what it supports on start. Tests that stub it turn this off. */
  syncFacilitatorOnStart?: boolean;
};

/** An API that sells spells for USDC on Base Sepolia through x402. */
export function createApp({ payTo, facilitator, syncFacilitatorOnStart = true }: AppOptions) {
  const resourceServer = new x402ResourceServer(facilitator).register(
    NETWORK,
    new ExactEvmScheme(),
  );
  const routes = {
    "GET /spell": {
      accepts: { scheme: "exact", price: PRICE, network: NETWORK, payTo },
      description: "One spell, paid per call",
      mimeType: "application/json",
    },
  } as const;

  const app = new Hono();
  app.get("/", (c) => c.json({ paid: { "GET /spell": PRICE }, network: NETWORK, payTo }));
  app.use(paymentMiddleware(routes, resourceServer, undefined, undefined, syncFacilitatorOnStart));
  app.get("/spell", (c) => c.json(spells[Math.floor(Math.random() * spells.length)]));
  return app;
}

if (import.meta.main) {
  // By default the API pays whoever owns the agent's name.
  const payTo = getAddress(process.env.PAY_TO || agent.owner);
  const url = process.env.FACILITATOR_URL || DEFAULT_FACILITATOR;
  const app = createApp({ payTo, facilitator: new HTTPFacilitatorClient({ url }) });
  const server = Bun.serve({ port: Number(process.env.PORT || 4020), fetch: app.fetch });
  console.log(`selling spells for ${PRICE} at ${server.url}spell, paid to ${payTo}`);
}
