// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { MerkleTrie } from "../../src/trie/MerkleTrie.sol";
import { StateProof } from "../../src/trie/StateProof.sol";
import { ProofFixture } from "./ProofFixture.sol";

/// @dev Exposes the library through external calls so reverts can be asserted.
contract StateProofHarness {
    function getAccount(bytes32 root, address who, bytes[] memory proof)
        external
        pure
        returns (bool, StateProof.Account memory)
    {
        return StateProof.getAccount(root, who, proof);
    }

    function getStorage(bytes32 root, bytes32 slot, bytes[] memory proof)
        external
        pure
        returns (uint256)
    {
        return StateProof.getStorage(root, slot, proof);
    }
}

/// @dev Every change to the real Sepolia proof must be rejected, never read as another value.
contract StateProofTamperTest is ProofFixture {
    StateProofHarness internal harness;

    function setUp() public override {
        super.setUp();
        harness = new StateProofHarness();
    }

    function test_RevertWhen_StateRootIsWrong() public {
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 0));
        harness.getAccount(blockHash, registry, accountProof);
    }

    function test_RevertWhen_StorageProofIsCheckedAgainstTheStateRoot() public {
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 0));
        harness.getStorage(stateRoot, roleSlot, roleProof);
    }

    function test_RevertWhen_LastNodeIsDropped() public {
        bytes[] memory proof = new bytes[](roleProof.length - 1);
        for (uint256 i; i < proof.length; ++i) {
            proof[i] = roleProof[i];
        }
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.MissingNode.selector, proof.length));
        harness.getStorage(registryStorageRoot, roleSlot, proof);
    }

    function test_RevertWhen_ANodeIsAppended() public {
        uint256 n = roleProof.length;
        bytes[] memory proof = new bytes[](n + 1);
        for (uint256 i; i < n; ++i) {
            proof[i] = roleProof[i];
        }
        proof[n] = roleProof[n - 1];
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.UnusedNodes.selector, n, n + 1));
        harness.getStorage(registryStorageRoot, roleSlot, proof);
    }

    function test_RevertWhen_RoleProofIsUsedForAnotherSlot() public {
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        harness.getStorage(registryStorageRoot, emptySlot, roleProof);
    }

    function test_RevertWhen_EmptySlotProofIsUsedForTheRoleSlot() public {
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        harness.getStorage(registryStorageRoot, roleSlot, emptySlotProof);
    }

    function test_RevertWhen_RegistryProofIsUsedForAnotherAccount() public {
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        harness.getAccount(stateRoot, account, accountProof);
    }

    function testFuzz_RevertWhen_AccountNodeIsAltered(uint256 index, uint256 offset, uint8 mask)
        public
    {
        bytes[] memory proof = accountProof;
        index = bound(index, 0, proof.length - 1);
        _flip(proof[index], offset, mask);
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, index));
        harness.getAccount(stateRoot, registry, proof);
    }

    function testFuzz_RevertWhen_StorageNodeIsAltered(uint256 index, uint256 offset, uint8 mask)
        public
    {
        bytes[] memory proof = roleProof;
        index = bound(index, 0, proof.length - 1);
        _flip(proof[index], offset, mask);
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, index));
        harness.getStorage(registryStorageRoot, roleSlot, proof);
    }

    /// @dev XORs one byte of `node` with a nonzero mask, in place.
    function _flip(bytes memory node, uint256 offset, uint8 mask) private pure {
        offset = bound(offset, 0, node.length - 1);
        if (mask == 0) mask = 1;
        node[offset] = node[offset] ^ bytes1(mask);
    }
}
