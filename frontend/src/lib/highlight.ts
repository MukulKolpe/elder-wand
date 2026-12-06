/**
 * Just enough syntax colouring for the guide's TypeScript, Solidity and shell snippets, with no
 * highlighter to ship. Tokens are coloured by kind; anything unrecognised stays plain.
 */

export type TokenKind = "comment" | "string" | "number" | "keyword" | "type" | "call" | "plain";
export type Token = { kind: TokenKind; text: string };

const KEYWORDS = new Set([
  "address",
  "async",
  "await",
  "bool",
  "bytes",
  "bytes4",
  "calldata",
  "const",
  "from",
  "function",
  "import",
  "let",
  "memory",
  "new",
  "return",
  "uint256",
]);

const PATTERN =
  /(\/\/[^\n]*|#[^\n]*)|("(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`)|\b(0x[0-9a-fA-F]+|\d[\d_]*n?)\b|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$]*)/g;

export function tokenize(code: string): Token[] {
  const tokens: Token[] = [];
  const push = (kind: TokenKind, text: string) => {
    const previous = tokens.at(-1);
    if (kind === "plain" && previous?.kind === "plain") previous.text += text;
    else tokens.push({ kind, text });
  };
  let last = 0;
  for (const match of code.matchAll(PATTERN)) {
    const at = match.index;
    if (at > last) push("plain", code.slice(last, at));
    const [text, comment, string, number, call, word] = match;
    if (comment) push("comment", text);
    else if (string) push("string", text);
    else if (number) push("number", text);
    else if (call) push(KEYWORDS.has(call) ? "keyword" : "call", text);
    else if (word && KEYWORDS.has(word)) push("keyword", text);
    else if (word && /^[A-Z]/.test(word)) push("type", text);
    else push("plain", text);
    last = at + text.length;
  }
  if (last < code.length) push("plain", code.slice(last));
  return tokens;
}
