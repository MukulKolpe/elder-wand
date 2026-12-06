import { parseArgs } from "node:util";
import {
  AGENT,
  APPRENTICE,
  BASE_SEPOLIA_USDC,
  hire,
  signExecution,
  wandAccountAbi,
} from "@elder-wand/prover";
import {
  encodeFunctionData,
  erc20Abi,
  formatUnits,
  getAddress,
  type PrivateKeyAccount,
  parseUnits,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import agentJson from "../../contracts/deployments/agent.json";
import {
  buySpell,
  checkpointEach,
  clockOf,
  keyFromEnv,
  type L2,
  liveClients,
  nowSeconds,
  serveSpells,
  sleep,
  span,
  timeline,
} from "./live";
import {
  type EvidenceSource,
  payingFetch,
  reasonOf,
  usdcOf,
  verdictOf,
  wandEvidence,
} from "./wand";

/** Seconds before the term ends for a last payment, and after it for the first refusal. */
export const LAST_CALL = 20;
export const AFTER_END = 4;

/**
 * When to look next: `every` seconds on, or just before the term ends, or just after it, so the
 * run shows the last payment and the first refusal. Past the end it looks every few seconds.
 */
export function nextWake(now: number, every: number, end: number) {
  if (now >= end + AFTER_END) return now + 5;
  return Math.min(...[now + every, end - LAST_CALL, end + AFTER_END].filter((at) => at > now));
}

/**
 * The agent pays `amount` USDC into the apprentice's wallet from its own. Its key holds no ETH:
 * it signs the execution, and `base.payer` sends it.
 */
async function fundApprentice(
  base: L2,
  agentKey: PrivateKeyAccount,
  amount: bigint,
  evidence: EvidenceSource,
) {
  const data = encodeFunctionData({
    abi: erc20Abi,
    functionName: "transfer",
    args: [APPRENTICE.wallet, amount],
  });
  const calls = [{ target: BASE_SEPOLIA_USDC, value: 0n, data }];
  const nonce = await base.client.readContract({
    address: AGENT.wallet,
    abi: wandAccountAbi,
    functionName: "nonce",
  });
  const deadline = BigInt(nowSeconds() + 600);
  const signer = { wallet: AGENT.wallet, chainId: baseSepolia.id, master: agentKey };
  const signature = await signExecution(
    { ...signer, evidence: async () => (await evidence()).evidence },
    { calls, nonce, deadline },
  );
  const { request } = await base.client.simulateContract({
    account: base.payer.account,
    address: AGENT.wallet,
    abi: wandAccountAbi,
    functionName: "executeWithSignature",
    args: [calls, deadline, signature],
  });
  const hash = await base.payer.writeContract(request);
  const receipt = await base.client.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${hash} reverted`);
  return hash;
}

// Hires a fresh key as apprentice.elderwand.eth for one term and spends from its wallet until
// the term runs out: `bun run apprentice [--minutes 15] [--every 90] [--budget 0.1]`.
if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      minutes: { type: "string", default: "15" },
      every: { type: "string", default: "90" },
      budget: { type: "string", default: "0.1" },
    },
  });
  const every = Number(values.every);
  const budget = parseUnits(values.budget, 6);
  const owner = keyFromEnv("OWNER_PRIVATE_KEY", "the key that owns elderwand.eth and pays gas");
  const agentKey = keyFromEnv("AGENT_PRIVATE_KEY", "the key that holds agent.elderwand.eth");
  const live = liveClients(owner);
  const chains = [live.base, live.op];
  const log = timeline();

  const apprentice = privateKeyToAccount(generatePrivateKey());
  log(`a new apprentice ${apprentice.address}; its key lives only in this process`);
  const hired = await hire(
    { l1: live.l1, owner: live.l1Owner, registry: APPRENTICE.registry },
    {
      label: APPRENTICE.label,
      apprentice: apprentice.address,
      roleBitmap: APPRENTICE.roleBitmap,
      term: BigInt(Number(values.minutes) * 60),
    },
  );
  if (hired.ended) log(`ended the last apprentice's term first: ${hired.ended.txHash}`);
  const end = Number(hired.expiry);
  log(`hired in Ethereum block ${hired.block}: ${hired.txHash}`);
  log(`${APPRENTICE.name} is its until ${clockOf(end)} UTC`);

  const funds = await usdcOf(live.base.client, APPRENTICE.wallet);
  if (funds.balance < budget) {
    // The agent's evidence must come from a fresh checkpoint, while Sepolia nodes still prove it.
    for (const failed of await checkpointEach(live.proofs, [live.base], AGENT.registry)) {
      if (failed instanceof Error) log(failed.message);
    }
    const agentEvidence = wandEvidence(live.proofs, live.base.client, AGENT, agentKey.address);
    const amount = budget - funds.balance;
    await fundApprentice(live.base, agentKey, amount, agentEvidence).then(
      (tx) => log(`${AGENT.name} paid ${formatUnits(amount, 6)} USDC into its wallet: ${tx}`),
      (error) => log(`${AGENT.name} could not fund its apprentice: ${reasonOf(error)}`),
    );
  } else {
    log(`its wallet ${APPRENTICE.wallet} still holds ${funds.text} from earlier terms`);
  }

  const server = serveSpells(getAddress(agentJson.owner));
  const url = `${server.url}spell`;
  const watch = (chain: L2) => ({
    chain,
    evidence: wandEvidence(live.proofs, chain.client, APPRENTICE, apprentice.address),
    sawHire: undefined as number | undefined,
  });
  const onBase = watch(live.base);
  const watched = [onBase, watch(live.op)];
  const pay = payingFetch(APPRENTICE, apprentice, async () => (await onBase.evidence()).evidence);
  let spells = 0;

  while (nowSeconds() < end + 300) {
    for (const failed of await checkpointEach(live.proofs, chains, APPRENTICE.registry)) {
      if (failed instanceof Error) log(failed.message);
    }
    const states = await Promise.all(
      watched.map(async (w) => {
        try {
          const built = await w.evidence();
          if (built.l1Block < hired.block) {
            return { obeys: false, line: `checkpoint ${built.l1Block} is from before the hire` };
          }
          w.sawHire ??= nowSeconds();
          const v = await verdictOf(w.chain.client, APPRENTICE, apprentice.address, built.evidence);
          return {
            obeys: v.obeys,
            line: v.obeys ? `obeys (checkpoint ${built.l1Block})` : v.reason,
          };
        } catch (error) {
          return { obeys: false, line: `no evidence: ${reasonOf(error)}` };
        }
      }),
    );
    log(watched.map((w, i) => `${w.chain.name}: ${states[i]?.line}`).join(" | "));
    if (states[0]?.obeys) {
      const bought = await buySpell(pay, url);
      if (bought.paid) spells++;
      log(bought.paid ? `  paid 0.01 USDC for "${bought.spell}": ${bought.tx}` : `  ${bought.why}`);
    }
    if (nowSeconds() >= end && states.every((s) => !s.obeys)) {
      log("the term is over: both wallets refuse the apprentice, and no transaction ended it");
      break;
    }
    await sleep((nextWake(nowSeconds(), every, end) - nowSeconds()) * 1000);
  }
  server.stop(true);

  for (const w of watched) {
    const saw = w.sawHire === undefined ? "never" : span(w.sawHire - Number(hired.timestamp));
    log(`${w.chain.name} saw the hire ${saw} after it`);
  }
  const left = await usdcOf(live.base.client, APPRENTICE.wallet);
  log(
    `the term ended ${clockOf(end)} UTC; ${spells} spells bought; ${left.text} stays in the wallet`,
  );
}
