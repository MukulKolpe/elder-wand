# ENSv2 storage the prover reads

Elder Wand proves ENSv2 roles by reading the registry's storage, not by calling it. This page lists
the slots it reads, how they were found, and what the proof does and does not cover.

## Layout

ENSv2's `PermissionedRegistry` holds every name in a registry and its access-control roles. The
.eth registry and the user registries that hold subnames share this layout:

| Variable | Slot | Type |
| --- | --- | --- |
| `_roles` | 2 | `mapping(uint256 resource => mapping(address account => uint256 roleBitmap))` |
| `_entries` | 264 | `mapping(uint256 storageId => Entry)` |

Each `Entry` takes two slots:

| Slot | Bits | Field |
| --- | --- | --- |
| entry + 0 | 0 to 31 | `eacVersionId` |
| entry + 0 | 32 to 63 | `tokenVersionId` |
| entry + 0 | 64 to 223 | `subregistry` |
| entry + 1 | 0 to 63 | `expiry` |
| entry + 1 | 64 to 223 | `resolver` |

The layout comes from the `storageLayout` field of the `ETHRegistry` and `UserRegistryImpl`
artifacts in [ensdomains/contracts-v2](https://github.com/ensdomains/contracts-v2), under
`contracts/deployments/sepolia`. The `sepolia-official-v1-20260525-r2` artifacts show the same
layout.

## Slot formulas

`EnsSlots` computes these:

```
storageId  = anyId ^ uint32(anyId)              // clear the 32 version bits
resource   = storageId ^ eacVersionId
roleSlot   = keccak256(account . keccak256(resource . 2))
entrySlot  = keccak256(storageId . 264)
expirySlot = entrySlot + 1
```

`anyId` can be a labelhash, a token id or a resource. The registry accepts all three for the same
reason.

## Checked against the live registry

On the Sepolia ETHRegistry at `0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4`, for the name with
labelhash `0xea23c1ce…00000000`:

- `getExpiry` returns 1828033968. The slot at entry + 1 holds the same value in its low 64 bits,
  with the resolver `0xf9dab258…27cf` above it.
- `getResource` returns the labelhash itself, and the slot at entry + 0 is empty, so
  `eacVersionId` is 0.
- `roles(labelhash, 0xfcaf…1400)` returns `0x1110…01100000`, the value in the computed role slot.
  That is `ROLE_SET_SUBREGISTRY` and `ROLE_SET_RESOLVER`, their admin roles, and
  `ROLE_CAN_TRANSFER_ADMIN`: what a name's owner holds.

`contracts/test/fixtures/sepolia-ens-name.json` records the proofs for all of these, from Sepolia
block 12279140, and `EnsSlots.t.sol` checks the formulas against it.

## What a role check proves

`EnsRoleProof` reads four things under one Ethereum state root:

1. The registry's account, for its storage root. A cached storage root can stand in for this.
2. Entry slot 0, for `eacVersionId`, which gives the resource the roles live under.
3. Entry slot 1, for the expiry.
4. The account's role bitmap under that resource.

`EnsRoleVerifier` then refuses if:

- the Ethereum state is older than the caller's `maxAge`;
- the name has expired by this chain's clock. The registry does the same: from the expiry on, it
  points the name at a fresh, empty resource;
- the account lacks any of the requested role bits.

## Limits

- **Root roles are not read.** ENSv2 also honours roles granted on a registry's root resource
  (resource 0). The prover reads only the name's own resource, so an account holding a role only
  at the root is refused.
- **The layout is pinned.** If ENS upgrades the registry and these slots move, `EnsSlots` must
  change with it.
- **The registry is pinned.** The caller says which registry holds the name. Pointing the parent
  name at a different subregistry does not change what the old registry says.
- **Revocation takes time.** The answer is as old as the Ethereum block the L2 holds, which was
  about 5 minutes on Base Sepolia, plus however old a checkpoint `maxAge` allows.

## Gas

Measured with the Sepolia fixture: an 8-node account proof and storage proofs of 4 to 5 nodes.

| Step | Gas |
| --- | --- |
| `verify` with an account proof | about 645k |
| `verify` with a cached storage root | about 406k |
| `cacheStorageRoot` | one account proof, about 210k |
