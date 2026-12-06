import { Section } from "./section";

const STEPS = [
  {
    tag: "Open registrar",
    title: "Get your own wand",
    body: "Claim a free name from an open ENSv2 registrar, give the wand to your agent's key and create its wallets on every L2, all from this site.",
  },
  {
    tag: "Name terms",
    title: "Borrow a wand for ten minutes",
    body: "A visitor is hired as an apprentice for a short term, signs with the wand on both L2s, and watches the term end everywhere at the same second.",
  },
  {
    tag: "Keeper",
    title: "An always-on keeper",
    body: "A hosted keeper checkpoints each L2 every minute, so payments always have fresh state and a revocation takes hold without anyone pressing the seal.",
  },
  {
    tag: "npm",
    title: "A package for any agent",
    body: "The prover on npm, with toWandSigner for viem and x402, and a proof endpoint, so an agent needs nothing but viem to pay from its wallet.",
  },
] as const;

/** What comes next, as four stops along one thread. */
export function Roadmap() {
  return (
    <Section
      id="next"
      kicker="Roadmap"
      title="What comes next"
      lead={
        <p>
          Today one agent and its apprentice hold the wand. These steps open it to anyone with an
          agent.
        </p>
      }
    >
      <div className="relative">
        <div
          aria-hidden
          className="absolute top-7 bottom-7 left-7 border-l border-dashed border-gold/40 lg:right-[12.5%] lg:bottom-auto lg:left-[12.5%] lg:border-t lg:border-l-0"
        />
        <ol className="relative grid grid-cols-1 gap-12 lg:grid-cols-4 lg:gap-6">
          {STEPS.map((step, i) => (
            <li
              key={step.title}
              className="reveal flex gap-6 lg:flex-col lg:items-center lg:text-center"
            >
              <span className="flex size-14 shrink-0 items-center justify-center rounded-full border border-gold/50 bg-ink-900 font-heading text-xl text-gold-bright shadow-[0_0_30px_-6px_var(--color-gold)]">
                {i + 1}
              </span>
              <div>
                <p className="label-caps text-moon">{step.tag}</p>
                <h3 className="mt-2 text-2xl text-parchment">{step.title}</h3>
                <p className="mt-3 text-lg text-parchment-dim">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}
