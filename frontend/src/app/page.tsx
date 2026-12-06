import Link from "next/link";
import { BuiltOn } from "@/components/story/built-on";
import { Faq } from "@/components/story/faq";
import { Guide } from "@/components/story/guide";
import { Hero } from "@/components/story/hero";
import { Journey } from "@/components/story/journey";
import { Lifecycle } from "@/components/story/lifecycle";
import { Roadmap } from "@/components/story/roadmap";
import { Flourish } from "@/components/story/section";
import { Why } from "@/components/story/why";
import { Button } from "@/components/ui/button";

/**
 * The story, in order: what it is, why, how, what it did live, how to use it, what it uses, the
 * questions it raises, and what comes next.
 */
export default function Home() {
  return (
    <main>
      <Hero />
      <Why />
      <Journey />
      <Lifecycle />
      <Guide />
      <BuiltOn />
      <Faq />
      <Roadmap />
      <section className="reveal mx-auto max-w-4xl px-6 pt-10 pb-28 text-center">
        <Flourish />
        <h2 className="text-gilded mt-6 text-4xl sm:text-5xl">See it hold, right now</h2>
        <p className="mx-auto mt-5 max-w-2xl text-xl text-parchment-dim">
          Ask both L2s, with fresh proofs, whether the agent's master still holds the wand. Then try
          a stranger's key and watch them refuse.
        </p>
        <Button
          asChild
          size="lg"
          className="mt-9 h-13 px-9 font-heading text-base tracking-[0.15em] uppercase shadow-[0_0_40px_-8px_var(--color-gold)]"
        >
          <Link href="/watch">Watch the wand</Link>
        </Button>
      </section>
    </main>
  );
}
