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
| Checkpoint | Only a block number the oracle has recorded | The caller's `maxAge` allows it | Transactions, x402 payments |

The L2 moves to a newer Ethereum block every slot or so. A header-evidence transaction that lands
after that reverts with `HeaderNotCurrent`, which is why the keeper exists.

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
`EnsRoleVerifier` whether the account passes. It exits with 1 and the verifier's error if not:

```
Ethereum block   12281148 (checkpoint)
roles held       0x0 (none)
Base Sepolia: the wand won't obey: MissingRoles(0, 16777216)
```

`checkpoint` records the block the L2 holds in its `L1StateOracle`, and skips a block that is
already recorded. With `--watch` it keeps going and retries after a failed round.

## As a library

```ts
import { buildCheckpointEvidence, buildHeaderEvidence, checkpointOnce } from "@elder-wand/prover";
```

`src/slots.ts` mirrors `contracts/src/ens/EnsSlots.sol`, and `src/chains.ts` holds the deployed
addresses, which a test keeps in step with `contracts/deployments/`.

## Proof RPC

The L2s trail Ethereum's head by up to about 25 blocks, and some public Sepolia nodes only prove
the head block. `SEPOLIA_PROOF_RPC_URL` defaults to Tenderly's public gateway, which served
proofs for blocks well behind the head in testing.

## Checks

```sh
bun run check       # Biome formatting and lint
bun run typecheck
bun test
```

The tests run offline against the recorded Sepolia data in `contracts/test/fixtures/`. CI runs
the same three steps.
