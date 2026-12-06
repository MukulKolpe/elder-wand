// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { console2 } from "forge-std/console2.sol";
import { EnsRoleProof } from "../../src/ens/EnsRoleProof.sol";
import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";
import { IL1StateOracle } from "../../src/oracle/IL1StateOracle.sol";
import { MerkleTrie } from "../../src/trie/MerkleTrie.sol";
import { HeaderBuilder } from "../oracle/HeaderBuilder.sol";
import { VerifierFixture } from "./VerifierFixture.sol";

/// @dev Caching a registry's storage root lets later checks skip the account proof.
contract EnsRoleVerifierCacheTest is VerifierFixture {
    function setUp() public override {
        super.setUp();
        oracle.checkpoint(header);
    }

    function test_CachesTheRegistryStorageRoot() public {
        vm.expectEmit(address(verifier));
        emit IEnsRoleVerifier.StorageRootCached(registry, blockNumber, registryStorageRoot);
        assertEq(
            verifier.cacheStorageRoot(registry, blockNumber, accountProof), registryStorageRoot
        );
        assertEq(verifier.storageRootAt(registry, blockNumber), registryStorageRoot);
    }

    function test_VerifiesWithoutAnAccountProofOnceCached() public {
        verifier.cacheStorageRoot(registry, blockNumber, accountProof);
        EnsRoleProof.Proof memory proof = _holderProof();
        proof.accountProof = new bytes[](0);
        assertEq(
            verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(proof)), roleWord
        );
    }

    function test_RevertWhen_StorageRootIsNotCached() public {
        EnsRoleProof.Proof memory proof = _holderProof();
        proof.accountProof = new bytes[](0);
        vm.expectRevert(
            abi.encodeWithSelector(
                IEnsRoleVerifier.StorageRootNotCached.selector, registry, blockNumber
            )
        );
        verifier.verify(_query(holder, ROLE_SET_RESOLVER), _fromCheckpoint(proof));
    }

    function test_RevertWhen_CachingABlockThatWasNeverRecorded() public {
        vm.expectRevert(abi.encodeWithSelector(IL1StateOracle.UnknownBlock.selector, 1));
        verifier.cacheStorageRoot(registry, 1, accountProof);
    }

    function test_RevertWhen_AccountProofIsFromAnotherBlock() public {
        bytes memory other = HeaderBuilder.build(blockNumber + 1, timestamp + 12, keccak256("x"));
        _holdBlock(keccak256(other));
        oracle.checkpoint(other);
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 0));
        verifier.cacheStorageRoot(registry, blockNumber + 1, accountProof);
    }

    function test_GasSavedByTheCache() public {
        IEnsRoleVerifier.Query memory query = _query(holder, ROLE_SET_RESOLVER);
        bytes memory full = _fromCheckpoint(_holderProof());
        EnsRoleProof.Proof memory short = _holderProof();
        short.accountProof = new bytes[](0);
        bytes memory cached = _fromCheckpoint(short);

        uint256 start = gasleft();
        verifier.verify(query, full);
        uint256 fullGas = start - gasleft();

        verifier.cacheStorageRoot(registry, blockNumber, accountProof);
        start = gasleft();
        verifier.verify(query, cached);
        uint256 cachedGas = start - gasleft();

        console2.log("verify with account proof", fullGas);
        console2.log("verify with cached storage root", cachedGas);
        assertLt(cachedGas, fullGas);
        assertLt(fullGas, 900_000);
    }
}
