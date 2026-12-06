import { type Address, getAddress, isAddress } from "viem";
import { NAME_KEYS, type NameKey, PRESETS, STRANGER } from "./state";

/** Which name to read, and which key to ask about. */
export type WandQuery = { name: NameKey; key: Address };

/** A query the API will not run, answered with a 400. */
export class QueryError extends Error {}

function isNameKey(value: string): value is NameKey {
  return (NAME_KEYS as readonly string[]).includes(value);
}

/**
 * Reads `?name=agent|apprentice&key=0x…`. The name defaults to `agent` and the key to the name's
 * first preset. Any casing of an address is accepted; it comes back checksummed.
 */
export function parseQuery(params: URLSearchParams): WandQuery {
  const name = params.get("name") ?? "agent";
  if (!isNameKey(name)) throw new QueryError(`unknown name "${name}": use agent or apprentice`);
  const key = params.get("key") ?? PRESETS[name][0]?.key ?? STRANGER;
  if (!isAddress(key, { strict: false })) throw new QueryError(`"${key}" is not an address`);
  return { name, key: getAddress(key) };
}

/** One cache entry per name and key. */
export function queryId(query: WandQuery): string {
  return `${query.name}:${query.key.toLowerCase()}`;
}
