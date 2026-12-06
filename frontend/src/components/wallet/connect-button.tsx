"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { shortAddress } from "@/lib/wand/state";
import { type Found, useWallet, walletErrorText } from "./wallet-provider";

const PILL =
  "flex items-center gap-2 rounded-full border px-4 py-2 font-heading text-sm tracking-[0.14em] whitespace-nowrap uppercase transition-colors";
const ITEM =
  "flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-base text-parchment transition-colors hover:bg-gold/10";

function WalletIcon({ found }: { found: Found }) {
  return found.info.icon ? (
    // biome-ignore lint/performance/noImgElement: wallets announce their icon as a data URI.
    <img src={found.info.icon} alt="" className="size-7 rounded-md" />
  ) : (
    <span className="flex size-7 items-center justify-center rounded-md bg-gold/15 text-gold">
      ✦
    </span>
  );
}

/**
 * Connects a browser wallet. Once connected it shows the account, with a way to ask the L2s about
 * that key and to disconnect. The menu is a native popover, so Escape and a click outside close it.
 */
export function ConnectButton() {
  const { wallets, connected, connect, disconnect } = useWallet();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const choose = async (found: Found) => {
    setBusy(true);
    setError(undefined);
    try {
      await connect(found);
      document.getElementById("wallet-menu")?.hidePopover();
    } catch (failure) {
      setError(walletErrorText(failure));
    }
    setBusy(false);
  };

  return (
    <>
      <button
        type="button"
        popoverTarget="wallet-menu"
        className={cn(
          PILL,
          connected
            ? "border-verdigris/40 bg-verdigris/10 text-parchment hover:bg-verdigris/20"
            : "border-gold/30 text-parchment-dim hover:border-gold/60 hover:text-gold-bright",
        )}
      >
        {connected ? (
          <>
            <span className="size-2 rounded-full bg-verdigris shadow-[0_0_10px_var(--color-verdigris)]" />
            <span className="font-mono text-sm tracking-normal normal-case">
              {shortAddress(connected.account)}
            </span>
          </>
        ) : busy ? (
          "Connecting…"
        ) : (
          "Connect"
        )}
      </button>
      <div
        id="wallet-menu"
        popover="auto"
        className="panel fixed inset-auto top-20 right-4 m-0 w-80 max-w-[calc(100vw-2rem)] rounded-2xl p-3 text-parchment sm:right-6"
      >
        {connected ? (
          <div className="grid gap-1">
            <p className="px-4 pt-2 pb-3 text-sm text-parchment-dim">
              Connected with {connected.found.info.name} as{" "}
              <span className="font-mono text-parchment">{shortAddress(connected.account)}</span>
            </p>
            <a href={`/watch?name=agent&key=${connected.account}`} className={ITEM}>
              <span className="text-gold">✦</span> Ask the L2s about my key
            </a>
            <button
              type="button"
              onClick={() => {
                disconnect();
                document.getElementById("wallet-menu")?.hidePopover();
              }}
              className={ITEM}
            >
              <span className="text-ember">×</span> Disconnect
            </button>
          </div>
        ) : wallets.length > 0 ? (
          <div className="grid gap-1">
            <p className="px-4 pt-2 pb-3 text-sm text-parchment-dim">
              Connect to ask about your key, press a seal, or sign with the wand. Nothing is sent
              without your approval in the wallet.
            </p>
            {wallets.map((found) => (
              <button
                key={found.info.uuid}
                type="button"
                disabled={busy}
                onClick={() => choose(found)}
                className={ITEM}
              >
                <WalletIcon found={found} />
                {found.info.name}
              </button>
            ))}
          </div>
        ) : (
          <p className="p-4 text-parchment-dim">
            No browser wallet found. Install one, such as MetaMask or Rabby, to connect.
          </p>
        )}
        {error && <p className="px-4 pt-2 pb-1 text-sm text-ember">{error}</p>}
      </div>
    </>
  );
}
