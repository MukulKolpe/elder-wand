# Threat model

What Elder Wand protects, what it trusts, how each attack we know of is stopped, and what is left
over. It is hackathon software: unaudited, deployed on testnets only. See
[SECURITY.md](../SECURITY.md) to report a problem.

## What is protected

A `WandAccount`'s funds, and its signature as other contracts see it through ERC-1271. Only a key
that holds every bound role on the bound ENSv2 name, according to recent Ethereum state, may move
the funds or sign for the wallet.

## What is trusted

| Trusted | Why it is needed |
| --- | --- |
| Ethereum | The roles, the expiry and the block hash all come from its state |
| The L2 itself | `L1Block` must hold a real Ethereum block hash. The chain sets it while deriving each block, so a contract here trusts it exactly as much as anything else on that L2 |
| The bound ENSv2 registry's code | The proofs read its storage slots. Nobody holds `UPGRADE` on the agent's registry, so its code and layout cannot change |
| Whoever administers the name | They decide who holds the wand. That is the point of the design |
| keccak256 and secp256k1 | Proofs and signatures rest on them |

## What is not trusted

| Not trusted | Why it cannot cheat |
| --- | --- |
| The keeper, or anyone who checkpoints | A header is recorded only if it hashes to what `L1Block` holds. A keeper can stop, never lie; anyone else can take over |
| The prover and RPC nodes | Every proof is checked on chain against the state root. A wrong proof fails |
| Relayers and x402 facilitators | They can send a signature or refuse to. They cannot make one pass for a key without the role |
| The site and its API | It builds transactions and asks questions; the visitor's wallet signs, and the contracts decide |

## Attacks and what stops them

| Attack | Stopped by | Left over |
| --- | --- | --- |
| Record a fake Ethereum state root | `checkpoint` and `readCurrent` require `keccak(header) == L1Block.hash()` | None beyond trusting the L2 |
| Forge a proof of a role | Strict RLP decoding; every trie node is hashed and must be used; the slot is computed on chain from the query | Unaudited code |
| Keep using the wand after a revocation | `maxAge` bounds how old the state may be; `maxLag` refuses checkpoint evidence that a newer checkpoint has superseded (`SupersededState`) | A window of the L2's lag, the next checkpoint and `maxLag`: measured 3 min on OP Sepolia, 8½ on Base Sepolia. Without any checkpoint after the revocation, up to `maxAge`. See [lifecycle.md](lifecycle.md) |
| Use a name after its term | The proved expiry is compared with the L2's clock (`NameExpired`) | None |
| Revive an old apprentice's role | Registering the name again starts a new access-control version, and the proof follows the version the entry names | Renewing an expired name instead of registering it would revive old roles. The site and prover always register |
| Replay a signature on another wallet or chain | The EIP-712 domain holds the chain id and the wallet's address | None |
| Replay a signed execution | A sequential nonce and a deadline are signed | None |
| Replay a signature given through `isValidSignature` | Up to the contract that asks, as with any ERC-1271 wallet. USDC's `transferWithAuthorization` uses one-time nonces | Contracts that skip nonces |
| Malleate a signature | Only low-s signatures with `v` 27 or 28 are accepted, and the zero address never signs | None |
| Swap the evidence inside a signature | The evidence is unsigned on purpose, so a relayer can refresh it, but it must prove the signer's own roles | A relayer can make a payment fail by sending bad evidence. It cannot make one pass |
| Hold the role only at the registry's root | The verifier reads the name's own resource, not the root's | Fails closed: such a key is refused |
| Deploy someone's wallet first | Wallets are created by CREATE2 from the binding, so whoever deploys it deploys the same wallet | None |
| Ethereum reorganises the checkpointed block away | On an OP Stack chain, L2 blocks built on an Ethereum block that is reorganised away are reorganised too, checkpoint included | The L2's own reorg risk |

## Limits by design

- **One registry, not the whole tree.** A wallet is bound to one registry and label. It does not
  walk up the name tree, so if `elderwand.eth` itself lapsed on the .eth registry, `agent` in its
  own registry would still count. Pointing `elderwand.eth` at a different registry does not move
  the wallet either.
- **Addresses mean the same thing on every chain.** A role granted to an address on Ethereum is
  checked against the same address on the L2. Grant roles to keys, or to contracts that have the
  same code at the same address on each L2. A contract address on Ethereum may belong to someone
  else on an L2.
- **The name's administrators hold all the power.** Whoever may grant the wand, or hire for the
  name, controls the wallet after the propagation delay. Protect that key as you would the wallet.
- **Only OP Stack chains.** The oracle needs `L1Block`. Another chain needs another source of
  Ethereum block hashes.
- **The storage layout is pinned.** If ENSv2's registry layout changes, `EnsSlots` must change
  with it. [ens-storage.md](ens-storage.md) lists the slots.

## Liveness, not safety

These can stop the wallet from working for a while, but never let the wrong key in:

- **Gas.** A check costs about 270k gas with a cached storage root and about 650k without.
- **Header size.** Full evidence is too large for an HTTP header (x402 servers answer `431`). The
  keeper caches the registry's storage root, which brings the evidence to about 2.3 KB.
- **The proof window.** Public Sepolia nodes only prove blocks near the head (Tenderly's gateway
  about 40 blocks back), so evidence for a checkpoint must be fetched within minutes of it. Keep
  the keeper running or use an archive node.
- **No checkpoints.** If nobody checkpoints for longer than `maxAge`, checkpoint evidence stops
  working until someone does. Anyone may, from the site or the command line.
