// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";
import { IL1StateOracle } from "../../src/oracle/IL1StateOracle.sol";
import { VerifierFixture } from "./VerifierFixture.sol";

/// @dev The one-call check on a live ENSv2 name: roles, freshness and expiry.
contract EnsRoleVerifierTest is VerifierFixture {
    function test_VerifiesFromACheckpoint() public {
        oracle.checkpoint(header);
        uint256 roles =
            verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(_holderProof()));
        assertEq(roles, roleWord);
    }

    function test_VerifiesFromTheCurrentHeaderWithoutWriting() public view {
        uint256 roles =
            verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromHeader(_holderProof()));
        assertEq(roles, roleWord);
        assertEq(oracle.latestNumber(), 0);
    }

    function test_AdminRolesCanBeQueried() public view {
        uint256 wanted = ROLE_SET_RESOLVER | ROLE_SET_RESOLVER_ADMIN;
        assertEq(verifier.verify(_query(holder, wanted), _fromHeader(_holderProof())), roleWord);
    }

    function test_HasRoles() public view {
        assertTrue(
            verifier.hasRoles(_query(holder, ROLE_SET_RESOLVER), _fromHeader(_holderProof()))
        );
    }

    function test_RevertWhen_StateIsTooOld() public {
        oracle.checkpoint(header);
        vm.warp(timestamp + MAX_AGE + 1);
        vm.expectRevert(
            abi.encodeWithSelector(IEnsRoleVerifier.StaleState.selector, timestamp, MAX_AGE)
        );
        verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(_holderProof()));
    }

    function test_AcceptsEvidenceUpToMaxLagBehindTheNewestCheckpoint() public {
        oracle.checkpoint(header);
        _checkpointNewerBy(MAX_LAG);
        uint256 roles =
            verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(_holderProof()));
        assertEq(roles, roleWord);
    }

    function test_RevertWhen_ANewerCheckpointSupersedesTheEvidence() public {
        oracle.checkpoint(header);
        _checkpointNewerBy(MAX_LAG + 1);
        vm.expectRevert(
            abi.encodeWithSelector(
                IEnsRoleVerifier.SupersededState.selector,
                timestamp,
                timestamp + MAX_LAG + 1,
                MAX_LAG
            )
        );
        verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(_holderProof()));
    }

    function test_HeaderEvidenceIsNeverSuperseded() public {
        // A header is the block the L2 holds now, so no checkpoint can be newer. The rule is
        // skipped, which also keeps header evidence working before any checkpoint exists.
        _checkpointNewerBy(MAX_LAG + 1);
        uint256 roles =
            verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromHeader(_holderProof()));
        assertEq(roles, roleWord);
    }

    function test_NameWorksUntilTheLastSecond() public {
        oracle.checkpoint(header);
        IEnsRoleVerifier.Query memory query = _query(holder, ROLE_SET_RESOLVER);
        query.maxAge = 10 * 365 days;
        vm.warp(EXPIRY - 1);
        assertEq(verifier.verify(query, _fromCheckpoint(_holderProof())), roleWord);
    }

    function test_RevertWhen_NameHasExpired() public {
        oracle.checkpoint(header);
        IEnsRoleVerifier.Query memory query = _query(holder, ROLE_SET_RESOLVER);
        query.maxAge = 10 * 365 days;
        vm.warp(EXPIRY);
        vm.expectRevert(abi.encodeWithSelector(IEnsRoleVerifier.NameExpired.selector, EXPIRY));
        verifier.verify(query, _fromCheckpoint(_holderProof()));
    }

    function test_RevertWhen_RoleIsNotHeld() public {
        vm.expectRevert(
            abi.encodeWithSelector(IEnsRoleVerifier.MissingRoles.selector, roleWord, ROLE_REGISTRAR)
        );
        verifier.verify(_query(holder, ROLE_REGISTRAR), _fromHeader(_holderProof()));
    }

    function test_RevertWhen_AccountHoldsNothing() public {
        vm.expectRevert(
            abi.encodeWithSelector(IEnsRoleVerifier.MissingRoles.selector, 0, ROLE_SET_RESOLVER)
        );
        verifier.verify(_query(nonHolder, ROLE_SET_RESOLVER), _fromHeader(_nonHolderProof()));
    }

    function test_RevertWhen_QueryAsksForNoRoles() public {
        vm.expectRevert(IEnsRoleVerifier.EmptyRoleQuery.selector);
        verifier.verify(_query(holder, 0), _fromHeader(_holderProof()));
    }

    function test_RevertWhen_BlockWasNeverCheckpointed() public {
        vm.expectRevert(abi.encodeWithSelector(IL1StateOracle.UnknownBlock.selector, blockNumber));
        verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(_holderProof()));
    }

    function test_RevertWhen_HeaderIsNoLongerCurrent() public {
        bytes32 next = keccak256("the next block");
        _holdBlock(next);
        vm.expectRevert(
            abi.encodeWithSelector(IL1StateOracle.HeaderNotCurrent.selector, next, blockHash)
        );
        verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromHeader(_holderProof()));
    }

    function test_HasRolesSaysNoInsteadOfReverting() public {
        vm.warp(timestamp + MAX_AGE + 1);
        assertFalse(
            verifier.hasRoles(_query(holder, ROLE_SET_RESOLVER), _fromHeader(_holderProof()))
        );
        assertFalse(
            verifier.hasRoles(_query(nonHolder, ROLE_SET_RESOLVER), _fromHeader(_nonHolderProof()))
        );
    }
}
