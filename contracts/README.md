# Elder Wand contracts

Solidity for Elder Wand, built with [Foundry](https://book.getfoundry.sh/).

## What lives here

| Path | Purpose | Status |
| --- | --- | --- |
| `src/rlp/` | Strict RLP decoding for block headers and trie nodes | Done |
| `src/trie/` | Merkle-Patricia proofs of accounts and storage slots | Done |
| `src/oracle/` | Records Ethereum's state root on an L2 | Done |
| `src/ens/` | Reads ENSv2 roles and expiry from a storage proof | Done |
| `src/account/` | The wallet that obeys an ENSv2 name | Next |
| `script/` | Deployment | Planned |
| `test/` | Unit tests, with recorded Sepolia data in `test/fixtures/` | |

## How an L2 learns Ethereum's state

1. Every OP Stack chain keeps the hash of a recent Ethereum block in the `L1Block` predeploy at
   `0x4200000000000000000000000000000000000015`.
2. Anyone sends that block's header to `L1StateOracle.checkpoint`. The oracle hashes the header,
   compares the hash with `L1Block`, and records the state root and timestamp.
3. `StateProof` reads an account, then one of its storage slots, under that state root. The proof
   is the `eth_getProof` response for that block.

A view-only caller, such as an ERC-1271 signature check, can use `readCurrent` to check a header
against `L1Block` without recording it.

`L1Block` trails Ethereum's head. On 2026-12-06, Base Sepolia was about 25 blocks (5 minutes)
behind Sepolia and OP Sepolia about 5. A role revoked on Ethereum takes effect on the L2 after that
delay plus the next checkpoint.

## Gas

| Step | Gas |
| --- | --- |
| Checkpoint a Sepolia header (23 fields) | about 116k |
| Account proof and one storage proof (8 and 5 nodes) | about 350k |
| ENSv2 role check with all four proofs | about 645k |
| ENSv2 role check with a cached storage root | about 406k |

Measured by `test_GasOfACheckpoint`, `test_GasOfAFullRoleProof` and `test_GasSavedByTheCache`. Each
test fails if the cost grows past a set limit. The ENSv2 slots are described in
[docs/ens-storage.md](../docs/ens-storage.md).

## Fixtures

Every file in `test/fixtures/` is real Sepolia data:

- `sepolia-role-proof.json` is the `eth_getProof` response for the ENSv2 ETHRegistry at block
  12278857. It covers a role slot, a slot that was never written, and an address with no account.
- `sepolia-header.json` is the header of block 12278857. Foundry 1.5.0's `cast block --raw` leaves
  out the two newest header fields (`blockAccessListHash` and `slotNumber`), so the header was
  rebuilt from `cast block --json` and checked against the block hash.
- `sepolia-ens-name.json`, from block 12279140, holds a header and the proofs of one .eth name:
  its entry, its expiry, its owner's roles, and the empty role slot of an account with none.
  Tenderly's public Sepolia gateway served these proofs; publicnode only serves the head block.

## Usage

```sh
cp .env.example .env
make build
make test
make fmt
```

CI runs the same formatting, build and test steps from the repository root.

## Compiler

Solidity 0.8.30 targeting Cancun, with the optimizer on. Cancun is needed for `mcopy`, which every
supported L2 provides.
