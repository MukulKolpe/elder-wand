# Elder Wand showcase

An API that sells spells for USDC through [x402](https://x402.org), and an agent that buys them
from its Elder Wand wallet. Neither side knows anything about Elder Wand: the API uses the stock
x402 Hono middleware, payments go through the public x402 facilitator, and the agent uses the
stock x402 fetch client. Only the signer is different.

## What happens on a payment

1. The agent asks for `GET /spell` and gets `402 Payment Required`: 0.01 USDC on Base Sepolia.
2. x402 builds a USDC `transferWithAuthorization` from the agent's wallet and asks the signer to
   sign it.
3. The signer is `toWandSigner` from the prover. Its address is the wallet, not a key. It signs
   with the agent's key and attaches proof that the key holds `SET_RESOLVER` on
   `agent.elderwand.eth`, from the newest Ethereum block checkpointed on Base Sepolia.
4. The facilitator calls the wallet's `isValidSignature` (ERC-1271). The wallet checks the proof
   against Ethereum's state and accepts.
5. The facilitator settles: USDC calls `isValidSignature` again and moves the money. The
   facilitator pays the gas, so the agent's key never holds ETH.

Revoke the role on Ethereum and step 4 fails on every chain, once the L2 has seen the revocation,
a keeper has checkpointed it, and the wallet's `maxLag` of two minutes has passed. Measured live,
OP Sepolia refused from about 3 minutes after the revoking block and Base Sepolia from about 8½.
Until then the agent can still pay with evidence from an earlier checkpoint; after it, the wallet
refuses that evidence with `SupersededState`. See [Revoking the wand](#revoking-the-wand).

## Run it

You need `AGENT_PRIVATE_KEY` (the key holding the wand) in `.env`, a wallet with Base Sepolia
USDC, and a keeper with a funded `KEEPER_PRIVATE_KEY` in `prover/.env`.

```sh
# Terminal 1: keep the newest checkpoint fresh and cache the agent registry's storage root
cd prover && bun run wand checkpoint --watch --interval 30

# Terminal 2: the API, on http://localhost:4020
cd showcase && bun run serve

# Terminal 3: the agent pays for a spell
cd showcase && bun run pay
```

```
agent.elderwand.eth pays from 0x326AA7cbE29c05F2F748d61C0C06969151e68B1f (1 USDC)
newest checkpoint: Ethereum block 12281513, 348 s old
evidence 2272 bytes
200 {"spell":"Knot of Borrowed Hands","effect":"Lends your will to another, until you untie it."}
paid in 0xf9566e8fd02e5eed08119003c71607e0db2268161e17f3f100a33821b8c49e9b on eip155:84532
wallet now holds 0.99 USDC
```

`bun run pay <url>` pays any x402 endpoint that takes USDC on Base Sepolia.

## Live on Base Sepolia, 2026-12-06

| Payment | From wallet | Settled by | Gas |
| --- | --- | --- | --- |
| [`0x4aeb27e2…5ffd`](https://base-sepolia.blockscout.com/tx/0x4aeb27e2262112eb2a0b49134d95f14a58316331031eb3d095723fecc9375ffd) | `0x4AD2…D021` (no `maxLag`) | x402.org facilitator `0xd407…f1bf` | 358,482 |
| [`0x57aef286…8077`](https://base-sepolia.blockscout.com/tx/0x57aef286ada819581c2af50fad6425710f864d087424f1e9ebd07f5eafa48077) | `0x4AD2…D021` (no `maxLag`) | x402.org facilitator `0xd407…f1bf` | 358,482 |
| [`0xf9566e8f…9e9b`](https://base-sepolia.blockscout.com/tx/0xf9566e8fd02e5eed08119003c71607e0db2268161e17f3f100a33821b8c49e9b) | `0x326A…8B1f` | x402.org facilitator `0xd407…f1bf` | 361,966 |

Each moved 0.01 USDC from the wallet to the owner of `elderwand.eth`. The `maxLag` check costs
the current wallet about 3.5k more gas per payment.

## An apprentice for one term

```sh
cd showcase && bun run apprentice     # --minutes 15 --every 90 --budget 0.1
```

Needs `OWNER_PRIVATE_KEY`, the key that owns `elderwand.eth`, as well as `AGENT_PRIVATE_KEY`.

1. A new key is made in memory and hired: one `register` makes it the owner of
   `apprentice.elderwand.eth` for 15 minutes, holding only `SET_RESOLVER`. A term still running
   is ended first with `unregister`.
2. `agent.elderwand.eth` funds its apprentice from its own wallet. Its key signs
   `executeWithSignature` for a USDC transfer and the owner's key sends it, so the agent's key
   still holds no ETH.
3. Each round checkpoints both L2s, as a keeper would, and the apprentice buys a spell whenever
   its wallet on Base Sepolia obeys it.
4. The run stops once both wallets refuse it after the term.

Live on 2026-12-06, trimmed:

```
10:14:17 +0m00s  a new apprentice 0x815ac024E844d1D038e23BCFc4617071a8eEA50c; its key lives only in this process
10:14:51 +0m34s  ended the last apprentice's term first: 0xbb3e6d5d…a94e
10:14:51 +0m34s  hired in Ethereum block 12281677: 0xbdcbfe36…b0da
10:14:51 +0m34s  apprentice.elderwand.eth is its until 10:29:12 UTC
10:14:58 +0m41s  agent.elderwand.eth paid 0.1 USDC into its wallet: 0xad7da2b6…36f2
10:15:08 +0m51s  Base Sepolia: checkpoint 12281652 is from before the hire | OP Sepolia: checkpoint 12281672 is from before the hire
10:16:47 +2m30s  Base Sepolia: checkpoint 12281661 is from before the hire | OP Sepolia: obeys (checkpoint 12281680)
10:20:08 +5m51s  Base Sepolia: obeys (checkpoint 12281677) | OP Sepolia: obeys (checkpoint 12281697)
10:20:11 +5m54s    paid 0.01 USDC for "Ward of the Quiet Ledger": 0x3e3c2408…880a
...
10:28:58 +14m41s  Base Sepolia: obeys (checkpoint 12281716) | OP Sepolia: obeys (checkpoint 12281736)
10:29:00 +14m43s    paid 0.01 USDC for "Ward of the Quiet Ledger": 0x40a5b49b…8105
10:29:33 +15m16s  Base Sepolia: NameExpired(1796552952) | OP Sepolia: NameExpired(1796552952)
10:29:33 +15m16s  the term is over: both wallets refuse the apprentice, and no transaction ended it
10:29:33 +15m16s  Base Sepolia saw the hire +5m20s after it
10:29:33 +15m16s  OP Sepolia saw the hire +1m59s after it
10:29:33 +15m16s  the term ended 10:29:12 UTC; 5 spells bought; 0.05 USDC stays in the wallet
```

| Step | Chain | Transaction |
| --- | --- | --- |
| End the last term (`unregister`) | Sepolia | [`0xbb3e6d5d…a94e`](https://eth-sepolia.blockscout.com/tx/0xbb3e6d5dab46c72182a2f580764146edfd7651d952623dcd9be2ba51b988a94e) |
| Hire for 15 minutes (`register`) | Sepolia | [`0xbdcbfe36…b0da`](https://eth-sepolia.blockscout.com/tx/0xbdcbfe364d8c144ad083a0160e0773573c63b62a0a7b5ddd3fc4c1823cdeb0da) |
| The agent funds its apprentice (`executeWithSignature`) | Base Sepolia | [`0xad7da2b6…36f2`](https://base-sepolia.blockscout.com/tx/0xad7da2b6daaeeceb4638474b25b590342f20a415f8db1382889bc4f265e036f2) |
| First spell | Base Sepolia | [`0x3e3c2408…880a`](https://base-sepolia.blockscout.com/tx/0x3e3c24089729643203c10e07d8d6f20c6ee6b6234698156454432e825a42880a) |
| Last spell, 12 s before the end | Base Sepolia | [`0x40a5b49b…8105`](https://base-sepolia.blockscout.com/tx/0x40a5b49b199334d30b6dc83fa5958eb55d1112b11bf73893294f43fc17748105) |

The `unregister` cost 163k gas and the `register` 398k on Sepolia; the funding cost 352k on Base
Sepolia, paid by the owner's key.

A hire reaches each L2 at that L2's lag, and the run sees it at its next round: about 2 minutes on
OP Sepolia, 5 on Base Sepolia. The end needs nothing to travel. The verifier compares the expiry
it proved with the L2's own clock, so both wallets refused at the first look after 10:29:12, from
the same checkpoints that had obeyed a minute before. What is left in the wallet stays there for
the next apprentice.

One payment in this run came back `402` although the verifier had just accepted its evidence,
most likely because the facilitator checked it on a node that had not yet seen the checkpoint
recorded seconds before. The run now tries a refused payment once more, four seconds later.

## Revoking the wand

```sh
cd showcase && bun run revoke     # --every 30; add --keep-revoked to leave it revoked
```

Needs `OWNER_PRIVATE_KEY` and `AGENT_PRIVATE_KEY`.

1. Both L2s are checkpointed and the agent buys a spell, to show its wallet obeys.
2. The owner removes `SET_RESOLVER` from the agent's key on `agent.elderwand.eth`: one
   `revokeRoles` on Sepolia.
3. Each round checkpoints both L2s and the agent builds fresh evidence. When the wallet refuses
   it, the agent falls back on the newest evidence the wallet accepted before. While either works
   on Base Sepolia, the agent buys a spell.
4. Once both wallets refuse, one last payment shows the refusal and `grantRoles` gives the wand
   back.

Live on 2026-12-06, trimmed. From the revocation on, the second column counts from the revoking
block, 10:30:48 UTC:

```
10:30:37 +0m19s  paid 0.01 USDC for "Mirror of Plain Proof": 0x912957b8…d274
10:30:52 +0m04s  revoked the agent's wand in Ethereum block 12281750: 0x4a0ba20d…0710
10:31:32 +0m44s  Base Sepolia holds 12281728; checkpoint 12281727: obeys
10:31:38 +0m50s    the agent still paid: 0x79d5e397…4fbf
10:31:40 +0m52s  OP Sepolia holds 12281748; checkpoint 12281747: obeys
10:32:23 +1m35s  OP Sepolia holds 12281751 (revoked); checkpoint 12281751: MissingRoles(0, 16777216); falls back on 12281747: obeys
10:34:00 +3m12s  OP Sepolia holds 12281758 (revoked); checkpoint 12281757: MissingRoles(0, 16777216); falls back on 12281747: SupersededState(1796553000, 1796553144, 120)
...
10:36:59 +6m11s  Base Sepolia holds 12281750 (revoked); checkpoint 12281750: MissingRoles(0, 16777216); falls back on 12281748: obeys
10:37:00 +6m12s    the agent still paid: 0x9c9abe11…c411
...
10:38:36 +7m48s  Base Sepolia holds 12281757 (revoked); checkpoint 12281756: MissingRoles(0, 16777216); falls back on 12281748: obeys
10:38:37 +7m49s    the agent still paid: 0x6b2225f2…f606
10:39:19 +8m31s  Base Sepolia holds 12281761 (revoked); checkpoint 12281760: MissingRoles(0, 16777216); falls back on 12281748: SupersededState(1796553012, 1796553180, 120)
10:39:26 +8m38s  payment refused: 402 invalid_exact_evm_signature (tried 2 times)
10:39:26 +8m38s  Base Sepolia: saw the revocation +6m09s, checkpointed it +6m09s, last obeyed +7m44s, refused from +8m29s
10:39:26 +8m38s  OP Sepolia: saw the revocation +1m30s, checkpointed it +1m30s, last obeyed +2m22s, refused from +3m06s
10:39:53 +9m05s  gave the wand back in Ethereum block 12281788: 0x1f47b4ad…dd71
```

| After the revoking block | OP Sepolia | Base Sepolia |
| --- | --- | --- |
| The L2 holds it and it is checkpointed | +1m30s | +6m09s |
| Last round the wallet obeyed | +2m22s | +7m44s |
| Refused from | +3m06s | +8m29s |

Each L2 is read once a round, about every 45 seconds, so each time is the round that first showed
it.

| Step | Chain | Transaction |
| --- | --- | --- |
| A spell before the revocation | Base Sepolia | [`0x912957b8…d274`](https://base-sepolia.blockscout.com/tx/0x912957b8b6ef6f6449d2e24497b0b51ce72079619e8d2487af3ff30b5e4dd274) |
| Revoke `SET_RESOLVER` (`revokeRoles`) | Sepolia | [`0x4a0ba20d…0710`](https://eth-sepolia.blockscout.com/tx/0x4a0ba20dcbbbc416623750ffaf1b5f4c71a3ffe77d92eb77009638f3b71a0710) |
| First spell after it, before Base Sepolia saw it | Base Sepolia | [`0x79d5e397…4fbf`](https://base-sepolia.blockscout.com/tx/0x79d5e3977f2e16aa2e7e89c8f9c725ac77bd2ed56c3fc4720ef04030a46b4fbf) |
| Last spell, on evidence from before the revocation | Base Sepolia | [`0x6b2225f2…f606`](https://base-sepolia.blockscout.com/tx/0x6b2225f2c381af5ff424053e820d0316a0553e684f085895ed941ecdc02af606) |
| Give the wand back (`grantRoles`) | Sepolia | [`0x1f47b4ad…dd71`](https://eth-sepolia.blockscout.com/tx/0x1f47b4addad20a115f43278b4b86d1c9de2b2075b51778b25ed58c5a746add71) |

The `revokeRoles` cost 183k gas and the `grantRoles` 293k. After the grant, both wallets obeyed the
agent again once their L2 had checkpointed block 12281788, checked at checkpoint 12281795 on OP
Sepolia and 12281946 on Base Sepolia.

The agent paid 10 more times after the revocation. Seven payments used fresh evidence while Base
Sepolia had not yet seen the revoking block. Three came after Base Sepolia had checkpointed it,
with evidence from block 12281748, two blocks before. That evidence is still true of its own
block, and the wallet takes evidence from any checkpointed block as long as it is within `maxLag`
of the newest checkpoint, measured in Ethereum time. The wallet refused it once a checkpoint landed
from more than two minutes after block 12281748: `SupersededState(1796553012, 1796553180, 120)`
names the two Ethereum timestamps and the limit.

So a revocation takes the L2's lag plus up to `maxLag`. A shorter `maxLag` closes the window
sooner, but the agent then has to rebuild its evidence after every checkpoint. The final payment
shows how a refusal looks to x402: the facilitator's check of `isValidSignature` reverts, and it
reports `invalid_exact_evm_signature`.

## Two limits found on the way

**Header size.** x402 sends the payment in an HTTP header. With every proof included, the
signature is about 7.5 KB and the header over 20 KB, which servers refuse with `431`. The keeper
caches the agent registry's storage root on the L2 at each checkpoint, so the evidence can leave
out the account proof: about 2.3 KB of evidence, and verification drops from about 600k gas to
about 270k.

**Proof window.** Public Sepolia nodes only prove recent blocks. Tenderly's gateway refused
blocks more than about 40 behind the head, and the others tried refused at 100. Base Sepolia
already trails Sepolia by about 25 blocks, so evidence must be fetched within a few minutes of a
checkpoint. Keep the keeper running, or point `SEPOLIA_PROOF_RPC_URL` at an archive node. The
agent fetches the proofs once per checkpoint and reuses them.

## Checks

```sh
bun run check
bun run typecheck
bun test
```

The tests run the whole x402 flow offline: the API, the stock client with the wand signer, and a
stub facilitator that checks the signature the way the wallet does.
