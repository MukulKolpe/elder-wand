import { parseArgs } from "node:util";
import {
  type Address,
  BaseError,
  type Chain,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  type Hex,
  http,
  isAddress,
  isHex,
  keccak256,
  type PublicClient,
  toBytes,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia, optimismSepolia, sepolia } from "viem/chains";
import { verifierAbi } from "./abi";
import { AGENT, DEFAULT_PROOF_RPC, DEPLOYMENT, ETH_REGISTRY } from "./chains";
import { type BuiltEvidence, buildHeaderEvidence, buildLatestCheckpointEvidence } from "./evidence";
import { checkpointOnce, runKeeper } from "./keeper";
import { adminOf, REGISTRY_ROLES } from "./slots";

const USAGE = `Usage: bun run wand <command> [options]

Commands:
  prove       Prove an account's roles on an ENSv2 name and check them on an L2
  checkpoint  Record the Ethereum block an L2 holds in its oracle

prove options:
  --chain <base-sepolia|op-sepolia>   The L2 to check on (default base-sepolia)
  --registry <address>                The registry holding the name (default the .eth registry)
  --label <label> | --label-id <hex>  The name's label in that registry, or its id
  --account <address>                 The account whose roles are proved
  --roles <names or number>           Roles to require, e.g. SET_RESOLVER (default SET_RESOLVER)
  --max-age <seconds>                 The oldest Ethereum state accepted (default 3600)
  --max-lag <seconds>                 How far a checkpoint may trail the newest one (default 120)
  --checkpoint                        Prove against the oracle's latest checkpoint, not the header
  --print-evidence                    Print the ABI-encoded evidence

checkpoint options:
  --chain <base-sepolia|op-sepolia>   The L2 whose oracle to update (default base-sepolia)
  --registry <address>                Also cache this registry's storage root; repeatable
                                      (default the agent's registry)
  --watch                             Keep checkpointing
  --interval <seconds>                Time between rounds with --watch (default 60)

Environment: SEPOLIA_PROOF_RPC_URL, BASE_SEPOLIA_RPC_URL, OP_SEPOLIA_RPC_URL, and
KEEPER_PRIVATE_KEY for checkpoint.`;

const L2S: Record<string, { chain: Chain; rpcEnv: string }> = {
  "base-sepolia": { chain: baseSepolia, rpcEnv: "BASE_SEPOLIA_RPC_URL" },
  "op-sepolia": { chain: optimismSepolia, rpcEnv: "OP_SEPOLIA_RPC_URL" },
};

const ROLE_NAMES: Record<string, bigint> = {
  ...REGISTRY_ROLES,
  ...Object.fromEntries(
    Object.entries(REGISTRY_ROLES).map(([name, bit]) => [`${name}_ADMIN`, adminOf(bit)]),
  ),
  // Transfer exists only as an admin role.
  CAN_TRANSFER_ADMIN: adminOf(1n << 28n),
};

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function l1Client(): PublicClient {
  return createPublicClient({
    chain: sepolia,
    transport: http(process.env.SEPOLIA_PROOF_RPC_URL || DEFAULT_PROOF_RPC),
  });
}

function l2Of(name: string) {
  const l2 = L2S[name] ?? fail(`unknown chain ${name}; use ${Object.keys(L2S).join(" or ")}`);
  const client = createPublicClient({
    chain: l2.chain,
    transport: http(process.env[l2.rpcEnv] || undefined),
  });
  return { ...l2, client: client as PublicClient };
}

function parseRoles(value: string): bigint {
  if (/^(0x[0-9a-fA-F]+|[0-9]+)$/.test(value)) return BigInt(value);
  return value.split(",").reduce((bits, name) => {
    const bit = ROLE_NAMES[name.trim().toUpperCase()];
    if (bit === undefined) fail(`unknown role ${name}`);
    return bits | bit;
  }, 0n);
}

function namesOf(roles: bigint): string {
  const held = Object.entries(ROLE_NAMES).filter(([, bit]) => (roles & bit) === bit);
  return held.length ? held.map(([name]) => name).join(", ") : "none";
}

/** The verifier's revert reason, by name, or the error's first line. */
function reasonOf(error: unknown): string {
  if (error instanceof BaseError) {
    const reverted = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (reverted instanceof ContractFunctionRevertedError && reverted.data) {
      return `${reverted.data.errorName}(${(reverted.data.args ?? []).join(", ")})`;
    }
    return error.shortMessage;
  }
  return error instanceof Error ? error.message : String(error);
}

