# How authority moves

Every change to who holds the wand is one transaction on Ethereum, or none at all. Nothing is sent
to any L2. This page explains what each L2 has to see before it follows, and what was measured on
Sepolia, Base Sepolia and OP Sepolia on 2026-12-06.

| Change | On Ethereum | What each L2 needs | Measured |
| --- | --- | --- | --- |
| Grant the wand | `grantRoles` | To hold an Ethereum block from after the grant; for payments, a checkpoint of one | OP Sepolia about 2 min, Base Sepolia about 5 |
| Hire an apprentice for a term | `register` (after `unregister` if a term is running) | The same as a grant | OP Sepolia +1m59s, Base Sepolia +5m20s |
| A term ends | Nothing | Nothing | Both refused at the first look after the expiry second |
| Take the wand back | `revokeRoles` | To hold a block from after it, a checkpoint of one, and `maxLag` to pass | OP Sepolia refused from +3m06s, Base Sepolia from +8m29s |

## Why a grant or a revocation travels

An L2 only knows the Ethereum block its `L1Block` holds. On 2026-12-06 that was about 5 blocks
behind Sepolia's head on OP Sepolia and about 25 (5 minutes) on Base Sepolia. A grant or a
revocation in a newer block is invisible to the L2 until it catches up.

Header evidence always uses the block the L2 holds, so it follows as soon as the L2 does.
Checkpoint evidence can name any block the oracle has recorded, including one from before a
revocation. That is why each wallet carries `maxLag`: once a block from after the revocation is
checkpointed, evidence from before it works for at most `maxLag` more seconds of Ethereum time,
then fails with `SupersededState`.

```mermaid
sequenceDiagram
    participant O as Owner
    participant E as Ethereum
    participant L as L2 (L1Block and oracle)
    participant A as Revoked agent
    O->>E: revokeRoles (block N)
    Note over L: still holds a block before N
    A->>L: pays with fresh evidence: accepted, the L2 has not seen N
    Note over L: L1Block reaches N, and anyone checkpoints it
    A->>L: fresh evidence shows no role: MissingRoles
    A->>L: falls back on a checkpoint from before N: accepted, within maxLag
    Note over L: a checkpoint lands more than maxLag (2 min of Ethereum time) after that block
    A->>L: the old checkpoint: SupersededState, refused
```

## Why a term ends at once

The verifier compares the expiry it proved from Ethereum with the L2's own clock. When the second
comes, every wallet on every chain refuses at the same time, from the same evidence that passed a
moment before. Nothing has to travel and nobody has to send anything.

The apprentice run hired a fresh key for 15 minutes, paid for five spells and stopped. From its
log:

| Time (UTC) | Base Sepolia | OP Sepolia |
| --- | --- | --- |
| 10:14:51 | Hired in Ethereum block 12281677 | |
| 10:16:47 | Its checkpoint is from before the hire | Accepts |
| 10:20:08 | Accepts | Accepts |
| 10:29:00 | Last spell paid, 12 s before the end | |
| 10:29:33 | `NameExpired(1796552952)` | `NameExpired(1796552952)` |

Registering the name again for the next term starts a new access-control version in the registry,
so the last apprentice's role stays in storage under a version the name no longer points to, and
no proof can reach it.

## The revocation, measured

Counted from the revoking block, 10:30:48 UTC, in
[`0x4a0ba20d…0710`](https://eth-sepolia.blockscout.com/tx/0x4a0ba20dcbbbc416623750ffaf1b5f4c71a3ffe77d92eb77009638f3b71a0710).
Each L2 was read about every 45 seconds, so each time is the first round that showed it.

| After the revoking block | OP Sepolia | Base Sepolia |
| --- | --- | --- |
| The L2 holds it and it is checkpointed | +1m30s | +6m09s |
| Last round the wallet accepted | +2m22s | +7m44s |
| Refused from | +3m06s | +8m29s |

The agent paid 10 more times after the revocation: seven while Base Sepolia had not yet seen it,
and three on evidence from two blocks before it, until a checkpoint more than two minutes newer
landed. The full log is in the [showcase README](../showcase/README.md#revoking-the-wand).

## Choosing the limits

| Limit | The agent's wallet | Shorter means | Longer means |
| --- | --- | --- | --- |
| `maxAge` | 1 hour | Payments stop sooner when nobody checkpoints | More time between checkpoints |
| `maxLag` | 2 minutes | A revocation bites sooner | The agent rebuilds evidence less often |

A revocation takes the L2's lag, plus the time until the next checkpoint, plus `maxLag`. The rule
needs a checkpoint from after the revocation. If nobody makes one, evidence from before it keeps
working until it is older than `maxAge`. So whoever revokes should checkpoint each L2 once it holds
the revoking block: `bun run wand checkpoint` in [`prover/`](../prover), or Press the seal on the
site's `/watch` page. A keeper running every 30 seconds does it for everyone.

## Who may change what

| Power | Held by | Lets them |
| --- | --- | --- |
| `SET_RESOLVER` on `agent` | The agent key | Use the agent's wallet: it is the wand |
| Admin of `SET_RESOLVER` on `agent` | The owner of `elderwand.eth` | Grant or revoke the wand |
| `REGISTRAR` and `UNREGISTER` on the registry's root | The owner of `elderwand.eth` | Hire an apprentice, or end a term early |
| `UPGRADE` on the registry | Nobody | Nobody can change the code the proofs read |

An apprentice is registered holding only `SET_RESOLVER`, so it can use the wallet but cannot
renew the name or pass it on. What it leaves in the wallet stays there for the next apprentice.
