// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { StateProof } from "../trie/StateProof.sol";
import { EnsSlots } from "./EnsSlots.sol";

/// @title EnsRoleProof
/// @notice Proves which roles an account holds on an ENSv2 name, and when the name expires, from
/// an Ethereum state root.
/// @dev Reads three slots of the name's registry: the entry (for the access-control version), the
/// expiry, and the account's role bitmap under the versioned resource. Roles granted on the
/// registry's root resource are not read, so an account that holds a role only there is treated
/// as not holding it. This errs towards refusing.
library EnsRoleProof {
    /// @notice Proofs for one name and one account, each in the shape `eth_getProof` returns.
    struct Proof {
        /// @dev The registry's account in the state trie.
        bytes[] accountProof;
        /// @dev The name's first entry slot, `EnsSlots.entrySlot`.
        bytes[] entryProof;
        /// @dev The name's second entry slot, `EnsSlots.expirySlot`.
        bytes[] expiryProof;
        /// @dev The account's role bitmap, `EnsSlots.roleSlot`.
        bytes[] roleProof;
    }

    /// @notice What the proofs show.
    struct NameRoles {
        /// @dev The account's role bitmap on the name.
        uint256 roles;
        /// @dev The name is expired from this timestamp on. Its roles are void from then.
        uint64 expiry;
        /// @dev The versioned resource the roles were read from.
        uint256 resource;
        /// @dev The registry's storage root the slots were read under.
        bytes32 storageRoot;
    }

    /// @notice The proof shows the registry has no account in this state.
    error RegistryNotFound(address registry);

    /// @notice Reads the name's roles for `account` under the state root `stateRoot`.
    /// @param labelId Any id of the name in `registry`: its labelhash, token id or resource.
    function prove(
        bytes32 stateRoot,
        address registry,
        uint256 labelId,
        address account,
        Proof memory proof
    ) internal pure returns (NameRoles memory) {
        (bool exists, StateProof.Account memory registryAccount) =
            StateProof.getAccount(stateRoot, registry, proof.accountProof);
        if (!exists) revert RegistryNotFound(registry);
        return proveFromStorageRoot(registryAccount.storageRoot, labelId, account, proof);
    }

    /// @notice Same as `prove`, for callers that already trust the registry's storage root.
    /// @dev `proof.accountProof` is not read.
    function proveFromStorageRoot(
        bytes32 storageRoot,
        uint256 labelId,
        address account,
        Proof memory proof
    ) internal pure returns (NameRoles memory r) {
        uint256 entryWord = StateProof.getStorage(
            storageRoot, EnsSlots.entrySlot(labelId), proof.entryProof
        );
        uint256 expiryWord =
            StateProof.getStorage(storageRoot, EnsSlots.expirySlot(labelId), proof.expiryProof);

        r.storageRoot = storageRoot;
        r.expiry = EnsSlots.expiry(expiryWord);
        r.resource = EnsSlots.resource(labelId, EnsSlots.eacVersionId(entryWord));
        r.roles = StateProof.getStorage(
            storageRoot, EnsSlots.roleSlot(r.resource, account), proof.roleProof
        );
    }
}
