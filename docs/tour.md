# A tour

Three ways to see Elder Wand work, from nothing to install to running the whole flow, and a
three-minute walkthrough at the end.

## 1. Watch it, no wallet needed

Open [elder-wand-seven.vercel.app](https://elder-wand-seven.vercel.app), or run the site yourself:

```sh
bun install                 # at the repository root
cd frontend && bun run dev  # http://localhost:3000
```

- **`/`** tells the story: why one name beats a key on every chain, the five steps from an ENSv2
  role to a wallet's signature, the measured grant, revoke and expiry runs replayed on a timeline
  you can drag, and the code for each step of using it.
- **`/watch`** asks every L2 right now. Pick `agent.elderwand.eth` or `apprentice.elderwand.eth`,
  then a key: the master, a stranger, or any address you paste.
  - Each L2's card shows the Ethereum block it holds, how far behind it is, and its newest
    checkpoint as a wax seal.
  - The thread from the name to each wallet glows when the wallet accepts the key, frays when
    Ethereum has revoked it but the L2 has not caught up, and breaks when the wallet refuses.
  - The proof path walks the evidence that wallet just checked, from the block hash down to the
    key's role slot.
  - Leave the page open: the log records every change as the L2s catch up, block by block.

## 2. Try it with your own wallet

Connect any browser wallet from the header. On `/watch`:

| Try | Costs | What you see |
| --- | --- | --- |
| **Your key** | Nothing | Every wallet refuses it: `MissingRoles(0, 16777216)`, your key holds no role on the name |
| **Sign with the wand** | Nothing, it is a signature | Your wallet signs the wallet's EIP-712 message; the L2 wallet's `isValidSignature` answers `0xffffffff`, with the reason read from Ethereum |
| **Press the seal** | A little Base Sepolia or OP Sepolia ETH | Your transaction checkpoints the Ethereum block the L2 holds, and the seal presses again |
| **The owner's console** | Sepolia ETH | Only appears for the name's owner: grant the wand, take it back, or hire an apprentice for 5, 10 or 30 minutes |

## 3. Run it from the command line

Needs [Bun](https://bun.sh) and, for the contracts, [Foundry](https://book.getfoundry.sh/).

Ask an L2 whether a key holds the wand. No key or ETH needed:

```sh
cd prover
bun run wand prove --chain op-sepolia \
  --registry 0xe57152dd39038d55f045edf6769FE1ab75244764 \
  --label agent --account 0xCf337613F7029ea7146888E85fCA98295DA9CA8e
```

With testnet keys in `.env` (see each folder's `.env.example`), run the rest:

```sh
cd prover && bun run wand checkpoint --watch --interval 30   # a keeper
cd showcase && bun run serve                                  # an x402 API that sells spells
cd showcase && bun run pay                                    # the agent pays from its wallet
cd showcase && bun run apprentice                             # hire a key for one term
cd showcase && bun run revoke                                 # take the wand back, time each L2
```

Run each in its own terminal. The [showcase README](../showcase/README.md) shows the output of
each run, with links to every transaction.

```sh
cd contracts && make test     # Solidity, with recorded Sepolia proofs
bun test                      # in prover/, showcase/ and frontend/
```

## A three-minute walkthrough

| Time | Show | Say |
| --- | --- | --- |
| 0:00 | The home page hero | An agent with wallets on many chains has a key on each. Revoking it means a transaction per chain, and a leaked key keeps working wherever you forgot |
| 0:20 | The "How it works" stations | Here one ENSv2 name holds the wand. Every OP Stack L2 already carries Ethereum's block hash, so each wallet proves the name's role from Ethereum's own state. No bridge, no relayer |
| 0:45 | `/watch`, the master, then a stranger | Both L2s accept the master and refuse a stranger, live. The proof path is the exact evidence each wallet checked |
| 1:15 | `bun run pay` | A stock x402 API, the public facilitator and USDC see an ordinary ERC-1271 wallet. The payment settles; the agent's key holds no ETH |
| 1:45 | The owner's console, "Take it back" | One transaction on Ethereum. OP Sepolia frays first, Base Sepolia later, then both refuse. Measured: 3 and 8½ minutes |
| 2:20 | The lifecycle replay of the apprentice run | A hired apprentice's term ends to the second on every chain, with no transaction at all |
| 2:45 | The roadmap | Next: a registrar anyone can use, borrowing a wand for ten minutes, a hosted keeper, an npm package. The wand knows its master. So does the wallet |

A revocation takes minutes to reach both L2s, so record it with the page open and cut, or use the
replay on the home page.
