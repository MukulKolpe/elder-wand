import Link from "next/link";
import { ConnectButton } from "@/components/wallet/connect-button";
import { NEW_TAB } from "@/lib/links";
import { LogoMark } from "./logo-mark";

export const REPOSITORY = "https://github.com/MukulKolpe/elder-wand";

const LINKS = [
  { href: "/#how", label: "How it works", wide: true },
  { href: "/#use", label: "Use it", wide: true },
  { href: "/#built-on", label: "Built on", wide: true },
  { href: "/watch", label: "Watch live", wide: false },
] as const;

/** A sticky bar of dark glass, with a gold thread along its foot that grows as the page scrolls. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-gold/10 bg-ink-950/70 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3.5 sm:gap-6 sm:px-6">
        <Link href="/" className="group flex items-center gap-3">
          <LogoMark className="size-9 transition-transform duration-500 group-hover:rotate-[20deg]" />
          <span className="sr-only font-heading text-sm tracking-[0.2em] whitespace-nowrap text-gold uppercase min-[440px]:not-sr-only sm:text-base sm:tracking-[0.28em]">
            Elder Wand
          </span>
        </Link>
        <nav className="flex items-center gap-1 sm:gap-2">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className={
                link.wide
                  ? "hidden rounded-full px-4 py-2 font-heading text-sm tracking-[0.14em] text-parchment-dim uppercase transition-colors hover:bg-gold/10 hover:text-gold-bright lg:block"
                  : "rounded-full border border-gold/40 bg-gold/10 px-4 py-2 font-heading text-sm tracking-[0.14em] whitespace-nowrap text-gold-bright uppercase shadow-[0_0_24px_-8px_var(--color-gold)] transition-colors hover:bg-gold/20"
              }
            >
              {link.wide ? (
                link.label
              ) : (
                <>
                  <span className="sm:hidden">Watch</span>
                  <span className="hidden sm:inline">{link.label}</span>
                </>
              )}
            </Link>
          ))}
          <a
            href={REPOSITORY}
            {...NEW_TAB}
            className="hidden rounded-full px-3 py-2 font-heading text-sm tracking-[0.14em] text-parchment-dim uppercase transition-colors hover:text-gold-bright xl:block"
          >
            Code
          </a>
          <ConnectButton />
        </nav>
      </div>
      <div
        aria-hidden
        className="scroll-thread h-px origin-left bg-gradient-to-r from-gold-deep via-gold-bright to-gold shadow-[0_0_12px_var(--color-gold)]"
        style={{ transform: "scaleX(0)" }}
      />
    </header>
  );
}
