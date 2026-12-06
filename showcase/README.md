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

Revoke the role on Ethereum and step 4 fails on every chain, but not at once. Checkpoint evidence
may point at any recorded block younger than the wallet's `maxAge`, so a revoked key can keep
using a checkpoint from before the revocation until it ages out: up to an hour for this wallet.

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
agent.elderwand.eth pays from 0x4AD296D0fF8F9Bb7bADb7Bd84147Fe665e62D021 (0.99 USDC)
newest checkpoint: Ethereum block 12281333, 326 s old
evidence 2272 bytes
200 {"spell":"Mirror of Plain Proof","effect":"Whatever it shows, anyone can check."}
paid in 0x57aef286ada819581c2af50fad6425710f864d087424f1e9ebd07f5eafa48077 on eip155:84532
wallet now holds 0.98 USDC
```

`bun run pay <url>` pays any x402 endpoint that takes USDC on Base Sepolia.

## Live on Base Sepolia, 2026-12-06

| Payment | Settled by | Gas |
| --- | --- | --- |
| [`0x4aeb27e2…5ffd`](https://base-sepolia.blockscout.com/tx/0x4aeb27e2262112eb2a0b49134d95f14a58316331031eb3d095723fecc9375ffd) | x402.org facilitator `0xd407…f1bf` | 358,482 |
| [`0x57aef286…8077`](https://base-sepolia.blockscout.com/tx/0x57aef286ada819581c2af50fad6425710f864d087424f1e9ebd07f5eafa48077) | x402.org facilitator `0xd407…f1bf` | 358,482 |

Each moved 0.01 USDC from the wallet to the owner of `elderwand.eth`.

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
