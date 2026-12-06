import { CodeBlock } from "./code-block";
import { Section } from "./section";

const STEPS = [
  {
    title: "Give a key the wand",
    body: "Register a name in an ENSv2 registry, then grant your agent's master key the role you choose as the wand. Give the name a term if the power should end on its own.",
    label: "grant.ts",
    where: "Ethereum",
    code: `// The name's owner hands the master key the wand:
// the SET_RESOLVER role, bit 24.
await registry.write.grantRoles([
  labelId,
  1n << 24n,
  master.address,
]);`,
  },
  {
    title: "Bind a wallet to the name",
    body: "Deploy a wallet on each L2 from the factory. The binding names the registry, the name, the role, and how old and how far behind the evidence may be. CREATE2 gives the wallet the same address on every chain.",
    label: "wallet.ts",
    where: "Each L2",
    code: `const binding = {
  registry,
  labelId,
  roleBitmap: 1n << 24n,
  maxAge: 3600n, // evidence at most an hour old
  maxLag: 120n, // and near the newest checkpoint
};
await factory.write.createAccount([binding, salt]);
// The same address on every L2:
const wallet = await factory.read.accountAddress([binding, salt]);`,
  },
  {
    title: "Keep a checkpoint fresh",
    body: "Run the keeper anywhere. Each round it shows the L2's oracle the header of the Ethereum block the L2 holds, so wallets always have a recent state root to prove against. Anyone may run one; it holds no power.",
    label: "terminal",
    where: "Anywhere",
    code: `# Checkpoint about once a minute, caching the
# registry's storage root too.
bun run wand checkpoint --chain base-sepolia --watch`,
  },
  {
    title: "Let the agent pay",
    body: "Wrap the master key in a wand signer. It signs as the wallet, and puts a storage proof of the role inside every signature, so the stock x402 client, the public facilitator and USDC's transferWithAuthorization all work unchanged.",
    label: "agent.ts",
    where: "Off chain",
    code: `import {
  checkpointEvidenceSource,
  toWandSigner,
} from "@elder-wand/prover";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";

const proofs = checkpointEvidenceSource(sepolia, base, {
  registry,
  labelId,
  account: master.address,
});
const signer = toWandSigner({
  wallet, // pays
  chainId: 84532,
  master, // signs, and must hold the wand
  evidence: async () => (await proofs()).evidence,
});
const scheme = new ExactEvmScheme(signer);
const client = new x402Client().register("eip155:84532", scheme);
const pay = wrapFetchWithPayment(fetch, client);

// Paid from the wallet, with the proof inside the signature:
await pay("https://api.example/spell");`,
  },
  {
    title: "Check the wand from any contract",
    body: "The wallet is an ordinary ERC-1271 account, so anything that checks contract signatures already understands it. Contracts can also ask the verifier directly.",
    label: "Guarded.sol",
    where: "Each L2",
    code: `// Does this key hold the wand, by Ethereum's state?
IEnsRoleVerifier.Query memory query = IEnsRoleVerifier.Query(
    registry, labelId, key, 1 << 24, 1 hours, 2 minutes
);
bool holds = verifier.hasRoles(query, evidence);

// Or check a signature, as for any smart account.
// 0x1626ba7e means valid:
bytes4 magic = IERC1271(wallet).isValidSignature(hash, signature);`,
  },
  {
    title: "Take it back",
    body: "One transaction on Ethereum. Each L2's wallet refuses as soon as that L2 has seen the block and a newer checkpoint is two minutes old. Or let the term run out, and every wallet refuses at that second.",
    label: "revoke.ts",
    where: "Ethereum",
    code: `// One transaction, and every wallet follows.
await registry.write.revokeRoles([
  labelId,
  1n << 24n,
  master.address,
]);`,
  },
] as const;

/** How to give an agent a wand of its own: six steps, each with the code that does it. */
export function Guide() {
  return (
    <Section
      id="use"
      kicker="Use it"
      title="Give your agent a wand"
      lead={
        <p>
          Six steps, all of them live on Sepolia, Base Sepolia and OP Sepolia today. The contracts
          and the TypeScript prover are in the repository, with a showcase that runs the whole
          story.
        </p>
      }
    >
      <ol className="relative grid gap-14">
        <span
          aria-hidden
          className="absolute top-6 bottom-6 left-6 w-px bg-gradient-to-b from-gold/60 via-moon/30 to-gold/60 lg:left-1/2"
        />
        {STEPS.map((step, at) => (
          <li
            key={step.title}
            className="reveal relative grid grid-cols-1 gap-6 pl-16 lg:grid-cols-2 lg:gap-16 lg:pl-0"
          >
            <span className="absolute top-0 left-0 grid size-12 place-items-center rounded-full border-2 border-gold bg-ink-900 font-heading text-xl text-gold-bright shadow-[0_0_24px_-6px_var(--color-gold)] lg:left-1/2 lg:-translate-x-1/2">
              {at + 1}
            </span>
            <div className={at % 2 ? "lg:order-2 lg:pl-12" : "lg:pr-12 lg:text-right"}>
              <h3 className="text-2xl text-gold-bright">{step.title}</h3>
              <p className="mt-3 text-lg text-parchment-dim">{step.body}</p>
            </div>
            <CodeBlock
              code={step.code}
              label={step.label}
              where={step.where}
              className={at % 2 ? "lg:order-1 lg:mr-12" : "lg:ml-12"}
            />
          </li>
        ))}
      </ol>
    </Section>
  );
}
