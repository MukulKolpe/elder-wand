// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { console2 } from "forge-std/console2.sol";
import { EnsRoleProof } from "../../src/ens/EnsRoleProof.sol";
import { MerkleTrie } from "../../src/trie/MerkleTrie.sol";
import { TrieBuilder } from "../trie/TrieBuilder.sol";
import { EnsFixture } from "./EnsFixture.sol";

/// @dev Exposes the library through external calls so reverts can be asserted.
contract EnsRoleProofHarness {
    function prove(
        bytes32 root,
        address registry,
        uint256 labelId,
        address account,
        EnsRoleProof.Proof memory proof
    ) external pure returns (EnsRoleProof.NameRoles memory) {
        return EnsRoleProof.prove(root, registry, labelId, account, proof);
    }
}

/// @dev Proves a live ENSv2 name's roles and expiry from a Sepolia state root.
contract EnsRoleProofTest is EnsFixture {
    EnsRoleProofHarness internal harness;

    function setUp() public override {
        super.setUp();
        harness = new EnsRoleProofHarness();
    }

    function test_ProvesTheOwnersRolesAndExpiry() public view {
        EnsRoleProof.NameRoles memory r =
            EnsRoleProof.prove(stateRoot, registry, labelId, holder, _holderProof());
        assertEq(r.roles, roleWord);
        assertEq(r.expiry, 1_828_033_968);
        assertEq(r.resource, labelId);
        assertEq(r.storageRoot, registryStorageRoot);
    }

    function test_AccountWithoutRolesReadsZero() public view {
        EnsRoleProof.Proof memory proof = _holderProof();
        proof.roleProof = nonHolderRoleProof;
        assertEq(EnsRoleProof.prove(stateRoot, registry, labelId, nonHolder, proof).roles, 0);
    }

    function test_ProvesFromATrustedStorageRoot() public view {
        EnsRoleProof.Proof memory proof = _holderProof();
        proof.accountProof = new bytes[](0);
        EnsRoleProof.NameRoles memory r =
            EnsRoleProof.proveFromStorageRoot(registryStorageRoot, labelId, holder, proof);
        assertEq(r.roles, roleWord);
        assertEq(r.expiry, 1_828_033_968);
    }

    function test_RevertWhen_HolderClaimsWithTheNonHoldersProof() public {
        EnsRoleProof.Proof memory proof = _holderProof();
        proof.roleProof = nonHolderRoleProof;
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        harness.prove(stateRoot, registry, labelId, holder, proof);
    }

    function test_RevertWhen_EntryAndExpiryProofsAreSwapped() public {
        EnsRoleProof.Proof memory proof = _holderProof();
        (proof.entryProof, proof.expiryProof) = (proof.expiryProof, proof.entryProof);
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        harness.prove(stateRoot, registry, labelId, holder, proof);
    }

    function test_RevertWhen_RegistryHasNoAccount() public {
        // A state trie whose only account is somebody else's.
        bytes32 otherKey = keccak256(abi.encodePacked(address(0xBEEF)));
        bytes memory leaf = TrieBuilder.leaf(_nibbles(otherKey), hex"c4808080c0");
        bytes[] memory onlyNode = new bytes[](1);
        onlyNode[0] = leaf;
        EnsRoleProof.Proof memory proof = _holderProof();
        proof.accountProof = onlyNode;

        vm.expectRevert(abi.encodeWithSelector(EnsRoleProof.RegistryNotFound.selector, registry));
        harness.prove(keccak256(leaf), registry, labelId, holder, proof);
    }

    function test_GasOfAFullNameProof() public view {
        EnsRoleProof.Proof memory proof = _holderProof();
        uint256 start = gasleft();
        EnsRoleProof.prove(stateRoot, registry, labelId, holder, proof);
        uint256 used = start - gasleft();
        console2.log("gas for account, entry, expiry and role proofs", used);
        assertLt(used, 800_000);
    }

    function _nibbles(bytes32 key) private pure returns (bytes memory out) {
        out = new bytes(64);
        for (uint256 i; i < 32; ++i) {
            out[2 * i] = key[i] >> 4;
            out[2 * i + 1] = key[i] & 0x0f;
        }
    }
}
