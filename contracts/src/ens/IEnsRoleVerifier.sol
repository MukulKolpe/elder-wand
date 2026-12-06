// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { EnsRoleProof } from "./EnsRoleProof.sol";

/// @title IEnsRoleVerifier
/// @notice One call for any L2 contract: does this account hold these roles on this ENSv2 name,
/// according to recent Ethereum state?
interface IEnsRoleVerifier {
    /// @notice What to check.
    struct Query {
        /// @dev The ENSv2 registry that holds the name on Ethereum.
        address registry;
        /// @dev The name's labelhash, token id or resource in that registry.
        uint256 labelId;
        /// @dev The account whose roles are checked.
        address account;
        /// @dev Every bit set here must be held.
        uint256 roleBitmap;
        /// @dev The oldest Ethereum state accepted, in seconds before now.
        uint256 maxAge;
        /// @dev How far checkpoint evidence may trail the oracle's newest checkpoint, in seconds
        /// of Ethereum time. Once a block from after a revocation is checkpointed, evidence from
        /// before it stops working within this window. Header evidence is always the newest.
        uint256 maxLag;
    }

    /// @notice The evidence for a query, passed ABI-encoded.
    struct Evidence {
        /// @dev The Ethereum block the proofs are for. Ignored when `header` is set.
        uint256 l1Block;
        /// @dev Empty to use the oracle's checkpoint of `l1Block`. Otherwise the header of the
        /// block the L2 holds right now, which is checked without writing anything.
        bytes header;
        /// @dev The name's proofs. `accountProof` may be empty once the storage root is cached.
        EnsRoleProof.Proof proof;
    }

    event StorageRootCached(address indexed registry, uint256 indexed l1Block, bytes32 storageRoot);

    error EmptyRoleQuery();
    error StaleState(uint256 l1Timestamp, uint256 maxAge);
    error SupersededState(uint256 l1Timestamp, uint256 newestTimestamp, uint256 maxLag);
    error NameExpired(uint64 expiry);
    error MissingRoles(uint256 held, uint256 wanted);
    error StorageRootNotCached(address registry, uint256 l1Block);

    /// @notice Returns the account's role bitmap on the name if every queried role is held, the
    /// state is fresh enough and not superseded by a newer checkpoint, and the name has not
    /// expired. Reverts otherwise.
    function verify(Query calldata query, bytes calldata evidence)
        external
        view
        returns (uint256 roles);

    /// @notice Same as `verify`, but returns false instead of reverting.
    function hasRoles(Query calldata query, bytes calldata evidence) external view returns (bool);

    /// @notice Records `registry`'s storage root at checkpointed block `l1Block`, so later proofs
    /// can skip the account proof. Anyone may call.
    function cacheStorageRoot(address registry, uint256 l1Block, bytes[] calldata accountProof)
        external
        returns (bytes32 storageRoot);

    /// @notice A cached storage root, or zero if none.
    function storageRootAt(address registry, uint256 l1Block) external view returns (bytes32);
}
