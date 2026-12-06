# Elder Wand contracts

Solidity for Elder Wand, built with [Foundry](https://book.getfoundry.sh/).

## What lives here

| Path | Purpose | Status |
| --- | --- | --- |
| `src/rlp/` | Strict RLP decoding for block headers and trie nodes | Done |
| `src/trie/` | Merkle-Patricia proofs of accounts and storage slots | Done |
| `src/oracle/` | Records Ethereum's state root on an L2 | Done |
| `src/ens/` | Reads ENSv2 roles and expiry from a storage proof | Done |
| `src/account/` | The wallet that obeys an ENSv2 name, and its CREATE2 factory | Done |
| `script/` | Deterministic deployment to every OP Stack chain | Done |
| `script/SetupName.s.sol`, `script/CreateWallet.s.sol` | The agent's ENSv2 name on Sepolia, and the agent's and apprentice's wallets on each L2 | Done |
| `test/` | Unit tests, with recorded Sepolia data in `test/fixtures/` | |

## How an L2 learns Ethereum's state

1. Every OP Stack chain keeps the hash of a recent Ethereum block in the `L1Block` predeploy at
   `0x4200000000000000000000000000000000000015`.
2. Anyone sends that block's header to `L1StateOracle.checkpoint`. The oracle hashes the header,
   compares the hash with `L1Block`, and records the state root and timestamp.
3. `StateProof` reads an account, then one of its storage slots, under that state root. The proof
   is the `eth_getProof` response for that block.

A view-only caller, such as an ERC-1271 signature check, can use `readCurrent` to check a header
against `L1Block` without recording it.

`L1Block` trails Ethereum's head. On 2026-12-06, Base Sepolia was about 25 blocks (5 minutes)
behind Sepolia and OP Sepolia about 5. A role revoked on Ethereum takes effect on the L2 after that
delay, the next checkpoint and the wallet's `maxLag` (see [Revocation](#revocation)).

## The wallet

A `WandAccount` is bound to one ENSv2 name: a registry, a label and a role bitmap. It keeps no
owner list. Its master is whoever holds every bound role on that name on Ethereum, proved fresh
from the state root above. Grant the roles and the wallet obeys; revoke them, or let the name
expire, and it stops.

A master can use the wallet three ways:

| How | Call | Evidence |
| --- | --- | --- |
| Send a transaction | `execute(calls, evidence)` | The sender's role proofs |
| Sign, and let anyone send it | `executeWithSignature(calls, deadline, signature)` | Inside the signature |
| Sign for another contract, such as USDC's `transferWithAuthorization` | `isValidSignature(hash, signature)` (ERC-1271) | Inside the signature |

A signature is `abi.encode(master, ecdsa, evidence)`. The ECDSA part signs an EIP-712 digest
under the domain `("Elder Wand", "1", chainId, wallet)`, so it cannot be replayed on another wallet
or chain. Signed executions also carry a nonce and a deadline. The evidence sits outside the
ECDSA part on purpose: it proves itself, so whoever submits a signature can swap in fresher proofs
without asking the master to sign again. A refusal reverts with `TheWandWontObey(master, reason)`,
where `reason` is the verifier's error.

`WandFactory` deploys wallets with CREATE2. With the factory and verifier at the same addresses on
each L2, a name's wallet has the same address on all of them.

Roles are granted to addresses on Ethereum and checked against the same address on the L2. Grant
them to keys, or to contracts deployed at the same address with the same code on the L2.

## Revocation

Every check carries two limits from the wallet's binding:

| Limit | Bounds | Refusal |
| --- | --- | --- |
| `maxAge` | How old the Ethereum state behind the evidence may be | `StaleState` |
| `maxLag` | How far checkpoint evidence may trail the oracle's newest checkpoint | `SupersededState` |

Checkpoint evidence may point at any block the oracle has recorded. With `maxAge` alone, a revoked
key could keep offering a checkpoint from before the revocation until it aged out. `maxLag` stops
that: once a block from after the revocation is checkpointed, older evidence works for at most
`maxLag` more seconds of Ethereum time. Header evidence is the block the L2 holds now, so no
checkpoint is newer and the rule skips it.

The agent's wallet uses one hour and two minutes. With a keeper checkpointing every 30 seconds, a
revocation takes effect after the L2's lag, the next checkpoint and `maxLag`. Measured live on
2026-12-06: about 8½ minutes on Base Sepolia and 3 on OP Sepolia. The rule needs someone to
checkpoint after the revocation. Anyone may, so whoever revokes can do it themselves.

Checked live on Base Sepolia on 2026-12-06, with the agent's evidence from Ethereum block
12281505:

| Newest checkpoint | Newer by | `verify` | Wallet's `isValidSignature` |
| --- | --- | --- | --- |
| 12281513 | 96 s | passes | `0x1626ba7e` |
| 12281518 ([`0x19ce2a45…bc81`](https://base-sepolia.blockscout.com/tx/0x19ce2a45c6b9c30b75fe31479acad81f5a1a33f224098c8d0c5693f913f6bc81)) | 156 s | `SupersededState(1796549832, 1796549988, 120)` | `0xffffffff` |

Evidence from block 12281518 itself passed.

## Gas

| Step | Gas |
| --- | --- |
| Checkpoint a Sepolia header (23 fields) | about 116k |
| Account proof and one storage proof (8 and 5 nodes) | about 350k |
| ENSv2 role check with all four proofs | about 648k |
| ENSv2 role check with a cached storage root | about 408k |
| A wallet payment, checked against the current header | about 730k |

Measured by `test_GasOfACheckpoint`, `test_GasOfAFullRoleProof`, `test_GasSavedByTheCache` and
`test_GasOfAPaymentWithLiveProofs`. Each test fails if the cost grows past a set limit. The ENSv2
slots are described in
[docs/ens-storage.md](../docs/ens-storage.md).

## Fixtures

Every file in `test/fixtures/` is real Sepolia data:

- `sepolia-role-proof.json` is the `eth_getProof` response for the ENSv2 ETHRegistry at block
  12278857. It covers a role slot, a slot that was never written, and an address with no account.
- `sepolia-header.json` is the header of block 12278857. Foundry 1.5.0's `cast block --raw` leaves
  out the two newest header fields (`blockAccessListHash` and `slotNumber`), so the header was
  rebuilt from `cast block --json` and checked against the block hash.
- `sepolia-ens-name.json`, from block 12279140, holds a header and the proofs of one .eth name:
  its entry, its expiry, its owner's roles, and the empty role slot of an account with none.
  Tenderly's public Sepolia gateway served these proofs; publicnode only serves the head block.

## Usage

```sh
cp .env.example .env
make build
make test
make fmt
```

CI runs the same formatting, build and test steps from the repository root.

## Deployments

`script/Deploy.s.sol` deploys through the standard CREATE2 deployer at
`0x4e59b44847b379578588920cA78FbF26c0B4956C` with one fixed salt, so each contract has the same
address on every chain:

| Contract | Address |
| --- | --- |
| `L1StateOracle` | `0xD176Db95C8572CCB72719f81B24916E74Dfc59C1` |
| `EnsRoleVerifier` | `0xAe8b35bB517A63e4DE31D137f003ac2Dd663933E` |
| `WandFactory` | `0x0e4e763d7CE861A0063aED82488E838f438Ea8bd` |

They are live on Base Sepolia (84532) and OP Sepolia (11155420). `deployments/<chainId>.json`
records them, and `broadcast/` holds the transactions. `test_MatchesTheRecordedDeployments` fails
if a contract's code changes without a new deployment.

The first verifier (`0x8406…51B2`), factory (`0x67a7…3e2d`) and agent wallet (`0x4AD2…D021`) had
no `maxLag`. They stay on chain, but nothing here uses them.

To deploy, fill in `DEPLOYER_PRIVATE_KEY` and the RPC URLs in `.env`, then:

```sh
make deploy-base-sepolia
make deploy-op-sepolia
```

The script skips anything already deployed, so running it again changes nothing.

## The agent's name

`script/SetupName.s.sol` sets up the agent's name with Sepolia's ENSv2 contracts:

1. Deploys a subname registry for `elderwand.eth`: a `UserRegistry` proxy from ENSv2's
   `VerifiableFactory`.
2. Registers `elderwand.eth` with that registry as its subregistry, paying in the mock USDC the
   registrar accepts.
3. Registers `agent.elderwand.eth` in it. The deployer owns the name and may grant or revoke
   `SET_RESOLVER` on it, but does not hold that role itself.
4. Grants the agent key `SET_RESOLVER` on `agent`. That role is the wand: the agent's wallet obeys
   whoever holds it.

Nobody holds `UPGRADE` on the subname registry, so its code, and with it the storage layout the
proofs read, cannot change.

| | Address |
| --- | --- |
| Subname registry for `elderwand.eth` | `0xe57152dd39038d55f045edf6769FE1ab75244764` |
| Agent key, holds `SET_RESOLVER` on `agent` | `0xCf337613F7029ea7146888E85fCA98295DA9CA8e` |
| Agent wallet on Base Sepolia and OP Sepolia | `0x326AA7cbE29c05F2F748d61C0C06969151e68B1f` |

`script/CreateWallet.s.sol` creates the wallet bound to (subname registry, `agent`,
`SET_RESOLVER`, `maxAge` one hour, `maxLag` two minutes). The factory and salt are the same on
every chain, so is the wallet.
`deployments/agent.json` records the name and `deployments/agent-wallet.json` the wallet;
`test/script/CreateWallet.t.sol` fails if either stops matching the code.

The .eth registrar takes a commitment, then the registration at least a minute later:

```sh
make name-commit
make name-register        # a minute or more later
make wallet-base-sepolia
make wallet-op-sepolia
```

Writing a new storage slot on Sepolia costs far more gas than Foundry 1.5.0's simulation counts.
A mock USDC transfer to a new holder used 141,679 gas there, and 42,969 to an existing one. Forge
sets gas limits from its simulation, so the name targets raise them tenfold; Sepolia gas cost
about 0.002 gwei at the time.

`test/script/SetupName.t.sol` runs the same steps against the real ENSv2 contracts on a Sepolia
fork, and checks that the slots the prover reads match the subname registry's storage. It needs
`SEPOLIA_RPC_URL` and is skipped without it.

## The apprentice

`apprentice.elderwand.eth` sits in the same registry. The owner hands it out one term at a
time: a single `register` makes a key the name's owner until the term ends, holding only
`SET_RESOLVER`, so it can neither renew the name nor pass it on.

| | Address |
| --- | --- |
| Apprentice wallet on Base Sepolia and OP Sepolia | `0xEDa9399b3f2E798d484CB41244E0D00187Ef7546` |

```sh
make apprentice-wallet-base-sepolia
make apprentice-wallet-op-sepolia
```

The wallet's binding is the agent's with the label `apprentice`, recorded in
`deployments/apprentice-wallet.json`. Its master is whoever holds the name's wand during a term,
so every apprentice inherits the same wallet and whatever is left in it.

A term ends without a transaction. The verifier compares the name's expiry, proved from
Ethereum, with the L2's own clock, so every wallet refuses the apprentice at the same second, on
every chain. A revocation has to travel instead: the L2 has to see the block, a keeper has to
checkpoint it, and `maxLag` has to pass.

Registering the name again after a term starts a new access-control version, so the last
apprentice's grant stays in storage under a version the entry no longer names, and the proof
cannot reach it. `test/ens/AgentRegistryFork.t.sol` checks this and the rest of the lifecycle on
the live registry, as its owner, on a Sepolia fork: hiring, lapsing at the expiry second, rehiring,
ending a term early with `unregister`, and revoking and regranting the agent's wand.

## Compiler

Solidity 0.8.30 targeting Cancun, with the optimizer on. Cancun is needed for `mcopy`, which every
supported L2 provides.
