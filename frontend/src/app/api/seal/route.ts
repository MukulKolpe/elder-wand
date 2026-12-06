import { connection } from "next/server";
import { QueryError } from "@/lib/wand/query";
import { buildSeal } from "@/lib/wand/seal";

/**
 * `GET /api/seal?chain=<chain id>`: an unsigned transaction that checkpoints the Ethereum block
 * the L2 holds. The visitor's own wallet sends it; the site never signs anything.
 */
export async function GET(request: Request) {
  await connection();
  const headers = { "cache-control": "no-store" };
  try {
    const chainId = Number(new URL(request.url).searchParams.get("chain"));
    if (!Number.isInteger(chainId)) throw new QueryError("chain must be a chain id");
    return Response.json(await buildSeal(chainId), { headers });
  } catch (error) {
    const status = error instanceof QueryError ? 400 : 502;
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message }, { status, headers });
  }
}
