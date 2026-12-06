# Elder Wand

The wand knows its master. So does the wallet.

Elder Wand lets an ENSv2 name on Ethereum control agent wallets on other chains. A wallet on an L2
accepts a signer only while the name still grants that signer a role. Remove the role in ENS and
the wallet stops obeying, on every chain. Let the name expire and it stops at that second, with no
transaction at all.

## How it works

1. Every OP-stack L2 already stores the latest Ethereum block hash.
2. A contract on the L2 records Ethereum's state root from that hash.
3. The wallet checks a storage proof of the name's ENSv2 role against that state root.

There is no bridge and no oracle. The L2 reads what ENS says from Ethereum's own state.

## Repository layout

| Folder | What it holds |
| --- | --- |
| `contracts/` | Solidity: proof verification, the L1 state oracle, the ENS role prover, the wallet |
| `prover/` | TypeScript that builds proofs and keeps the oracle up to date |
| `showcase/` | An x402 seller and a buyer agent that pays from a wallet |
| `frontend/` | The site: the story, and each wallet's verdict read live from every chain |
| `docs/` | Architecture, storage notes, threat model |

Folders appear as the work lands.

## Status

Work in progress, built for ETHGlobal Agentic Markets 2026. The code is unaudited and for testnets
only.

## Roadmap

- **Get your own wand.** An open ENSv2 registrar that gives anyone a free name, so a visitor can
  give the wand to their agent's key and create its wallets on every L2 from the site.
- **Borrow a wand for ten minutes.** A visitor is hired as an apprentice for a short term and signs
  with the wand on both L2s until the term ends.
- **An always-on keeper.** A hosted keeper that checkpoints each L2 every minute, so payments
  always have fresh state and revocations take hold without anyone checkpointing by hand.
- **A package for any agent.** The prover published to npm, and a proof endpoint on the site, so
  an agent needs only viem to pay from its wallet.
