import { parseArgs } from "node:util";
import {
  AGENT,
  grantRoles,
  type LatestEvidence,
  readHeldBlock,
  revokeRoles,
} from "@elder-wand/prover";
import { getAddress } from "viem";
import agentJson from "../../contracts/deployments/agent.json";
import {
  buySpell,
  checkpointEach,
  keyFromEnv,
  type L2,
  liveClients,
  nowSeconds,
  serveSpells,
  sleep,
  span,
  timeline,
} from "./live";
import { payingFetch, reasonOf, verdictOf, wandEvidence } from "./wand";

/** What one round showed on one L2. */
export type Round = { seen: boolean; checkpointed: boolean; obeys: boolean };

/** When each step first showed on one L2, in seconds after the revocation. */
export type Marks = { seen?: number; checkpointed?: number; lastObeyed?: number; refused?: number };

/** Adds a round, `at` seconds after the revocation, to what is known of one L2. */
export function noteRound(marks: Marks, round: Round, at: number): Marks {
  return {
    seen: marks.seen ?? (round.seen ? at : undefined),
    checkpointed: marks.checkpointed ?? (round.checkpointed ? at : undefined),
    lastObeyed: round.obeys ? at : marks.lastObeyed,
    refused: round.obeys ? undefined : (marks.refused ?? at),
  };
}

const when = (at: number | undefined) => (at === undefined ? "-" : span(at));

// Revokes the agent's wand on Ethereum and times how long each L2 takes to stop obeying, while
// the agent keeps trying to pay: `bun run revoke [--every 30] [--keep-revoked]`.
if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      every: { type: "string", default: "30" },
      "keep-revoked": { type: "boolean", default: false },
    },
  });
  const owner = keyFromEnv("OWNER_PRIVATE_KEY", "the key that owns elderwand.eth and pays gas");
  const agentKey = keyFromEnv("AGENT_PRIVATE_KEY", "the key that holds agent.elderwand.eth");
  const live = liveClients(owner);
  const chains = [live.base, live.op];
  const writer = { l1: live.l1, owner: live.l1Owner, registry: AGENT.registry };
  const wand = { labelId: AGENT.labelId, roleBitmap: AGENT.roleBitmap, account: agentKey.address };
  let log = timeline();

  // Each wallet, with the newest evidence it accepted. A revoked agent falls back on that.
  for (const failed of await checkpointEach(live.proofs, chains, AGENT.registry)) {
    if (failed instanceof Error) log(failed.message);
  }
  const watch = async (chain: L2) => {
    const evidence = wandEvidence(live.proofs, chain.client, AGENT, agentKey.address);
    const built = await evidence().catch((error) => {
      log(`no evidence on ${chain.name}: ${reasonOf(error)}`);
      process.exit(1);
    });
    const verdict = await verdictOf(chain.client, AGENT, agentKey.address, built.evidence);
    if (!verdict.obeys) {
      log(`${chain.name} already refuses the agent: ${verdict.reason}`);
      process.exit(1);
    }
    log(`${chain.name}: the agent's wallet obeys it (checkpoint ${built.l1Block})`);
    return { chain, evidence, lastGood: built, marks: {} as Marks };
  };
  const onBase = await watch(live.base);
  const watched = [onBase, await watch(live.op)];

  const server = serveSpells(getAddress(agentJson.owner));
  const url = `${server.url}spell`;
  let offered = onBase.lastGood;
  const pay = payingFetch(AGENT, agentKey, async () => offered.evidence);
  const first = await buySpell(pay, url);
  log(first.paid ? `paid 0.01 USDC for "${first.spell}": ${first.tx}` : first.why);

  const revoked = await revokeRoles(writer, wand);
  const t0 = Number(revoked.timestamp);
  log = timeline(t0);
  log(`revoked the agent's wand in Ethereum block ${revoked.block}: ${revoked.txHash}`);

  while (watched.some((w) => w.marks.refused === undefined) && nowSeconds() - t0 < 30 * 60) {
    await sleep(Number(values.every) * 1000);
    for (const failed of await checkpointEach(live.proofs, chains, AGENT.registry)) {
      if (failed instanceof Error) log(failed.message);
    }
    const at = nowSeconds() - t0;
    for (const w of watched) {
      const held = await readHeldBlock(w.chain.client);
      const older = w.lastGood;
      let obeysWith: LatestEvidence | undefined;
      let checkpointed = false;
      let line: string;
      try {
        const built = await w.evidence();
        checkpointed = built.l1Block >= revoked.block;
        const fresh = await verdictOf(w.chain.client, AGENT, agentKey.address, built.evidence);
        if (fresh.obeys) obeysWith = w.lastGood = built;
        line = `checkpoint ${built.l1Block}: ${fresh.obeys ? "obeys" : fresh.reason}`;
      } catch (error) {
        line = `no evidence: ${reasonOf(error)}`;
      }
      if (!obeysWith) {
        const fallback = await verdictOf(w.chain.client, AGENT, agentKey.address, older.evidence);
        if (fallback.obeys) obeysWith = older;
        line += `; falls back on ${older.l1Block}: ${fallback.obeys ? "obeys" : fallback.reason}`;
      }
      const seen = held.number >= revoked.block;
      w.marks = noteRound(w.marks, { seen, checkpointed, obeys: !!obeysWith }, at);
      log(`${w.chain.name} holds ${held.number}${seen ? " (revoked)" : ""}; ${line}`);
      if (w === onBase && obeysWith) {
        offered = obeysWith;
        const bought = await buySpell(pay, url);
        log(bought.paid ? `  the agent still paid: ${bought.tx}` : `  ${bought.why}`);
      }
    }
  }

  // One real attempt with the last evidence the wallet accepted, to show the payment refused.
  offered = onBase.lastGood;
  const last = await buySpell(pay, url);
  log(last.paid ? `the agent still paid: ${last.tx}` : `payment refused: ${last.why}`);
  server.stop(true);

  for (const { chain, marks: m } of watched) {
    log(
      `${chain.name}: saw the revocation ${when(m.seen)}, checkpointed it ${when(m.checkpointed)},` +
        ` last obeyed ${when(m.lastObeyed)}, refused from ${when(m.refused)}`,
    );
  }
  if (!values["keep-revoked"]) {
    const granted = await grantRoles(writer, wand);
    log(`gave the wand back in Ethereum block ${granted.block}: ${granted.txHash}`);
  }
}
