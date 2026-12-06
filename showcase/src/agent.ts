import {
  AGENT,
  BASE_SEPOLIA_USDC,
  checkpointEvidenceSource,
  DEFAULT_PROOF_RPC,
  DEPLOYMENT,
  type HashSigner,
  type LatestEvidence,
  toWandSigner,
  verifierAbi,
} from "@elder-wand/prover";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { decodePaymentResponseHeader, wrapFetchWithPayment, x402Client } from "@x402/fetch";
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  erc20Abi,
  formatUnits,
  type Hex,
  http,
  type PublicClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, sepolia } from "viem/chains";
import { NETWORK } from "./server";

type EvidenceSource = () => Promise<LatestEvidence>;

/** Why the verifier refused, from its revert. */
function reasonOf(error: unknown): string {
  if (error instanceof BaseError) {
    const revert = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (revert instanceof ContractFunctionRevertedError && revert.data) {
      return `${revert.data.errorName}(${(revert.data.args ?? []).join(", ")})`;
    }
    return error.details || error.shortMessage;
  }
  return String(error);
}

/** Evidence that `master` holds the agent's wand, from the oracle's newest checkpoint. */
export function wandEvidence(l1: PublicClient, l2: PublicClient, master: Hex): EvidenceSource {
  return checkpointEvidenceSource(l1, l2, {
    registry: AGENT.registry,
    labelId: AGENT.labelId,
    account: master,
  });
}

/**
 * Asks the verifier whether `master` holds the wand at the newest checkpoint, so a refusal shows
 * up here with its reason rather than as a failed payment.
 */
export async function checkTheWand(l2: PublicClient, master: Hex, evidence: EvidenceSource) {
  const built = await evidence();
  const seen = {
    l1Block: built.l1Block,
    age: BigInt(Math.floor(Date.now() / 1000)) - built.l1Timestamp,
    evidenceBytes: (built.evidence.length - 2) / 2,
    cachedRoot: built.cachedRoot,
  };
  const query = { registry: AGENT.registry, labelId: AGENT.labelId, account: master };
  try {
    await l2.readContract({
      address: DEPLOYMENT.verifier,
      abi: verifierAbi,
      functionName: "verify",
      args: [
        { ...query, roleBitmap: AGENT.roleBitmap, maxAge: AGENT.maxAge, maxLag: AGENT.maxLag },
        built.evidence,
      ],
    });
    return { ...seen, obeys: true as const };
  } catch (error) {
    return { ...seen, obeys: false as const, reason: reasonOf(error) };
  }
}

/** A fetch that pays x402 requests from the agent's wallet, signing with the agent's key. */
export function payingFetch(master: HashSigner, evidence: EvidenceSource) {
  const signer = toWandSigner({
    wallet: AGENT.wallet,
    chainId: baseSepolia.id,
    master,
    evidence: async () => (await evidence()).evidence,
  });
  return wrapFetchWithPayment(
    fetch,
    new x402Client().register(NETWORK, new ExactEvmScheme(signer)),
  );
}

async function usdcOf(l2: PublicClient) {
  const balance = await l2.readContract({
    address: BASE_SEPOLIA_USDC,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [AGENT.wallet],
  });
  return `${formatUnits(balance, 6)} USDC`;
}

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
  const evidence = wandEvidence(l1, l2, master.address);

  console.log(`${AGENT.name} pays from ${AGENT.wallet} (${await usdcOf(l2)})`);
  const wand = await checkTheWand(l2, master.address, evidence).catch((error) => {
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

  const response = await payingFetch(master, evidence)(url);
  console.log(`${response.status} ${await response.text()}`);
  const header = response.headers.get("PAYMENT-RESPONSE");
  if (header) {
    const settled = decodePaymentResponseHeader(header);
    console.log(`paid in ${settled.transaction} on ${settled.network}`);
  }
  console.log(`wallet now holds ${await usdcOf(l2)}`);
  if (!response.ok) process.exit(1);
}
