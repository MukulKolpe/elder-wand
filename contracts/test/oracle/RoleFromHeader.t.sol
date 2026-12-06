// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { console2 } from "forge-std/console2.sol";
import { IL1StateOracle } from "../../src/oracle/IL1StateOracle.sol";
import { L1StateOracle } from "../../src/oracle/L1StateOracle.sol";
import { StateProof } from "../../src/trie/StateProof.sol";
import { ProofFixture } from "../trie/ProofFixture.sol";
import { MockL1Block } from "./MockL1Block.sol";

/// @dev The whole path on an L2: the L1 block hash the L2 holds, the header that hashes to it,
/// the state root inside it, and the ENSv2 role bitmap under that root.
contract RoleFromHeaderTest is ProofFixture {
    MockL1Block internal l1Block;
    L1StateOracle internal oracle;
    bytes internal header;

    function setUp() public override {
        super.setUp();
        string memory path = string.concat(vm.projectRoot(), "/test/fixtures/sepolia-header.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        header = vm.parseJsonBytes(vm.readFile(path), ".header");

        l1Block = new MockL1Block();
        oracle = new L1StateOracle(l1Block);
        // forge-lint: disable-next-line(unsafe-typecast)
        l1Block.set(uint64(blockNumber), 0, blockHash);
    }

    function test_ProvesARoleFromACheckpoint() public {
        oracle.checkpoint(header);
        (bytes32 root,) = oracle.stateRootAt(blockNumber);
        assertEq(_role(root), roleBitmap);
    }

    function test_ProvesARoleFromTheCurrentHeaderInAView() public view {
        (, bytes32 root,) = oracle.readCurrent(header);
        assertEq(_role(root), roleBitmap);
    }

    function test_RevertWhen_TheL2HasMovedOnAndNothingWasRecorded() public {
        l1Block.set(0, 0, keccak256("a later block"));
        vm.expectRevert(
            abi.encodeWithSelector(
                IL1StateOracle.HeaderNotCurrent.selector, keccak256("a later block"), blockHash
            )
        );
        oracle.readCurrent(header);
    }

    function test_GasOfACheckpoint() public {
        bytes memory h = header;
        uint256 start = gasleft();
        oracle.checkpoint(h);
        uint256 used = start - gasleft();
        console2.log("gas for a checkpoint", used);
        assertLt(used, 150_000);
    }

    /// @dev Reads the fixture's role bitmap under `root`, the way the wallet will.
    function _role(bytes32 root) private view returns (uint256) {
        (bool exists, StateProof.Account memory registryAccount) =
            StateProof.getAccount(root, registry, accountProof);
        assertTrue(exists);
        return StateProof.getStorage(registryAccount.storageRoot, roleSlot, roleProof);
    }
}
