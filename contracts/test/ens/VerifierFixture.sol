// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { EnsRoleProof } from "../../src/ens/EnsRoleProof.sol";
import { EnsRoleVerifier } from "../../src/ens/EnsRoleVerifier.sol";
import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";
import { IL1StateOracle } from "../../src/oracle/IL1StateOracle.sol";
import { L1StateOracle } from "../../src/oracle/L1StateOracle.sol";
import { MockL1Block } from "../oracle/MockL1Block.sol";
import { EnsFixture } from "./EnsFixture.sol";

/// @dev An oracle and a verifier on a pretend L2 whose `L1Block` holds the fixture's block. The
/// L2 clock starts one minute after that block.
abstract contract VerifierFixture is EnsFixture {
    uint256 internal constant ROLE_REGISTRAR = 1;
    uint256 internal constant ROLE_SET_RESOLVER = 1 << 24;
    uint256 internal constant ROLE_SET_RESOLVER_ADMIN = ROLE_SET_RESOLVER << 128;
    uint64 internal constant EXPIRY = 1_828_033_968;
    uint256 internal constant MAX_AGE = 1 hours;
    uint256 internal constant MAX_LAG = 2 minutes;

    MockL1Block internal l1Block;
    L1StateOracle internal oracle;
    EnsRoleVerifier internal verifier;

    function setUp() public virtual override {
        super.setUp();
        l1Block = new MockL1Block();
        oracle = new L1StateOracle(l1Block);
        verifier = new EnsRoleVerifier(oracle);
        _holdBlock(blockHash);
        vm.warp(timestamp + 1 minutes);
    }

    function _query(address account, uint256 roles)
        internal
        view
        returns (IEnsRoleVerifier.Query memory)
    {
        return IEnsRoleVerifier.Query({
            registry: registry,
            labelId: labelId,
            account: account,
            roleBitmap: roles,
            maxAge: MAX_AGE,
            maxLag: MAX_LAG
        });
    }

    /// @dev Evidence that points at the oracle's checkpoint of the fixture block.
    function _fromCheckpoint(EnsRoleProof.Proof memory proof) internal view returns (bytes memory) {
        return
            abi.encode(
                IEnsRoleVerifier.Evidence({ l1Block: blockNumber, header: "", proof: proof })
            );
    }

    /// @dev Evidence that carries the header of the block the L2 holds right now.
    function _fromHeader(EnsRoleProof.Proof memory proof) internal view returns (bytes memory) {
        return abi.encode(IEnsRoleVerifier.Evidence({ l1Block: 0, header: header, proof: proof }));
    }

    function _nonHolderProof() internal view returns (EnsRoleProof.Proof memory proof) {
        proof = _holderProof();
        proof.roleProof = nonHolderRoleProof;
    }

    /// @dev Pretends the oracle has since checkpointed a block `lag` seconds newer than the
    /// fixture's, as a keeper would after a revocation. The fixture holds one real header, so the
    /// newer checkpoint is mocked.
    function _checkpointNewerBy(uint256 lag) internal {
        vm.mockCall(
            address(oracle),
            abi.encodeCall(IL1StateOracle.latest, ()),
            abi.encode(blockNumber + lag / 12, keccak256("a newer state root"), timestamp + lag)
        );
    }

    /// @dev Makes the mock `L1Block` report `hash` as the current Ethereum block.
    function _holdBlock(bytes32 hash) internal {
        // forge-lint: disable-next-line(unsafe-typecast)
        l1Block.set(uint64(blockNumber), uint64(timestamp), hash);
    }
}
