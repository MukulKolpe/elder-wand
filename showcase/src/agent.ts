import { AGENT, DEFAULT_PROOF_RPC } from "@elder-wand/prover";
import { decodePaymentResponseHeader } from "@x402/fetch";
import { createPublicClient, type Hex, http, type PublicClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";
import { checkTheWand, payingFetch, reasonOf, usdcOf, wandEvidence } from "./wand";

// The agent buys one spell from its wallet: `bun run pay [url]`.
if (import.meta.main) {
  const key = process.env.AGENT_PRIVATE_KEY;
  if (!key) throw new Error("set AGENT_PRIVATE_KEY, the key that holds the wand");
  const master = privateKeyToAccount(key as Hex);
  const l1 = createPublicClient({
    chain: sepolia,
    transport: http(process.env.SEPOLIA_PROOF_RPC_URL || DEFAULT_PROOF_RPC),
  }) as PublicClient;
  const l2 = createPublicClient({
    chain: baseSepolia,
    transport: http(process.env.BASE_SEPOLIA_RPC_URL || undefined),
  }) as PublicClient;
  const url = process.argv[2] || "http://localhost:4020/spell";
  const evidence = wandEvidence(l1, l2, AGENT, master.address);

  console.log(`${AGENT.name} pays from ${AGENT.wallet} (${(await usdcOf(l2, AGENT.wallet)).text})`);
  const wand = await checkTheWand(l2, AGENT, master.address, evidence).catch((error) => {
    console.log(`no evidence from the newest checkpoint: ${reasonOf(error)}`);
    console.log("public Sepolia nodes only prove recent blocks: keep `bun run wand checkpoint");
    console.log("--watch --interval 30` running, or set SEPOLIA_PROOF_RPC_URL to an archive node");
    process.exit(1);
  });
  console.log(`newest checkpoint: Ethereum block ${wand.l1Block}, ${wand.age} s old`);
  console.log(`evidence ${wand.evidenceBytes} bytes`);
  if (!wand.cachedRoot) {
    // The full account proof makes the payment header too large for most servers.
    console.log("no cached storage root at that block: run `bun run wand checkpoint` first");
  }
  if (!wand.obeys) {
    console.log(`the wand won't obey ${master.address}: ${wand.reason}`);
    process.exit(1);
  }

  const response = await payingFetch(AGENT, master, async () => (await evidence()).evidence)(url);
  console.log(`${response.status} ${await response.text()}`);
  const header = response.headers.get("PAYMENT-RESPONSE");
  if (header) {
    const settled = decodePaymentResponseHeader(header);
    console.log(`paid in ${settled.transaction} on ${settled.network}`);
  }
  console.log(`wallet now holds ${(await usdcOf(l2, AGENT.wallet)).text}`);
  if (!response.ok) process.exit(1);
}
