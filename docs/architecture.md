# Architecture

Elder Wand answers one question on an L2: does this key hold this role on this ENSv2 name on
Ethereum, right now? The answer comes from Ethereum's own state, proved on the L2, with no bridge,
relayer or committee in between.

```mermaid
flowchart LR
    subgraph Ethereum
        R["ENSv2 registry<br/>names, roles, expiry"]
        B["block header<br/>state root"]
    end
    subgraph L2["Each OP Stack L2"]
        L1B["L1Block predeploy<br/>hash of a recent Ethereum block"]
        O["L1StateOracle<br/>checkpoints state roots"]
        V["EnsRoleVerifier<br/>checks role proofs"]
        W["WandAccount<br/>the name's wallet"]
    end
    K["keeper / anyone"]
    P["prover<br/>eth_getProof"]
    R --- B
    B -. "the L2 already carries its hash" .-> L1B
    K -- "header" --> O
    O -- "hashes it, compares" --> L1B
    P -- "proofs of the role slot" --> W
    W -- "verify" --> V
    V -- "state root" --> O
```

## The pieces

| Piece | Where | Job | Address |
| --- | --- | --- | --- |
| ENSv2 registry | Sepolia | Holds `agent.elderwand.eth`, its roles and its expiry | `0xe57152dd39038d55f045edf6769FE1ab75244764` |
| `L1Block` | Every OP Stack chain | Holds the hash of a recent Ethereum block, set by the chain itself | `0x4200000000000000000000000000000000000015` |
| `L1StateOracle` | Base Sepolia, OP Sepolia | Records an Ethereum block's state root once its header hashes to what `L1Block` holds | `0xD176Db95C8572CCB72719f81B24916E74Dfc59C1` |
| `EnsRoleVerifier` | Base Sepolia, OP Sepolia | Proves an account's roles and the name's expiry under that state root | `0xAe8b35bB517A63e4DE31D137f003ac2Dd663933E` |
| `WandFactory` | Base Sepolia, OP Sepolia | Creates wallets at the same address on every chain | `0x0e4e763d7CE861A0063aED82488E838f438Ea8bd` |
| `WandAccount` | Base Sepolia, OP Sepolia | The wallet: its master is whoever holds the bound roles | agent `0x326AA7cbE29c05F2F748d61C0C06969151e68B1f` |
| prover | Off chain | Builds evidence from `eth_getProof`, signs as the wallet, runs the keeper | [`prover/`](../prover) |

The contracts are verified on Blockscout for both L2s. Off chain, nothing is trusted: anything the
prover or a keeper sends is checked on chain, and a wrong answer only makes a check fail.

## 1. Ethereum's state reaches the L2

```mermaid
sequenceDiagram
    participant K as Keeper (anyone)
    participant E as Ethereum
    participant L as L1Block
    participant O as L1StateOracle
    participant V as EnsRoleVerifier
    K->>L: number()
    K->>E: header of that block
    K->>O: checkpoint(header)
    O->>L: hash()
    O->>O: keccak(header) == hash? record state root and timestamp
    K->>E: eth_getProof(registry) at that block
    K->>V: cacheStorageRoot(registry, block, accountProof)
```

The oracle decodes only four header fields (parent hash, state root, number, timestamp) and
ignores the rest, so new header fields do not break it. A block is recorded once, and `latest`
only moves forward. Caching the registry's storage root is optional: it lets later evidence leave
out the account proof.

## 2. Evidence

Evidence is `abi.encode(Evidence{ l1Block, header, proof })`:

- **Header evidence** carries the header of the block `L1Block` holds now. It needs no checkpoint,
  but it is valid only until the L2 moves to the next Ethereum block, often a single slot. Good for
  `eth_call`, pinned to an L2 block.
- **Checkpoint evidence** names a block the oracle has recorded. It stays valid while that block is
  younger than `maxAge` and within `maxLag` of the newest checkpoint. Good for transactions and
  x402 payments.

The proof is four Merkle-Patricia proofs from `eth_getProof`, all under one state root:

