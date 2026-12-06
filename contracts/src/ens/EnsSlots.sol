// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title EnsSlots
/// @notice Where ENSv2's `PermissionedRegistry` keeps roles and names in storage.
/// @dev The .eth registry and the user registries that hold subnames share one layout: `_roles` at
/// slot 2 and `_entries` at slot 264. Both come from the `storageLayout` of the Sepolia deployment
/// artifacts and were checked against the live registry. A registry upgrade that moves them needs a
/// new version of this library. See `docs/ens-storage.md`.
library EnsSlots {
    /// @notice `mapping(uint256 resource => mapping(address account => uint256 roleBitmap))`.
    uint256 internal constant ROLES_SLOT = 2;

    /// @notice `mapping(uint256 storageId => Entry)`, two slots per entry.
    uint256 internal constant ENTRIES_SLOT = 264;

    /// @notice A name's id with its 32 version bits cleared. Entries are stored under this key.
    /// @dev `anyId` may be a labelhash, a token id or a resource. Matches ENSv2's
    /// `LibLabel.withVersion(anyId, 0)`.
    function storageId(uint256 anyId) internal pure returns (uint256) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return anyId ^ uint32(anyId);
    }

    /// @notice The access-control resource of a name at access-control version `version`.
    /// @dev Roles live under this resource. Re-registering a name bumps the version, so roles from
    /// before do not carry over.
    function resource(uint256 anyId, uint32 version) internal pure returns (uint256) {
        return storageId(anyId) ^ version;
    }

    /// @notice The slot of `_roles[nameResource][account]`.
    function roleSlot(uint256 nameResource, address account) internal pure returns (bytes32) {
        // forge-lint: disable-next-line(asm-keccak256)
        bytes32 inner = keccak256(abi.encode(nameResource, ROLES_SLOT));
        // forge-lint: disable-next-line(asm-keccak256)
        return keccak256(abi.encode(account, inner));
    }

    /// @notice The first slot of a name's entry: `eacVersionId`, `tokenVersionId`, `subregistry`.
    function entrySlot(uint256 anyId) internal pure returns (bytes32) {
        // forge-lint: disable-next-line(asm-keccak256)
        return keccak256(abi.encode(storageId(anyId), ENTRIES_SLOT));
    }

    /// @notice The second slot of a name's entry: `expiry`, `resolver`.
    function expirySlot(uint256 anyId) internal pure returns (bytes32) {
        return bytes32(uint256(entrySlot(anyId)) + 1);
    }

    /// @notice Bits 0 to 31 of the first entry slot.
    function eacVersionId(uint256 entryWord) internal pure returns (uint32) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint32(entryWord);
    }

    /// @notice Bits 32 to 63 of the first entry slot.
    function tokenVersionId(uint256 entryWord) internal pure returns (uint32) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint32(entryWord >> 32);
    }

    /// @notice Bits 64 to 223 of the first entry slot.
    function subregistry(uint256 entryWord) internal pure returns (address) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return address(uint160(entryWord >> 64));
    }

    /// @notice Bits 0 to 63 of the second entry slot. The name is expired from this time on.
    function expiry(uint256 expiryWord) internal pure returns (uint64) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return uint64(expiryWord);
    }

    /// @notice Bits 64 to 223 of the second entry slot.
    function resolver(uint256 expiryWord) internal pure returns (address) {
        // forge-lint: disable-next-line(unsafe-typecast)
        return address(uint160(expiryWord >> 64));
    }
}
