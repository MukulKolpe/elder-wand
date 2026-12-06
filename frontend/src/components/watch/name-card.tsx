import type { ReactNode, Ref } from "react";
import { NEW_TAB } from "@/lib/links";
import { cn } from "@/lib/utils";
import { blockText } from "@/lib/wand/chronicle";
import { shortAddress, type WandState } from "@/lib/wand/state";

/** The ring path's length, 2π × 82, less a little so the end does not touch the start. */
const RING_LENGTH = 512;
const REGISTRY_URL =
  "https://eth-sepolia.blockscout.com/address/0xe57152dd39038d55f045edf6769FE1ab75244764";

type Props = { state?: WandState; fallback: string; ref?: Ref<HTMLDivElement> };

function Fact({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-gold/10 py-2 last:border-0">
      <dt className="text-parchment-dim">{label}</dt>
      <dd className={cn("text-right font-mono", tone ?? "text-parchment")}>{children}</dd>
    </div>
  );
}

/** The name on Ethereum: a sigil with its name turning around it, and whether the key holds its wand. */
export function NameCard({ state, fallback, ref }: Props) {
  const name = state?.name ?? fallback;
  const ring = `${name.split(".").join(" · ")} · `.repeat(2);
  const ethereum = state && "holds" in state.ethereum ? state.ethereum : undefined;
  const ended = ethereum ? ethereum.expiry < ethereum.timestamp : false;
  const termEnds = ethereum
    ? new Date(ethereum.expiry * 1000).toISOString().slice(0, 16).replace("T", " ")
    : "…";

  return (
    <div
      ref={ref}
      className="panel relative z-10 mx-auto w-full max-w-md rounded-[2rem] p-8 text-center"
    >
      <div className="relative mx-auto size-52">
        <svg
          aria-hidden
          viewBox="0 0 200 200"
          className="absolute inset-0 animate-[spin_60s_linear_infinite]"
        >
          <defs>
            <path id="sigil-ring" d="M100,100 m-82,0 a82,82 0 1,1 164,0 a82,82 0 1,1 -164,0" />
          </defs>
          <circle
            cx="100"
            cy="100"
            r="95"
            fill="none"
            stroke="var(--color-gold)"
            strokeOpacity="0.3"
          />
          <circle
            cx="100"
            cy="100"
            r="70"
            fill="none"
            stroke="var(--color-gold)"
            strokeOpacity="0.15"
            strokeDasharray="2 6"
          />
          <text className="fill-gold/80 font-heading text-[11px] uppercase">
            <textPath href="#sigil-ring" textLength={RING_LENGTH} lengthAdjust="spacing">
              {ring}
            </textPath>
          </text>
        </svg>
        <div
          className={cn(
            "absolute inset-11 animate-breathe rounded-full blur-[2px]",
            ethereum?.holds === false
              ? "bg-[radial-gradient(circle,var(--color-ember)_0%,var(--color-ember-deep)_25%,transparent_70%)] opacity-60"
              : "bg-[radial-gradient(circle,var(--color-gold-bright)_0%,var(--color-gold)_22%,transparent_70%)] opacity-85",
          )}
        />
      </div>
      <p className="mt-6 label-caps text-parchment-faint">On Ethereum Sepolia</p>
      <h2 className="text-gilded mt-1 text-2xl sm:text-3xl">
        {name.split(".").map((part, at) => (
          <span key={part}>
            {at > 0 && (
              <>
                .<wbr />
              </>
            )}
            {part}
          </span>
        ))}
      </h2>

      <dl className="mt-6 text-left">
        <Fact label="Key asked about">{state ? shortAddress(state.key) : "…"}</Fact>
        <Fact
          label={`Holds the wand (${state?.role ?? "SET_RESOLVER"})`}
          tone={ethereum?.holds === false ? "text-ember" : "text-gold-bright"}
        >
          {ethereum ? (ethereum.holds ? "yes" : "no") : "…"}
        </Fact>
        <Fact label={ended ? "Term ended" : "Term ends"} tone={ended ? "text-ember" : undefined}>
          {termEnds}
        </Fact>
        <Fact label="Read at block">{ethereum ? blockText(ethereum.block) : "…"}</Fact>
      </dl>
      <a
        href={REGISTRY_URL}
        {...NEW_TAB}
        className="mt-5 inline-block text-parchment-dim underline-offset-4 hover:text-gold hover:underline"
      >
        The name's registry on Sepolia ↗
      </a>
    </div>
  );
}
