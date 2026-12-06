import { DEPLOYMENT } from "@elder-wand/prover";
import Link from "next/link";
import { NEW_TAB } from "@/lib/links";
import { LogoMark } from "./logo-mark";
import { REPOSITORY } from "./site-header";

const BASE = "https://base-sepolia.blockscout.com/address";
const OP = "https://optimism-sepolia.blockscout.com/address";
const SEPOLIA = "https://eth-sepolia.blockscout.com/address";

const CONTRACTS = [
  { label: "Oracle", address: DEPLOYMENT.oracle },
  { label: "Verifier", address: DEPLOYMENT.verifier },
  { label: "Wallet factory", address: DEPLOYMENT.factory },
] as const;

const READING = [
  { label: "ENSv2 docs", href: "https://docs.ens.domains" },
  { label: "OP Stack L1Block", href: "https://specs.optimism.io/protocol/predeploys.html#l1block" },
  { label: "EIP-1186 storage proofs", href: "https://eips.ethereum.org/EIPS/eip-1186" },
  { label: "ERC-1271", href: "https://eips.ethereum.org/EIPS/eip-1271" },
  { label: "x402", href: "https://www.x402.org" },
] as const;

function Heading({ children }: { children: string }) {
  return <h2 className="label-caps text-gold">{children}</h2>;
}

const LINK =
  "text-parchment-dim underline-offset-4 transition-colors hover:text-gold hover:underline";

export function SiteFooter() {
  return (
    <footer className="relative z-10 mt-16 border-t border-gold/10 bg-ink-950/80">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 py-16 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <Link href="/" className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <span className="font-heading text-lg tracking-[0.25em] text-gold uppercase">
              Elder Wand
            </span>
          </Link>
          <p className="mt-5 max-w-md text-parchment-dim">
            One ENSv2 name on Ethereum commands an agent's wallets on every OP Stack L2. Each L2
            checks a storage proof against the Ethereum block it already holds. No bridge, no oracle
            network, no messages.
          </p>
          <p className="mt-5 label-caps text-parchment-faint">Open source · MIT</p>
        </div>
        <div>
          <Heading>Deployed contracts</Heading>
          <p className="mt-3 text-sm text-parchment-faint">
            Same address on Base Sepolia and OP Sepolia.
          </p>
          <ul className="mt-4 grid gap-3">
            {CONTRACTS.map((c) => (
              <li key={c.label}>
                <span className="text-parchment">{c.label}</span>{" "}
                <a href={`${BASE}/${c.address}`} className={LINK} {...NEW_TAB}>
                  Base
                </a>{" "}
                ·{" "}
                <a href={`${OP}/${c.address}`} className={LINK} {...NEW_TAB}>
                  OP
                </a>
              </li>
            ))}
            <li>
              <span className="text-parchment">Name registry</span>{" "}
              <a
                href={`${SEPOLIA}/0xe57152dd39038d55f045edf6769FE1ab75244764`}
                className={LINK}
                {...NEW_TAB}
              >
                Sepolia
              </a>
            </li>
          </ul>
        </div>
        <div>
          <Heading>Read further</Heading>
          <ul className="mt-4 grid gap-3">
            {READING.map((r) => (
              <li key={r.href}>
                <a href={r.href} className={LINK} {...NEW_TAB}>
                  {r.label}
                </a>
              </li>
            ))}
            <li>
              <a href={REPOSITORY} className={LINK} {...NEW_TAB}>
                The source on GitHub
              </a>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
