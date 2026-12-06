import { connection } from "next/server";
import { parseQuery, QueryError } from "@/lib/wand/query";
import { currentWandState } from "@/lib/wand/read";

/** `GET /api/wand?name=agent|apprentice&key=0x…`: the name, the key, and each L2's verdict. */
export async function GET(request: Request) {
  await connection();
  const headers = { "cache-control": "no-store" };
  try {
    const query = parseQuery(new URL(request.url).searchParams);
    return Response.json(await currentWandState(query), { headers });
  } catch (error) {
    const status = error instanceof QueryError ? 400 : 502;
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message }, { status, headers });
  }
}
