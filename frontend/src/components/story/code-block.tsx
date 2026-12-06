import { type TokenKind, tokenize } from "@/lib/highlight";
import { cn } from "@/lib/utils";

const TONE: Record<TokenKind, string> = {
  comment: "text-parchment-faint italic",
  string: "text-verdigris",
  number: "text-ember",
  keyword: "text-moon",
  type: "text-gold",
  call: "text-gold-bright",
  plain: "text-parchment",
};

type Props = { code: string; label: string; where: string; className?: string };

/** A snippet on dark glass, with where it runs and what it is written in. */
export function CodeBlock({ code, label, where, className }: Props) {
  return (
    <figure
      className={cn("overflow-hidden rounded-2xl border border-gold/20 bg-ink-950/85", className)}
    >
      <figcaption className="flex items-center justify-between gap-4 border-b border-gold/10 px-5 py-3">
        <span className="flex gap-1.5" aria-hidden>
          <span className="size-2.5 rounded-full bg-ember/70" />
          <span className="size-2.5 rounded-full bg-gold/70" />
          <span className="size-2.5 rounded-full bg-verdigris/70" />
        </span>
        <span className="font-mono text-sm text-parchment-dim">{label}</span>
        <span className="rounded-full border border-moon/30 px-3 py-0.5 text-sm text-moon">
          {where}
        </span>
      </figcaption>
      <pre className="overflow-x-auto p-5 font-mono text-[0.9rem] leading-7">
        <code>
          {tokenize(code).map((token, at) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: tokens are fixed for a given snippet.
            <span key={at} className={TONE[token.kind]}>
              {token.text}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}
