# Elder Wand prover

TypeScript that reads ENSv2 state on Ethereum and turns it into the evidence an Elder Wand
contract checks on an L2. It also keeps the L2 oracles up to date.

Built with [Bun](https://bun.sh) and [viem](https://viem.sh).

## What it does

1. Reads which Ethereum block the L2 holds, from the `L1Block` predeploy.
2. Fetches that block's header and rebuilds its RLP, checking it hashes to the block hash.
3. Reads the name's entry to find its access-control version, then fetches Merkle proofs of the
   entry, the expiry and the account's role slot with `eth_getProof`.
4. ABI-encodes all of it as `IEnsRoleVerifier.Evidence`.

## Header or checkpoint

Evidence comes in two kinds:

| Kind | Carries | Valid while | Use it for |
| --- | --- | --- | --- |
| Header | The header of the block the L2 holds now | The L2 still holds that block, often only one Ethereum slot | `eth_call`, pinned to the returned `l2Block` |
| Checkpoint | Only a block number the oracle has recorded | The block is within the caller's `maxAge`, and within `maxLag` of the newest checkpoint | Transactions, x402 payments |

The L2 moves to a newer Ethereum block every slot or so. A header-evidence transaction that lands
after that reverts with `HeaderNotCurrent`, which is why the keeper exists. Checkpoint evidence
that falls more than `maxLag` behind the newest checkpoint reverts with `SupersededState`, so a
revoked key cannot fall back on a checkpoint from before its revocation.

## Command line

```sh
cp .env.example .env    # then set KEEPER_PRIVATE_KEY to use checkpoint
bun install
bun run wand prove --chain base-sepolia --label-id 0xea23…0000 --account 0xfcaf…1400
bun run wand prove --chain op-sepolia --label-id 0xea23…0000 --account 0xfcaf…1400 --checkpoint
bun run wand checkpoint --chain base-sepolia
bun run wand checkpoint --chain op-sepolia --watch --interval 60
```

`prove` builds the evidence, prints the roles and expiry it shows, and asks the deployed
`EnsRoleVerifier` whether the account passes, with the limits `--max-age` and `--max-lag` (by
default the agent wallet's: 3600 and 120 seconds). It exits with 1 and the verifier's error if
not:

```
Ethereum block   12281148 (checkpoint)
roles held       0x0 (none)
Base Sepolia: the wand won't obey: MissingRoles(0, 16777216)
```

`checkpoint` records the block the L2 holds in its `L1StateOracle`, and skips a block that is
already recorded. It then caches the storage root of each `--registry` (by default the agent's)
at that block in the `EnsRoleVerifier`. Evidence for names in a cached registry leaves out the
account proof: about a third of the size and about 240k gas cheaper to check. With `--watch` it
keeps going and retries after a failed round.

## Signing as the wallet

`toWandSigner` returns `{ address, signTypedData }` where the address is the wallet. It hashes
the EIP-712 data, signs the wallet's `WandMessage` digest with the master key, and attaches
evidence, giving the `abi.encode(master, ecdsa, evidence)` that the wallet's `isValidSignature`
takes. That shape is what x402's `ClientEvmSigner` asks for, so x402 clients pay from the wallet
unchanged:

```ts
import { AGENT, checkpointEvidenceSource, toWandSigner } from "@elder-wand/prover";

const evidence = checkpointEvidenceSource(l1, l2, {
  registry: AGENT.registry,
  labelId: AGENT.labelId,
  account: agentKey.address,
});
const signer = toWandSigner({
  wallet: AGENT.wallet,
  chainId: baseSepolia.id,
  master: agentKey,
  evidence: async () => (await evidence()).evidence,
});
```

`showcase/` pays a real x402 API this way.

`signExecution` signs calls for the wallet's `executeWithSignature`, at its current nonce and with
a deadline. The master needs no gas: anyone may send the signature, and may refresh the evidence
inside it first. `wandExecutionDigest` matches the wallet's `executionDigest`, checked against the
deployed wallet in the tests.

## Writing to the agent registry

`src/registry.ts` sends the ENSv2 transactions the showcase uses, as the owner of `elderwand.eth`:

| Function | Registry call | What it does |
| --- | --- | --- |
| `hire` | `unregister` if a term is running, then `register` | Makes a key the name's owner for one term, holding only the wand role |
| `revokeRoles` | `revokeRoles` | Takes the wand from a key |
| `grantRoles` | `grantRoles` | Gives it back |

Each one simulates first, so the registry's error shows before any gas is spent.

## As a library

```ts
import {
  buildCheckpointEvidence,
  buildHeaderEvidence,
  buildLatestCheckpointEvidence,
  checkpointOnce,
  hire,
  signExecution,
  toWandSigner,
} from "@elder-wand/prover";
```

`src/slots.ts` mirrors `contracts/src/ens/EnsSlots.sol`, and `src/chains.ts` holds the deployed
addresses, which a test keeps in step with `contracts/deployments/`.

## Proof RPC

The L2s trail Ethereum's head by up to about 25 blocks, and public Sepolia nodes only prove recent
blocks. `SEPOLIA_PROOF_RPC_URL` defaults to Tenderly's public gateway, which served proofs up to
about 40 blocks behind the head and refused older ones ("distance to target block exceeds maximum
proof window"); the other public nodes tried refused at 100. So evidence from a checkpoint can
only be fetched for a few minutes after it is made. Run the keeper every 30 seconds, or use an
archive node. `checkpointEvidenceSource` fetches once per checkpoint and reuses the result.

## Checks

```sh
bun run check       # Biome formatting and lint
bun run typecheck
bun test
```

The tests run offline against the recorded Sepolia data in `contracts/test/fixtures/`. CI runs
the same three steps.