| Proof | Gives | Size |
| --- | --- | --- |
| Account proof of the registry | Its storage root | About 3.7 KB; left out when the root is cached |
| Entry slot 0 | `eacVersionId`, so the resource the roles live under | One storage proof |
| Entry slot 1 | The name's expiry | One storage proof |
| The account's role slot | Its role bitmap, or a proof that the slot is empty | One storage proof |

With a cached storage root the evidence is about 2.3 KB, small enough for an HTTP header. The slot
formulas are in [ens-storage.md](ens-storage.md).

## 3. The check

`EnsRoleVerifier.verify(query, evidence)` either returns the roles or reverts with the reason:

1. Finds the state root: from the header, checked against `L1Block`, or from the oracle's
   checkpoint. Unknown block: `UnknownBlock`; header no longer current: `HeaderNotCurrent`.
2. State older than `maxAge`: `StaleState`.
3. Checkpoint evidence more than `maxLag` behind the newest checkpoint: `SupersededState`.
4. Proves the account, entry, expiry and role slots. Without an account proof, the registry's
   storage root must be cached for that block: `StorageRootNotCached`.
5. The name has expired by the L2's own clock: `NameExpired`.
6. The account lacks a requested role bit: `MissingRoles(held, wanted)`.

`hasRoles` is the same check as a boolean, for callers that must not revert.

## 4. The wallet

A `WandAccount` is created with a binding: registry, label, role bitmap, `maxAge` and `maxLag`. It
keeps no owner list. A master uses it three ways:

| Entry point | Who sends it | Evidence |
| --- | --- | --- |
| `execute(calls, evidence)` | The master | Proves `msg.sender` holds the roles |
| `executeWithSignature(calls, deadline, signature)` | Anyone, so the master needs no gas | Inside the signature; nonce and deadline are signed |
| `isValidSignature(hash, signature)` (ERC-1271) | Any contract that checks signatures, such as USDC | Inside the signature |

A signature is `abi.encode(master, ecdsa, evidence)`. The ECDSA part signs an EIP-712 digest in the
domain `("Elder Wand", "1", chainId, wallet)`. The evidence sits outside it, so whoever submits
the signature can refresh the proofs without asking the master again: the proofs speak for
themselves. A refusal reverts with `TheWandWontObey(master, reason)`, carrying the verifier's error;
`isValidSignature` returns `0xffffffff` instead.

The factory deploys with CREATE2 from the binding and a salt, and the factory and verifier have
the same addresses on every chain, so a name's wallet has one address everywhere.

## A payment, end to end

```mermaid
sequenceDiagram
    participant A as Agent (key holds the wand)
    participant S as x402 API
    participant F as x402 facilitator
    participant W as WandAccount
    participant V as EnsRoleVerifier
    participant U as USDC
    A->>S: GET /spell
    S-->>A: 402: pay 0.01 USDC on Base Sepolia
    A->>A: sign WandMessage(USDC authorization), attach checkpoint evidence
    A->>S: GET /spell with PAYMENT-SIGNATURE
    S->>F: verify
    F->>W: isValidSignature(hash, signature)
    W->>V: verify(master, evidence)
    V-->>W: roles
    W-->>F: 0x1626ba7e
    S->>F: settle
    F->>U: transferWithAuthorization(..., signature)
    U->>W: isValidSignature
    W-->>U: 0x1626ba7e
    U-->>F: 0.01 USDC moved from the wallet
    F-->>S: settled
    S-->>A: 200, the spell
```

Neither the API nor the facilitator knows about Elder Wand. The agent's key never holds ETH: the
facilitator pays the gas. Measured on Base Sepolia: 361,966 gas for a settled payment
([`0xf9566e8f…9e9b`](https://base-sepolia.blockscout.com/tx/0xf9566e8fd02e5eed08119003c71607e0db2268161e17f3f100a33821b8c49e9b)).

## Costs

| Step | Gas |
| --- | --- |
| Checkpoint a Sepolia header | about 116k |
| Cache a registry's storage root | about 210k |
| Role check with all four proofs | about 648k |
| Role check with a cached storage root | about 408k |
| x402 payment from the wallet, settled | about 362k |

More in the [contracts README](../contracts/README.md#gas).
