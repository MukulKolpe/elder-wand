import { connection } from "next/server";
import { QueryError } from "@/lib/wand/query";
import { checkSignature, parseSignatureCheck } from "@/lib/wand/signature";

/**
 * `POST /api/signature` with `{ name, chainId, hash, signer, ecdsa }`: whether the name's wallet on
 * that L2 accepts the signature, checked with a fresh proof in a free `eth_call`.
 */
export async function POST(request: Request) {
  await connection();
  const headers = { "cache-control": "no-store" };
  try {
    const check = parseSignatureCheck(await request.json().catch(() => undefined));
    return Response.json(await checkSignature(check), { headers });
  } catch (error) {
    const status = error instanceof QueryError ? 400 : 502;
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message }, { status, headers });
  }
}
