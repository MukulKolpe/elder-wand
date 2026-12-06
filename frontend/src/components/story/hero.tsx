import Link from "next/link";
import { InscribedTitle } from "@/components/magic/inscribed-title";
import { REPOSITORY } from "@/components/site/site-header";
import { Button } from "@/components/ui/button";
import { NEW_TAB } from "@/lib/links";
import { HeroScene } from "./hero-scene";

const FACTS = [
  { value: "1", label: "name on Ethereum" },
  { value: "2", label: "L2s live now" },
  { value: "0", label: "bridges or relayers" },
  { value: "1", label: "transaction to revoke" },
] as const;

const delay = (seconds: number) => ({ animationDelay: `${seconds}s` });

/**
 * The opening: what Elder Wand is in one line and a short paragraph, the ways in, and beside them
 * the idea as a live picture of the name and its wallets.
 */
export function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div className="mx-auto grid min-h-[calc(100dvh-4.5rem)] max-w-7xl grid-cols-1 items-center gap-14 px-5 pt-8 pb-16 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10">
        <div className="text-center lg:text-left">
          <p className="animate-rise label-caps text-parchment-dim">
            ENSv2 · storage proofs · every OP Stack L2
          </p>
          <InscribedTitle text="Elder Wand" className="mx-auto w-full max-w-xl lg:-ml-7" />
          <p
            className="animate-rise font-heading text-3xl leading-[1.15] text-parchment sm:text-[2.5rem]"
            style={delay(1.2)}
          >
            One ENS name.
            <span className="block text-gilded">Every agent wallet.</span>
            <span className="block text-gilded">Every L2.</span>
          </p>
          <p
            className="mx-auto mt-6 max-w-2xl animate-rise text-xl text-parchment-dim lg:mx-0"
            style={delay(1.5)}
          >
            Elder Wand puts an AI agent&apos;s wallets on many chains under a single ENSv2 name.
            Before a wallet signs, it checks a storage proof of Ethereum&apos;s own state: does this
            key hold the name&apos;s wand? Take the wand back once, on Ethereum, and every wallet
            refuses.{" "}
            <span className="text-parchment">No bridge, no relayer, no second transaction.</span>
          </p>
          <div
            className="mt-9 flex animate-rise flex-wrap justify-center gap-4 lg:justify-start"
            style={delay(1.8)}
          >
            <Button
              asChild
              size="lg"
              className="h-13 px-8 font-heading text-base tracking-[0.15em] uppercase shadow-[0_0_40px_-8px_var(--color-gold)]"
            >
              <Link href="/watch">Watch it live</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="h-13 px-8 font-heading text-base tracking-[0.15em] uppercase"
            >
              <Link href="/#how">How it works</Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="ghost"
              className="h-13 px-6 font-heading text-base tracking-[0.15em] text-parchment-dim uppercase"
            >
              <a href={REPOSITORY} {...NEW_TAB}>
                Code ↗
              </a>
            </Button>
          </div>
          <dl
            className="mx-auto mt-10 grid max-w-2xl animate-rise grid-cols-2 gap-y-6 sm:grid-cols-4 lg:mx-0"
            style={delay(2.1)}
          >
            {FACTS.map((f) => (
              <div
                key={f.label}
                className="flex flex-col-reverse border-gold/25 px-4 sm:border-l sm:first:border-l-0 sm:first:pl-0"
              >
                <dt className="mt-1 text-sm text-parchment-dim">{f.label}</dt>
                <dd className="font-heading text-4xl text-gilded">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="animate-rise" style={delay(0.2)}>
          <HeroScene />
        </div>
      </div>
    </section>
  );
}
