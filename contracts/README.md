# Elder Wand contracts

Solidity for Elder Wand, built with [Foundry](https://book.getfoundry.sh/).

## What lives here

| Path | Purpose |
| --- | --- |
| `src/rlp/` | Strict RLP decoding for block headers and trie nodes |
| `src/trie/` | Merkle-Patricia proof verification |
| `src/oracle/` | Records Ethereum's state root on an L2 |
| `src/ens/` | Reads ENSv2 roles and expiry from a storage proof |
| `src/account/` | The wallet that obeys an ENSv2 name |
| `script/` | Deployment |
| `test/` | Unit tests, with recorded Sepolia proofs in `test/fixtures/` |

Folders appear as the work lands.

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
