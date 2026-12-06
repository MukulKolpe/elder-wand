# Plugging it in

Elder Wand changes as little as possible around it. An x402 seller, a facilitator and USDC see an
ordinary ERC-1271 wallet. Only the agent's signer and the name's owner do anything new.

| You are | What you change |
| --- | --- |
| An x402 seller | Nothing. Payments arrive from the wallet through the stock middleware |
| An x402 facilitator | Nothing. It already calls `isValidSignature` for contract payers, and settles through USDC's `transferWithAuthorization` with a `bytes` signature |
| An agent | Its signer: `toWandSigner` signs with the agent's key and attaches the proof |
| A relayer or gas sponsor | Send `executeWithSignature`; refresh the evidence inside it first if it is stale |
| A contract on an L2 | One call to `EnsRoleVerifier.verify` gates any function on an ENSv2 role |
| The name's owner | `grantRoles` and `revokeRoles` on Ethereum, from any wallet or the site's owner's console |
| A new OP Stack chain | Deploy the three contracts with the same salt; the wallet then has the same address there too |

## An agent that pays

`toWandSigner` returns `{ address, signTypedData }`, the shape x402's EVM client asks for. Its
address is the wallet; it signs with the agent's key.

```ts
import { AGENT, checkpointEvidenceSource, toWandSigner } from "@elder-wand/prover";

const evidence = checkpointEvidenceSource(l1, l2, {
  registry: AGENT.registry,
  labelId: AGENT.labelId,
  account: agentKey.address,
});

const signer = toWandSigner({
  wallet: AGENT.wallet,
  chainId: baseSepolia.id,
  master: agentKey,
  evidence: async () => (await evidence()).evidence,
});
// Hand `signer` to the x402 client as its EVM signer. Nothing else changes.
```

`l1` is a viem client for Sepolia that serves `eth_getProof`, and `l2` one for the L2. The
evidence comes from the newest checkpoint on the L2, so keep a keeper running:
`bun run wand checkpoint --watch --interval 30` in [`prover/`](../prover).
[`showcase/src/agent.ts`](../showcase/src/agent.ts) is a complete agent.

## An agent that needs no gas

`signExecution` signs calls for the wallet's `executeWithSignature`, with its nonce and a
deadline. Anyone may send it and pay the gas. The showcase's apprentice run uses it: the agent's
key, which holds no ETH, funds its apprentice from its wallet, and the owner's key sends the
transaction.

## A contract that checks a role

Any contract on Base Sepolia or OP Sepolia can ask the deployed verifier:

```solidity
import { IEnsRoleVerifier } from "./IEnsRoleVerifier.sol";

contract OnlyTheWand {
    IEnsRoleVerifier constant VERIFIER =
        IEnsRoleVerifier(0xAe8b35bB517A63e4DE31D137f003ac2Dd663933E);

    function act(bytes calldata evidence) external {
        // Reverts with the reason unless msg.sender holds SET_RESOLVER on agent.elderwand.eth
        // in an Ethereum block at most an hour old.
        VERIFIER.verify(
            IEnsRoleVerifier.Query({
                registry: 0xe57152dd39038d55f045edf6769FE1ab75244764,
                labelId: uint256(keccak256("agent")),
                account: msg.sender,
                roleBitmap: uint256(1) << 24,
                maxAge: 1 hours,
                maxLag: 2 minutes
            }),
            evidence
        );
        // ...
    }
}
```

Build the evidence off chain with `buildLatestCheckpointEvidence` from the prover, or
`buildHeaderEvidence` for an `eth_call`. `hasRoles` gives the same answer as a boolean. Any role
bitmap works: ENSv2 has roles for the resolver, the subregistry, renewal and more, listed in
[ens-storage.md](ens-storage.md).

## A wallet for your own name

1. Own a name in an ENSv2 registry with the layout in [ens-storage.md](ens-storage.md), and grant
   your agent's key the role that will be the wand.
2. Create the wallet with `WandFactory.createAccount(binding, salt)`, where the binding is the
   registry, the label id, the role bitmap, `maxAge` and `maxLag`. It lands at the same address on
   every chain where the factory is deployed. `contracts/script/CreateWallet.s.sol` does this.
3. Run a keeper for each L2, or let payments use header evidence through `eth_call`.

## A new L2

`contracts/script/Deploy.s.sol` deploys the oracle, the verifier and the factory through the
standard CREATE2 deployer with one salt. On any OP Stack chain they land at the addresses above,
and so do the wallets. The chain needs the `L1Block` predeploy and the `mcopy` opcode (Cancun).

## Standards it builds on

| Standard | Used for |
| --- | --- |
| ENSv2 `PermissionedRegistry` | Names, role bitmaps and expiry: the source of authority |
| EIP-1186 (`eth_getProof`) | The account and storage proofs |
| OP Stack `L1Block` | The Ethereum block hash every L2 already holds |
| ERC-1271 | Contract signatures, which USDC and x402 facilitators already check |
| EIP-712 and EIP-5267 | Typed data the master signs, and a domain signing tools can discover |
| EIP-3009 | USDC's `transferWithAuthorization`, which x402 settles through |
| x402 v2, `exact` scheme | Paying for an API over HTTP |
| ERC-721 receiver | The wallet can hold an NFT sent with `safeTransferFrom`, such as an ERC-8004 identity |
