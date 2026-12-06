# Elder Wand 🪄

The wand knows its master. So does the wallet.

Elder Wand lets an ENSv2 name on Ethereum control agent wallets on other chains. A wallet on an L2
accepts a signer only while the name still grants that signer a role. Remove the role in ENS and
the wallet stops obeying, on every chain. Let the name expire and it stops at that second, with no
transaction at all.

## Why

An AI agent that pays for things needs a wallet on every chain it works on, and today each wallet
trusts a key of its own. Handing an agent new authority, lending it for an hour, or taking it back
after a leak means one transaction per chain, and any chain you forget keeps trusting the old key.

With Elder Wand the authority lives in one place, an ENSv2 name, and every wallet reads it from
Ethereum's own state. One transaction on Ethereum changes who controls every wallet.

## How it works

1. Every OP-stack L2 already stores the latest Ethereum block hash.
2. A contract on the L2 records Ethereum's state root from that hash.
3. The wallet checks a storage proof of the name's ENSv2 role against that state root.

There is no bridge and no oracle. The L2 reads what ENS says from Ethereum's own state.

```mermaid
flowchart LR
    N["agent.elderwand.eth<br/>ENSv2 on Ethereum"] -- "block hash, already on every L2" --> O["L1StateOracle<br/>on each L2"]
    O -- "state root" --> V["EnsRoleVerifier"]
    K["agent key + storage proof"] --> W["WandAccount<br/>same address on every L2"]
    W -- "does this key hold the role?" --> V
    W -- "ERC-1271" --> X["USDC, x402, any contract"]
```

[docs/architecture.md](docs/architecture.md) walks through each step.

## Live on testnets

The name is on Sepolia; the contracts and wallets are on Base Sepolia and OP Sepolia, at the same
addresses on both, verified on Blockscout.

| | Address |
| --- | --- |
| `agent.elderwand.eth` registry (Sepolia) | [`0xe57152dd39038d55f045edf6769FE1ab75244764`](https://eth-sepolia.blockscout.com/address/0xe57152dd39038d55f045edf6769FE1ab75244764) |
| Agent key, holds the wand | `0xCf337613F7029ea7146888E85fCA98295DA9CA8e` |
| Agent wallet | [`0x326AA7cbE29c05F2F748d61C0C06969151e68B1f`](https://base-sepolia.blockscout.com/address/0x326AA7cbE29c05F2F748d61C0C06969151e68B1f) |
| Apprentice wallet | [`0xEDa9399b3f2E798d484CB41244E0D00187Ef7546`](https://base-sepolia.blockscout.com/address/0xEDa9399b3f2E798d484CB41244E0D00187Ef7546) |
| `L1StateOracle` | `0xD176Db95C8572CCB72719f81B24916E74Dfc59C1` |
| `EnsRoleVerifier` | `0xAe8b35bB517A63e4DE31D137f003ac2Dd663933E` |
| `WandFactory` | `0x0e4e763d7CE861A0063aED82488E838f438Ea8bd` |

## What was measured

All on 2026-12-06, with links to every transaction in the [showcase README](showcase/README.md).

| Run | Result |
| --- | --- |
| x402 payment from the wallet | The public x402.org facilitator, unmodified, settled 0.01 USDC from the wallet: 361,966 gas, and the agent's key holds no ETH |
| An apprentice hired for 15 minutes | OP Sepolia accepted it after 1m59s, Base Sepolia after 5m20s; at the end of the term both refused at once, with no transaction |
| The wand taken back | One `revokeRoles` on Sepolia; OP Sepolia refused from 3m06s, Base Sepolia from 8m29s |
| A role check on the L2 | About 408k gas with a cached storage root, 648k without |

## Try it

- **On the site:** `bun install`, then `cd frontend && bun run dev`. `/watch` asks every L2 about
  any key, live, and shows the proof each wallet checked. Connect a wallet to check your own key,
  sign with the wand for free, or press the seal.
- **From the command line:** `bun run wand prove` in [`prover/`](prover) asks an L2 about any key
  with no keys or ETH of your own; [`showcase/`](showcase) runs the payment, the apprentice and the
  revocation.

[docs/tour.md](docs/tour.md) has every step, and a three-minute walkthrough.

## Plug it in

An x402 seller, a facilitator and USDC need no change: they see an ordinary ERC-1271 wallet. An
agent swaps in one signer, `toWandSigner`. Any L2 contract can gate a function on an ENSv2 role
with one call to the verifier. See [docs/integrations.md](docs/integrations.md).

## Repository layout

| Folder | What it holds |
| --- | --- |
| `contracts/` | Solidity: proof verification, the L1 state oracle, the ENS role prover, the wallet |
| `prover/` | TypeScript that builds proofs and keeps the oracle up to date |
| `showcase/` | An x402 seller and a buyer agent that pays from a wallet |
| `frontend/` | The site: the story, and each wallet's verdict read live from every chain |
| `docs/` | Architecture, storage notes, threat model |

## Docs

| Page | What it covers |
| --- | --- |
| [Architecture](docs/architecture.md) | The pieces, the evidence, the check, and a payment end to end |
| [How authority moves](docs/lifecycle.md) | Grant, revoke and a term's end: what each L2 needs and how long it took |
| [Threat model](docs/threat-model.md) | What is trusted, each attack and what stops it, and what is left over |
| [Plugging it in](docs/integrations.md) | x402, agents, relayers, L2 contracts, your own name, a new L2 |
| [ENSv2 storage](docs/ens-storage.md) | The slots the proofs read and how they were found |
| [A tour](docs/tour.md) | Ways to try it, and a three-minute walkthrough |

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
