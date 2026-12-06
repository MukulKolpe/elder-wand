import { Section } from "./section";

const QUESTIONS = [
  {
    q: "Is this a bridge?",
    a: "No. Nothing is sent from Ethereum to the L2, and nobody relays anything. Every OP Stack chain already stores the hash of a recent Ethereum block in its L1Block contract. Elder Wand proves things against that hash, so it trusts exactly what the L2 already trusts.",
  },
  {
    q: "How quickly does a revocation take hold?",
    a: "As fast as each L2 takes in Ethereum blocks, plus the wallet's maxLag. In the live run OP Sepolia refused the revoked key after about three minutes and Base Sepolia after about eight and a half. Expiry needs no travel at all: both refused at the first look after the term ended.",
  },
  {
    q: "What does the keeper do, and do I have to trust it?",
    a: "It shows each L2's oracle the header of the Ethereum block that L2 holds, so there is always a recent state root to prove against. The oracle checks the header's hash against L1Block, so a keeper cannot lie. If keepers stop, wallets stop paying after an hour (maxAge) until anyone checkpoints again: they fail closed.",
  },
  {
    q: "What does it cost?",
    a: "A checkpoint is about 116k gas. A wallet's check is about 270k gas when the registry's storage root is cached for that checkpoint, and about 600k with the full account proof. The proof travels inside the signature, so x402 payments carry it in an HTTP header.",
  },
  {
    q: "Why ENSv2, and not a plain list of keys?",
    a: "Because names are already how people and agents are known on Ethereum, and ENSv2 gives every name roles and a term. Granting, revoking and lending power become things the name's owner already knows how to do, in a registry that any chain can prove.",
  },
  {
    q: "Can I use it with any L2?",
    a: "Any OP Stack chain, with no changes: the same contracts are at the same addresses on Base Sepolia and OP Sepolia. Other rollups that expose an L1 block hash on chain could do the same with a different oracle.",
  },
] as const;

/** Questions a careful reader would ask, opened one at a time. */
export function Faq() {
  return (
    <Section
      id="faq"
      kicker="Questions"
      title="What people ask"
      lead={<p>Short answers. The repository has the long ones.</p>}
    >
      <div className="mx-auto grid max-w-4xl gap-4">
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} className="panel group reveal rounded-2xl px-6 py-5 sm:px-8">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-xl text-parchment marker:hidden">
              <span className="font-heading tracking-wide">{q}</span>
              <span
                aria-hidden
                className="text-2xl text-gold transition-transform duration-300 group-open:rotate-45"
              >
                +
              </span>
            </summary>
            <p className="mt-4 text-lg text-parchment-dim">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
