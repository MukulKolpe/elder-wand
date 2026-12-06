import type { Metadata, Viewport } from "next";
import { DriftingDust } from "@/components/magic/drifting-dust";
import { WandTrail } from "@/components/magic/wand-trail";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { WalletProvider } from "@/components/wallet/wallet-provider";
import { fontVariables } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Elder Wand", template: "%s · Elder Wand" },
  description:
    "An ENSv2 name on Ethereum commands agent wallets on other chains. Each L2 checks a storage " +
    "proof of the name's roles against the Ethereum block it already holds.",
};

export const viewport: Viewport = {
  themeColor: "#05060c",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <DriftingDust />
        <WalletProvider>
          <SiteHeader />
          <div className="relative z-10">{children}</div>
          <SiteFooter />
        </WalletProvider>
        <WandTrail />
      </body>
    </html>
  );
}
