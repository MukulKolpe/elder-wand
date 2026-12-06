import { Cinzel, JetBrains_Mono, Literata, Pinyon_Script } from "next/font/google";

/** Inscriptional capitals, for headings and labels. */
const cinzel = Cinzel({ subsets: ["latin"], variable: "--font-cinzel", display: "swap" });

/** A book face drawn for screens, for everything that is read. */
const literata = Literata({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-literata",
  display: "swap",
});

/** For addresses, hashes, block numbers and code. */
const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

/** A hand, for the title the wand writes. */
const pinyon = Pinyon_Script({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-pinyon",
  display: "swap",
});

/** The class names that define every font variable `globals.css` reads. */
export const fontVariables = [cinzel, literata, jetbrains, pinyon].map((f) => f.variable).join(" ");
