// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { BlockHeader } from "../../src/oracle/BlockHeader.sol";

/// @dev Decodes a real Sepolia header. Its block is the one the role proof fixture comes from.
contract BlockHeaderTest is Test {
    bytes internal header;
    uint256 internal blockNumber;
    bytes32 internal blockHash;
    bytes32 internal parentHash;
    bytes32 internal stateRoot;
    uint256 internal timestamp;

    function setUp() public {
        string memory path = string.concat(vm.projectRoot(), "/test/fixtures/sepolia-header.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        string memory json = vm.readFile(path);
        header = vm.parseJsonBytes(json, ".header");
        blockNumber = vm.parseJsonUint(json, ".blockNumber");
        blockHash = vm.parseJsonBytes32(json, ".blockHash");
        parentHash = vm.parseJsonBytes32(json, ".parentHash");
        stateRoot = vm.parseJsonBytes32(json, ".stateRoot");
        timestamp = vm.parseJsonUint(json, ".timestamp");
    }

    function test_HeaderHashesToTheBlockHash() public view {
        assertEq(BlockHeader.decode(header).hash, blockHash);
    }

    function test_ReadsTheFields() public view {
        BlockHeader.Header memory h = BlockHeader.decode(header);
        assertEq(h.parentHash, parentHash);
        assertEq(h.stateRoot, stateRoot);
        assertEq(h.number, blockNumber);
        assertEq(h.timestamp, timestamp);
    }

    function test_StateRootIsTheOneTheRoleProofUses() public view {
        string memory path =
            string.concat(vm.projectRoot(), "/test/fixtures/sepolia-role-proof.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        string memory json = vm.readFile(path);
        assertEq(BlockHeader.decode(header).stateRoot, vm.parseJsonBytes32(json, ".stateRoot"));
        assertEq(vm.parseJsonUint(json, ".blockNumber"), blockNumber);
    }
}