async function prove(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      chain: { type: "string", default: "base-sepolia" },
      registry: { type: "string", default: ETH_REGISTRY },
      label: { type: "string" },
      "label-id": { type: "string" },
      account: { type: "string" },
      roles: { type: "string", default: "SET_RESOLVER" },
      "max-age": { type: "string", default: "3600" },
      "max-lag": { type: "string", default: "120" },
      checkpoint: { type: "boolean", default: false },
      "print-evidence": { type: "boolean", default: false },
    },
  });
  const registry = values.registry as Address;
  const account = values.account as Address;
  if (!isAddress(registry)) fail("--registry must be an address");
  if (!values.account || !isAddress(account)) fail("--account must be an address");
  const labelIdHex = values["label-id"];
  if (labelIdHex !== undefined && !isHex(labelIdHex)) fail("--label-id must be hex");
  const labelId = labelIdHex
    ? BigInt(labelIdHex)
    : values.label
      ? BigInt(keccak256(toBytes(values.label)))
      : fail("give --label or --label-id");

  const l1 = l1Client();
  const l2 = l2Of(values.chain);
  const query = {
    registry,
    labelId,
    account,
    roleBitmap: parseRoles(values.roles),
    maxAge: BigInt(values["max-age"]),
    maxLag: BigInt(values["max-lag"]),
  };

  let built: BuiltEvidence;
  let kind = "";
  if (values.checkpoint) {
    const latest = await buildLatestCheckpointEvidence(l1, l2.client, {
      registry,
      labelId,
      account,
    }).catch((error) => fail(`no checkpoint to use on ${values.chain}: ${reasonOf(error)}`));
    built = latest;
    kind = latest.cachedRoot ? " (checkpoint, cached storage root)" : " (checkpoint)";
  } else {
    built = await buildHeaderEvidence(l1, l2.client, { registry, labelId, account });
  }

  console.log(`Ethereum block   ${built.l1Block}${kind}`);
  console.log(`roles held       0x${built.roles.toString(16)} (${namesOf(built.roles)})`);
  console.log(`name expires     ${new Date(Number(built.expiry) * 1000).toISOString()}`);
  console.log(`evidence         ${(built.evidence.length - 2) / 2} bytes`);
  if (values["print-evidence"]) console.log(built.evidence);

  const call = {
    address: DEPLOYMENT.verifier,
    abi: verifierAbi,
    functionName: "verify",
    args: [query, built.evidence],
    blockNumber: built.l2Block,
  } as const;
  try {
    await l2.client.readContract(call);
    const gas = await l2.client.estimateGas({
      to: DEPLOYMENT.verifier,
      data: encodeFunctionData(call),
      blockNumber: built.l2Block,
    });
    console.log(`${l2.chain.name}: the wand obeys (verify uses about ${gas} gas)`);
  } catch (error) {
    fail(`${l2.chain.name}: the wand won't obey: ${reasonOf(error)}`);
  }
}

async function checkpoint(argv: string[]) {
  const { values } = parseArgs({
    args: argv,
    options: {
      chain: { type: "string", default: "base-sepolia" },
      registry: { type: "string", multiple: true, default: [AGENT.registry] },
      watch: { type: "boolean", default: false },
      interval: { type: "string", default: "60" },
    },
  });
  const registries = values.registry as Address[];
  if (!registries.every((r) => isAddress(r))) fail("--registry must be an address");
  const key = process.env.KEEPER_PRIVATE_KEY;
  if (!key || !isHex(key)) fail("set KEEPER_PRIVATE_KEY to a funded testnet key");
  const l1 = l1Client();
  const l2 = l2Of(values.chain);
  const wallet = createWalletClient({
    account: privateKeyToAccount(key as Hex),
    chain: l2.chain,
    transport: http(process.env[l2.rpcEnv] || undefined),
  });

  const report = (result: Awaited<ReturnType<typeof checkpointOnce>> | Error) => {
    if (result instanceof Error) return console.error(`round failed: ${reasonOf(result)}`);
    console.log(
      result.txHash
        ? `${l2.chain.name}: checkpointed Ethereum block ${result.l1Block} in ${result.txHash}`
        : `${l2.chain.name}: Ethereum block ${result.l1Block} is already checkpointed`,
    );
    for (const { registry, txHash } of result.cachedRoots) {
      console.log(
        txHash
          ? `  cached the storage root of ${registry} in ${txHash}`
          : `  the storage root of ${registry} is already cached`,
      );
    }
  };

  if (!values.watch) return report(await checkpointOnce(l1, l2.client, wallet, { registries }));
  const intervalMs = Number(values.interval) * 1000;
  await runKeeper({ l1, l2: l2.client, wallet, intervalMs, registries, onRound: report });
}

const [command, ...rest] = process.argv.slice(2);
if (command === "prove") await prove(rest);
else if (command === "checkpoint") await checkpoint(rest);
else fail(USAGE);
