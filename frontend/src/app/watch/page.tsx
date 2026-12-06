import type { Metadata } from "next";
import { Legend } from "@/components/watch/legend";
import { WatchRoom } from "@/components/watch/watch-room";

export const metadata: Metadata = { title: "Watch the wand" };

const STEPS = [
  "Pick a name and a key. The master's key holds the wand; a stranger's holds nothing.",
  "This page asks each L2's verifier about that key, with a storage proof fetched fresh from the Ethereum block that L2 holds.",
  "Watch the threads, the seals and the log. Leave it open and the L2s catch up block by block.",
] as const;

export default function Watch() {
  return (
    <main className="mx-auto grid max-w-7xl grid-cols-1 gap-24 px-5 pb-24 sm:px-6">
      <header className="pt-16 text-center">
        <p className="label-caps text-parchment-faint">
          Live from Sepolia, Base Sepolia and OP Sepolia
        </p>
        <h1 className="text-gilded mt-4 text-5xl sm:text-6xl">Watch the wand</h1>
        <p className="mx-auto mt-6 max-w-3xl text-xl text-parchment-dim">
          Every check below is the one a wallet makes before it signs: does this key hold the wand
          on Ethereum, proved against the Ethereum block this L2 already knows? Nothing is cached
          and nothing is trusted.
        </p>
        <ol className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-4 text-left md:grid-cols-3">
          {STEPS.map((step, at) => (
            <li key={step} className="panel flex gap-4 rounded-2xl p-5">
              <span className="font-heading text-3xl text-gold">{at + 1}</span>
              <span className="text-parchment-dim">{step}</span>
            </li>
          ))}
        </ol>
      </header>

      <WatchRoom />
      <Legend />
    </main>
  );
}
