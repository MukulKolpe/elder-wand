// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IL1StateOracle } from "../oracle/IL1StateOracle.sol";
import { StateProof } from "../trie/StateProof.sol";
import { EnsRoleProof } from "./EnsRoleProof.sol";
import { IEnsRoleVerifier } from "./IEnsRoleVerifier.sol";

/// @title EnsRoleVerifier
/// @notice Answers, on an L2, whether an account holds roles on an ENSv2 name on Ethereum.
/// @dev State roots come from `L1StateOracle`, so the answer is only as recent as the L1 block the
/// L2 holds. A name's roles are void from its expiry on, measured against this chain's clock.
contract EnsRoleVerifier is IEnsRoleVerifier {
    /// @notice Where Ethereum state roots come from.
    IL1StateOracle public immutable ORACLE;

    mapping(address registry => mapping(uint256 l1Block => bytes32 storageRoot)) private
        _storageRoots;

    constructor(IL1StateOracle oracle) {
        ORACLE = oracle;
    }

    /// @inheritdoc IEnsRoleVerifier
    function verify(Query calldata query, bytes calldata evidence)
        public
        view
        returns (uint256 roles)
    {
        if (query.roleBitmap == 0) revert EmptyRoleQuery();
        Evidence memory e = abi.decode(evidence, (Evidence));

        (uint256 l1Block, bytes32 stateRoot, uint256 l1Timestamp) = _state(e);
        if (block.timestamp > l1Timestamp && block.timestamp - l1Timestamp > query.maxAge) {
            revert StaleState(l1Timestamp, query.maxAge);
        }
        if (e.header.length == 0) _checkNotSuperseded(l1Timestamp, query.maxLag);

        EnsRoleProof.NameRoles memory r;
        if (e.proof.accountProof.length == 0) {
            bytes32 storageRoot = _storageRoots[query.registry][l1Block];
            if (storageRoot == bytes32(0)) revert StorageRootNotCached(query.registry, l1Block);
            r = EnsRoleProof.proveFromStorageRoot(
                storageRoot, query.labelId, query.account, e.proof
            );
        } else {
            r = EnsRoleProof.prove(stateRoot, query.registry, query.labelId, query.account, e.proof);
        }

        if (block.timestamp >= r.expiry) revert NameExpired(r.expiry);
        if (r.roles & query.roleBitmap != query.roleBitmap) {
            revert MissingRoles(r.roles, query.roleBitmap);
        }
        return r.roles;
    }

    /// @inheritdoc IEnsRoleVerifier
    function hasRoles(Query calldata query, bytes calldata evidence) external view returns (bool) {
        try this.verify(query, evidence) returns (uint256) {
            return true;
        } catch {
            return false;
        }
    }

    /// @inheritdoc IEnsRoleVerifier
    function cacheStorageRoot(address registry, uint256 l1Block, bytes[] calldata accountProof)
        external
        returns (bytes32 storageRoot)
    {
        (bytes32 stateRoot,) = ORACLE.stateRootAt(l1Block);
        (bool exists, StateProof.Account memory registryAccount) =
            StateProof.getAccount(stateRoot, registry, accountProof);
        if (!exists) revert EnsRoleProof.RegistryNotFound(registry);

        storageRoot = registryAccount.storageRoot;
        _storageRoots[registry][l1Block] = storageRoot;
        emit StorageRootCached(registry, l1Block, storageRoot);
    }

    /// @inheritdoc IEnsRoleVerifier
    function storageRootAt(address registry, uint256 l1Block) external view returns (bytes32) {
        return _storageRoots[registry][l1Block];
    }

    /// @dev The Ethereum block, state root and timestamp the evidence points at.
    /// @dev Checkpoint evidence may name any recorded block, including one from before a
    /// revocation. Holding it close to the newest checkpoint makes a revocation take effect once a
    /// later block is checkpointed, rather than only after `maxAge`.
    function _checkNotSuperseded(uint256 l1Timestamp, uint256 maxLag) private view {
        (,, uint256 newest) = ORACLE.latest();
        if (newest > l1Timestamp && newest - l1Timestamp > maxLag) {
            revert SupersededState(l1Timestamp, newest, maxLag);
        }
    }

    function _state(Evidence memory e)
        private
        view
        returns (uint256 l1Block, bytes32 stateRoot, uint256 l1Timestamp)
    {
        if (e.header.length != 0) return ORACLE.readCurrent(e.header);
        (stateRoot, l1Timestamp) = ORACLE.stateRootAt(e.l1Block);
        l1Block = e.l1Block;
    }
}
