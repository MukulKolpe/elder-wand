// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { console2 } from "forge-std/console2.sol";
import { StateProof } from "../../src/trie/StateProof.sol";
import { ProofFixture } from "./ProofFixture.sol";

/// @dev Verifies a real Sepolia proof of an ENSv2 role, from the block's state root down to the
/// role bitmap stored in the registry.
contract StateProofTest is ProofFixture {
    /// @dev Slot of the `_roles` mapping in the deployed ETHRegistry.
    uint256 internal constant ROLES_SLOT = 2;

    function test_ReadsTheRegistryAccount() public view {
        (bool exists, StateProof.Account memory data) =
            StateProof.getAccount(stateRoot, registry, accountProof);
        assertTrue(exists);
        assertEq(data.nonce, registryNonce);
        assertEq(data.balance, 0);
        assertEq(data.storageRoot, registryStorageRoot);
        assertEq(data.codeHash, registryCodeHash);
    }

    function test_ReadsTheRoleFromTheStateRoot() public view {
        (, StateProof.Account memory data) =
            StateProof.getAccount(stateRoot, registry, accountProof);
        uint256 roles = StateProof.getStorage(data.storageRoot, roleSlot, roleProof);
        assertEq(roles, roleBitmap);
        assertGt(roles, 0);
    }

    function test_RoleSlotFollowsTheMappingLayout() public view {
        bytes32 inner = keccak256(abi.encode(resource, ROLES_SLOT));
        assertEq(keccak256(abi.encode(account, inner)), roleSlot);
    }

    function test_EmptySlotReadsZero() public view {
        assertEq(StateProof.getStorage(registryStorageRoot, emptySlot, emptySlotProof), 0);
    }

    function test_MissingAccountDoesNotExist() public view {
        (bool exists, StateProof.Account memory data) =
            StateProof.getAccount(stateRoot, missingAccount, missingAccountProof);
        assertFalse(exists);
        assertEq(data.nonce, 0);
        assertEq(data.storageRoot, bytes32(0));
    }

    function test_GasOfAFullRoleProof() public view {
        bytes[] memory accountNodes = accountProof;
        bytes[] memory roleNodes = roleProof;

        uint256 start = gasleft();
        (, StateProof.Account memory data) =
            StateProof.getAccount(stateRoot, registry, accountNodes);
        StateProof.getStorage(data.storageRoot, roleSlot, roleNodes);
        uint256 used = start - gasleft();
        console2.log("gas for account and role proof", used);
        assertLt(used, 400_000);
    }
}
