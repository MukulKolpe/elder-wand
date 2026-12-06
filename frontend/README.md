# Elder Wand site

The story of Elder Wand, a guide to using it, and the wand's state read live from Ethereum
Sepolia, Base Sepolia and OP Sepolia. Next.js 16 with the App Router, Tailwind 4 and shadcn.

Live at [elder-wand-seven.vercel.app](https://elder-wand-seven.vercel.app).

| Page | What it shows |
| --- | --- |
| `/` | Why a name should hold the keys, how an L2 learns what ENS says, the measured runs replayed, how to use it, and what it is built on |
| `/watch` | Any key against `agent.elderwand.eth` or `apprentice.elderwand.eth`: whether each L2's wallet accepts it right now, and the proof that wallet just checked. With a wallet connected, your own key, a seal to press, a signature to check, and the owner's console |

## The story, `/`

| Section | What it does |
| --- | --- |
| Hero | The title traced in light beside the name's orb on Ethereum, with threads down to the wallets on Base Sepolia, OP Sepolia and any OP Stack L2. Each card says, live from `/api/wand`, whether its wallet accepts the master's key and which Ethereum block it knows; the scene tilts with the pointer |
| Why | Scattered keys, one per chain, against one name bound to every wallet |
| How it works | Five stations from the ENSv2 role to the wallet's `isValidSignature`, with a comet along the track; it advances on its own until you pick one |
| Given and taken away | The grant, revoke and expiry runs measured on Sepolia, replayed at speed with a timeline you can drag |
| Use it | Six steps with the code each one needs: grant the role, bind a wallet, run a keeper, pay over x402, check it in Solidity, revoke |
| Built on | A star map of the standards and contracts underneath; pick a star to see what it is and what Elder Wand does with it |
| Questions | The questions a reader is likely to ask, answered |
| Roadmap | What comes next: an open registrar, borrowing a wand for ten minutes, an always-on keeper, and an npm package for any agent |

## How `/watch` knows

Pick a name and a key; the choice lives in the URL, as `/watch?name=agent&key=0x…`. The page polls
`/api/wand` with the same query about once an Ethereum block. The route reads, on the server:

1. **Ethereum.** Whether the key holds `SET_RESOLVER` on the name at the head block, and when the
   name's term ends.
2. **Each L2.** The Ethereum block its `L1Block` holds, the newest checkpoint in the oracle, and the
   wallet's USDC on Base Sepolia.
3. **Each verifier.** It builds evidence with the prover's `buildHeaderEvidence`, a storage proof
   from the Ethereum block that L2 holds now, and calls `verify` on the L2's verifier with the
   wallet's own limits. This is the check the wallet makes before it signs.

The verdict carries a trail decoded from that evidence: the block hash, the state root, each node
of the account proof and the role proof, and the roles and expiry it proved. The proof path on the
page walks it from the block to the verdict. A key with no role gets a proof that the slot is
empty, which is why a stranger's role proof is shorter.

Reads are shared for 8 seconds per query, and the last 24 queries are kept, so any number of open
pages make one set of RPC calls. A part that fails shows as unknown rather than breaking the page.
A query that is not a name and an address gets a 400.

The thread between the name and a wallet comes from both answers:

| Ethereum | The wallet | Thread |
| --- | --- | --- |
| holds the wand | accepts | gold, flowing |
| revoked | still accepts | fraying in ember: the revocation has not reached this L2 |
| holds the wand | refuses | pale: the grant has not reached it |
| revoked, or the name expired | refuses | cut, with embers falling |

A wax seal marks each L2's newest checkpoint and is pressed again when a keeper records a newer
one. A checkpoint older than the wallet's `maxAge` shows in ember: the wallet cannot pay against
it until someone checkpoints again. The log beside it records each change as it is seen.

## With your own wallet

The header's Connect button finds the browser's wallets through EIP-6963 (or `window.ethereum`)
and reconnects quietly on the next visit. The site holds no key: every signature and transaction
is approved in the wallet.

| Feature | What happens | Costs |
| --- | --- | --- |
| Your key | `/watch` asks every L2 about the connected key, which every wallet refuses unless the name's owner gave it the wand | nothing |
| Press the seal | Checkpoints the Ethereum block an L2 holds: payments prove against it, and a newer checkpoint retires the older ones within `maxLag`. One transaction through Multicall3 carries that block's header and the next five, each allowed to fail, so it lands even if the L2 moves on while you confirm | L2 gas |
| Sign with the wand | You sign the wallet's EIP-712 `WandMessage`; the server adds a fresh proof and asks the wallet's `isValidSignature` in an `eth_call`, as an x402 facilitator would, then asks the verifier why on a refusal | nothing |
| The owner's console | Shown only to a key with power over the names: grant or take back the wand on `agent.elderwand.eth`, or hire a key as `apprentice.elderwand.eth` for 5, 10 or 30 minutes. One Sepolia transaction; the L2s follow by themselves | Sepolia gas |

| Route | What it answers |
| --- | --- |
| `GET /api/wand?name=&key=` | The wand's state on Ethereum and every L2, with the proof each verifier checked |
| `GET /api/seal?chain=` | The transaction that checkpoints that L2, for the visitor's wallet to send |
| `POST /api/signature` | Whether the name's wallet on one L2 accepts `{ name, chainId, hash, signer, ecdsa }` |
| `GET /api/powers?key=` | Whether a key may give the wand (its admin role on the name or the root) or hire (`REGISTRAR` and `UNREGISTER` on the root) |

## Runes

Hashes and addresses are also written as runes, one per hex digit: a stave, with a branch for
each set bit (8 upper left, 4 upper right, 2 lower left, 1 lower right). The legend on `/watch`
shows all sixteen.

## Run it

```sh
bun install            # at the repository root
cd frontend
bun run dev            # http://localhost:3000
```

RPC endpoints are optional; see `.env.example`. Without them the site uses public endpoints and
Tenderly's Sepolia gateway for proofs, which serves blocks up to about 40 behind the head.

## Type and motion

Text is set at an 18px root: Literata for reading, Cinzel for headings, JetBrains Mono for
hashes and code, and Pinyon Script for the title alone.

The cursor is a wand drawn in SVG and set with CSS, so it moves with the pointer at the system's
speed and is never late to a click; it lights up over anything that can be pressed, and fields
keep the text cursor. Behind it a canvas sheds sparks, and sleeps when the pointer rests. Gold
dust drifts upward and draws lines between the motes near the pointer; the title's letters are
traced in light and then gilded; threads carry light down to each wallet; a seal is pressed;
sections rise into view and a thread under the header grows as the page scrolls. All of it is
drawn with canvas, SVG, CSS and the Web Animations API, with no animation library. With
`prefers-reduced-motion` there are no sparks, the dust stands still, the title is already
written, the stations and runs do not play on their own, and sections are simply there. Touch
screens get no sparks.

## Checks

```sh
bun run check
bun run typecheck
bun test
bun run build
```
