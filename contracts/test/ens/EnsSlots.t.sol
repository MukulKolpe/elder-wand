// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { EnsSlots } from "../../src/ens/EnsSlots.sol";
import { EnsFixture } from "./EnsFixture.sol";

/// @dev Slot math checked against the slots the live Sepolia registry actually uses.
contract EnsSlotsTest is EnsFixture {
    /// @dev Role bits from ENSv2's `RegistryRolesLib`.
    uint256 internal constant ROLE_SET_SUBREGISTRY = 1 << 20;
    uint256 internal constant ROLE_SET_RESOLVER = 1 << 24;
    uint256 internal constant ROLE_CAN_TRANSFER_ADMIN = (1 << 28) << 128;

    function test_RoleSlotMatchesTheLiveRegistry() public view {
        assertEq(EnsSlots.roleSlot(labelId, holder), roleSlot);
        assertEq(EnsSlots.roleSlot(labelId, nonHolder), nonHolderRoleSlot);
    }

    function test_EntrySlotsMatchTheLiveRegistry() public view {
        assertEq(EnsSlots.entrySlot(labelId), entrySlot);
        assertEq(EnsSlots.expirySlot(labelId), expirySlot);
    }

    function test_DecodesTheLiveEntry() public view {
        assertEq(EnsSlots.eacVersionId(entryWord), 0);
        assertEq(EnsSlots.tokenVersionId(entryWord), 0);
        assertEq(EnsSlots.subregistry(entryWord), address(0));
        assertEq(EnsSlots.expiry(expiryWord), 1_828_033_968);
        assertEq(EnsSlots.resolver(expiryWord), 0xF9daB2582cA57d82Fce69CA7A7Bd285fFfAd27cF);
    }

    function test_HolderOwnsTheName() public view {
        uint256 owner = ROLE_SET_SUBREGISTRY | ROLE_SET_RESOLVER;
        uint256 admin = (owner << 128) | ROLE_CAN_TRANSFER_ADMIN;
        assertEq(roleWord, owner | admin);
    }

    function test_DecodesAPackedEntry() public pure {
        address sub = address(0xBEEF);
        uint256 word = 5 | (uint256(7) << 32) | (uint256(uint160(sub)) << 64);
        assertEq(EnsSlots.eacVersionId(word), 5);
        assertEq(EnsSlots.tokenVersionId(word), 7);
        assertEq(EnsSlots.subregistry(word), sub);

        address res = address(0xCAFE);
        uint256 second = 1_900_000_000 | (uint256(uint160(res)) << 64);
        assertEq(EnsSlots.expiry(second), 1_900_000_000);
        assertEq(EnsSlots.resolver(second), res);
    }

    function test_ResourceCarriesTheVersion() public view {
        assertEq(EnsSlots.resource(labelId, 0), labelId);
        assertEq(EnsSlots.resource(labelId, 3), labelId | 3);
        // A token id or resource with other version bits leads to the same name.
        assertEq(EnsSlots.resource(labelId | 9, 3), labelId | 3);
        assertEq(EnsSlots.entrySlot(labelId | 9), entrySlot);
    }

    function testFuzz_StorageIdClearsOnlyTheVersion(uint256 anyId) public pure {
        uint256 id = EnsSlots.storageId(anyId);
        assertEq(id & type(uint32).max, 0);
        assertEq(id >> 32, anyId >> 32);
    }

    function testFuzz_ResourceRoundTrips(uint256 anyId, uint32 version) public pure {
        uint256 res = EnsSlots.resource(anyId, version);
        assertEq(EnsSlots.storageId(res), EnsSlots.storageId(anyId));
        // forge-lint: disable-next-line(unsafe-typecast)
        assertEq(uint32(res), version);
    }
}
