"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  type Address,
  type Chain,
  createPublicClient,
  createWalletClient,
  custom,
  getAddress,
  numberToHex,
  type PublicClient,
  type WalletClient,
} from "viem";

/** A browser wallet's EIP-1193 provider. */
export type Eip1193 = {
  request(args: { method: string; params?: unknown }): Promise<unknown>;
  on?(event: string, listener: (value: unknown) => void): void;
  removeListener?(event: string, listener: (value: unknown) => void): void;
};

/** A wallet that announced itself through EIP-6963, or the one at `window.ethereum`. */
export type Found = {
  info: { uuid: string; name: string; icon: string; rdns: string };
  provider: Eip1193;
};

type Connected = { found: Found; account: Address; chainId: number };

type WalletContext = {
  /** Every wallet the browser offers. */
  wallets: Found[];
  connected?: Connected;
  connect(found: Found): Promise<void>;
  disconnect(): void;
  /** Switches the wallet to `chain`, adding it if it does not know it, and returns clients there. */
  on(chain: Chain): Promise<{ wallet: WalletClient; reader: PublicClient; account: Address }>;
};

const Context = createContext<WalletContext | undefined>(undefined);
const REMEMBERED = "elder-wand:wallet";

const firstAccount = (accounts: unknown): Address | undefined =>
  Array.isArray(accounts) && typeof accounts[0] === "string" ? getAddress(accounts[0]) : undefined;

/** Puts `provider` on `chain`, asking it to add the chain when it does not know it yet. */
export async function switchChain(provider: Eip1193, chain: Chain) {
  const chainId = numberToHex(chain.id);
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
  } catch (error) {
    const code = (error as { code?: number }).code;
    const unknown = code === 4902 || /unrecognized|not added|unknown chain/i.test(String(error));
    if (!unknown) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId,
          chainName: chain.name,
          nativeCurrency: chain.nativeCurrency,
          rpcUrls: chain.rpcUrls.default.http,
          blockExplorerUrls: chain.blockExplorers ? [chain.blockExplorers.default.url] : [],
        },
      ],
    });
  }
}

/**
 * Finds the browser's wallets (EIP-6963, then `window.ethereum`), connects to the one the visitor
 * picks, follows its account and chain, and reconnects quietly to the same wallet next visit.
 * Nothing here holds a key: every signature and transaction is approved in the wallet itself.
 */
export function WalletProvider({ children }: { children: ReactNode }) {
  const [wallets, setWallets] = useState<Found[]>([]);
  const [connected, setConnected] = useState<Connected>();

  useEffect(() => {
    const found = new Map<string, Found>();
    const publish = () => setWallets([...found.values()]);
    const onAnnounce = (event: Event) => {
      const detail = (event as CustomEvent<Found>).detail;
      if (!detail?.info?.uuid || !detail.provider) return;
      found.set(detail.info.rdns || detail.info.uuid, detail);
      publish();
    };
    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    // A wallet that predates EIP-6963 only sets `window.ethereum`.
    const legacy = setTimeout(() => {
      const injected = (window as { ethereum?: Eip1193 }).ethereum;
      if (found.size > 0 || !injected) return;
      found.set("injected", {
        info: { uuid: "injected", name: "Browser wallet", icon: "", rdns: "injected" },
        provider: injected,
      });
      publish();
    }, 500);
    return () => {
      clearTimeout(legacy);
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
    };
  }, []);

  const adopt = useCallback(async (found: Found, accounts: unknown) => {
    const account = firstAccount(accounts);
    if (!account) return false;
    const chainId = Number(await found.provider.request({ method: "eth_chainId" }));
    setConnected({ found, account, chainId });
    localStorage.setItem(REMEMBERED, found.info.rdns);
    return true;
  }, []);

  // Reconnect without a prompt to the wallet chosen last time, if it still lets this site in.
  useEffect(() => {
    if (connected) return;
    const remembered = localStorage.getItem(REMEMBERED);
    const found = wallets.find((w) => w.info.rdns === remembered);
    if (!found) return;
    found.provider
      .request({ method: "eth_accounts" })
      .then((accounts) => adopt(found, accounts))
      .catch(() => undefined);
  }, [wallets, connected, adopt]);

  // Follow the wallet when the visitor changes account or chain in it.
  useEffect(() => {
    if (!connected) return;
    const { provider } = connected.found;
    const onAccounts = (accounts: unknown) => {
      const account = firstAccount(accounts);
      setConnected((was) => (was && account ? { ...was, account } : undefined));
    };
    const onChain = (chainId: unknown) =>
      setConnected((was) => (was ? { ...was, chainId: Number(chainId) } : was));
    provider.on?.("accountsChanged", onAccounts);
    provider.on?.("chainChanged", onChain);
    return () => {
      provider.removeListener?.("accountsChanged", onAccounts);
      provider.removeListener?.("chainChanged", onChain);
    };
  }, [connected]);

  const connect = useCallback(
    async (found: Found) => {
      const accounts = await found.provider.request({ method: "eth_requestAccounts" });
      if (!(await adopt(found, accounts))) throw new Error("The wallet shared no account.");
    },
    [adopt],
  );

  const disconnect = useCallback(() => {
    connected?.found.provider
      .request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] })
      .catch(() => undefined);
    localStorage.removeItem(REMEMBERED);
    setConnected(undefined);
  }, [connected]);

  const on = useCallback(
    async (chain: Chain) => {
      if (!connected) throw new Error("Connect a wallet first.");
      const { provider } = connected.found;
      if (connected.chainId !== chain.id) await switchChain(provider, chain);
      const transport = custom(provider);
      return {
        account: connected.account,
        wallet: createWalletClient({ account: connected.account, chain, transport }),
        reader: createPublicClient({ chain, transport }) as PublicClient,
      };
    },
    [connected],
  );

  const value = useMemo(
    () => ({ wallets, connected, connect, disconnect, on }),
    [wallets, connected, connect, disconnect, on],
  );
  return <Context value={value}>{children}</Context>;
}

export function useWallet(): WalletContext {
  const wallet = useContext(Context);
  if (!wallet) throw new Error("useWallet needs a WalletProvider above it");
  return wallet;
}

/** A wallet error in a sentence a visitor can act on. */
export function walletErrorText(error: unknown, gasChain?: string): string {
  const code = (error as { code?: number }).code;
  const text = error instanceof Error ? error.message : String(error);
  if (code === 4001 || /user rejected|user denied|rejected the request/i.test(text)) {
    return "You declined in your wallet. Nothing was sent.";
  }
  if (/insufficient funds/i.test(text)) {
    return `Your wallet needs a little ${gasChain ?? "testnet"} ETH to pay for gas.`;
  }
  const short = (error as { shortMessage?: string }).shortMessage;
  return short ?? text.split("\n")[0] ?? "Something went wrong.";
}
