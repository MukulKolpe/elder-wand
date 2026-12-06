import { connection } from "next/server";
import { getAddress, isAddress } from "viem";
import { powersOf } from "@/lib/wand/powers";

/** `GET /api/powers?key=0x…`: whether that key may give the wand or hire an apprentice. */
export async function GET(request: Request) {
  await connection();
  const headers = { "cache-control": "no-store" };
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!isAddress(key, { strict: false })) {
    return Response.json({ error: `"${key}" is not an address` }, { status: 400, headers });
  }
  try {
    return Response.json(await powersOf(getAddress(key)), { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json({ error: message }, { status: 502, headers });
  }
}
