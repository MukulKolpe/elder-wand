// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";

/// @dev The only evidence the mock accepts.
bytes constant MOCK_EVIDENCE = "proofs of the name's roles";

/// @dev A verifier whose roles are set by the test. It checks the query the way the real one does,
/// so a wallet that asks for the wrong name, account or roles is refused.
contract MockEnsRoleVerifier is IEnsRoleVerifier {
    error BadEvidence();

    mapping(bytes32 key => uint256 roles) private _roles;

    function grant(address registry, uint256 labelId, address account, uint256 roles) external {
        _roles[_key(registry, labelId, account)] = roles;
    }

    function verify(Query calldata query, bytes calldata evidence)
        public
        view
        returns (uint256 roles)
    {
        if (query.roleBitmap == 0) revert EmptyRoleQuery();
        if (keccak256(evidence) != keccak256(MOCK_EVIDENCE)) revert BadEvidence();
        roles = _roles[_key(query.registry, query.labelId, query.account)];
        if (roles & query.roleBitmap != query.roleBitmap) {
            revert MissingRoles(roles, query.roleBitmap);
        }
    }

    function hasRoles(Query calldata query, bytes calldata evidence) external view returns (bool) {
        try this.verify(query, evidence) returns (uint256) {
            return true;
        } catch {
            return false;
        }
    }

    function cacheStorageRoot(address, uint256, bytes[] calldata) external pure returns (bytes32) {
        return bytes32(0);
    }

    function storageRootAt(address, uint256) external pure returns (bytes32) {
        return bytes32(0);
    }

    function _key(address registry, uint256 labelId, address account)
        private
        pure
        returns (bytes32)
    {
        return keccak256(abi.encode(registry, labelId, account));
    }
}
