// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test, Vm } from "forge-std/Test.sol";
import { IL1StateOracle } from "../../src/oracle/IL1StateOracle.sol";
import { L1StateOracle } from "../../src/oracle/L1StateOracle.sol";
import { HeaderBuilder } from "./HeaderBuilder.sol";
import { MockL1Block } from "./MockL1Block.sol";

contract L1StateOracleTest is Test {
    MockL1Block internal l1Block;
    L1StateOracle internal oracle;

    bytes internal header;
    uint256 internal number;
    bytes32 internal blockHash;
    bytes32 internal stateRoot;
    uint256 internal timestamp;

    function setUp() public {
        string memory path = string.concat(vm.projectRoot(), "/test/fixtures/sepolia-header.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        string memory json = vm.readFile(path);
        header = vm.parseJsonBytes(json, ".header");
        number = vm.parseJsonUint(json, ".blockNumber");
        blockHash = vm.parseJsonBytes32(json, ".blockHash");
        stateRoot = vm.parseJsonBytes32(json, ".stateRoot");
        timestamp = vm.parseJsonUint(json, ".timestamp");

        l1Block = new MockL1Block();
        oracle = new L1StateOracle(l1Block);
        _holdBlock(blockHash);
    }

    function test_RecordsTheCurrentBlock() public {
        vm.expectEmit(address(oracle));
        emit IL1StateOracle.Checkpointed(number, blockHash, stateRoot, timestamp);
        assertEq(oracle.checkpoint(header), number);

        (bytes32 root, uint256 time) = oracle.stateRootAt(number);
        assertEq(root, stateRoot);
        assertEq(time, timestamp);

        (uint256 latestNumber, bytes32 latestRoot, uint256 latestTime) = oracle.latest();
        assertEq(latestNumber, number);
        assertEq(latestRoot, stateRoot);
        assertEq(latestTime, timestamp);
    }

    function test_AnyoneCanCheckpoint() public {
        vm.prank(makeAddr("anyone"));
        oracle.checkpoint(header);
        assertEq(oracle.latestNumber(), number);
    }

    function test_RevertWhen_HeaderIsNotCurrent() public {
        bytes32 other = keccak256("another block");
        _holdBlock(other);
        vm.expectRevert(
            abi.encodeWithSelector(IL1StateOracle.HeaderNotCurrent.selector, other, blockHash)
        );
        oracle.checkpoint(header);
    }

    function test_RecordedBlockOutlivesTheL1BlockUpdate() public {
        oracle.checkpoint(header);
        bytes32 next = keccak256("the next block");
        _holdBlock(next);

        vm.expectRevert(
            abi.encodeWithSelector(IL1StateOracle.HeaderNotCurrent.selector, next, blockHash)
        );
        oracle.checkpoint(header);
        (bytes32 root,) = oracle.stateRootAt(number);
        assertEq(root, stateRoot);
    }

    function test_SecondCheckpointChangesNothing() public {
        oracle.checkpoint(header);
        vm.recordLogs();
        assertEq(oracle.checkpoint(header), number);
        Vm.Log[] memory logs = vm.getRecordedLogs();
        assertEq(logs.length, 0);
    }

    function test_LatestOnlyMovesForward() public {
        oracle.checkpoint(header);

        bytes32 olderRoot = keccak256("older state");
        bytes memory older = HeaderBuilder.build(number - 10, timestamp - 120, olderRoot);
        _holdBlock(keccak256(older));
        oracle.checkpoint(older);

        assertEq(oracle.latestNumber(), number);
        (bytes32 root,) = oracle.stateRootAt(number - 10);
        assertEq(root, olderRoot);
    }

    function test_ReadCurrentRecordsNothing() public {
        (uint256 n, bytes32 root, uint256 time) = oracle.readCurrent(header);
        assertEq(n, number);
        assertEq(root, stateRoot);
        assertEq(time, timestamp);

        assertEq(oracle.latestNumber(), 0);
        vm.expectRevert(abi.encodeWithSelector(IL1StateOracle.UnknownBlock.selector, number));
        oracle.stateRootAt(number);
    }

    function test_RevertWhen_ReadCurrentGetsAnOldHeader() public {
        bytes32 next = keccak256("the next block");
        _holdBlock(next);
        vm.expectRevert(
            abi.encodeWithSelector(IL1StateOracle.HeaderNotCurrent.selector, next, blockHash)
        );
        oracle.readCurrent(header);
    }

    function test_RevertWhen_BlockIsUnknown() public {
        vm.expectRevert(abi.encodeWithSelector(IL1StateOracle.UnknownBlock.selector, 123));
        oracle.stateRootAt(123);
    }

    function test_RevertWhen_NothingIsRecordedYet() public {
        vm.expectRevert(abi.encodeWithSelector(IL1StateOracle.UnknownBlock.selector, 0));
        oracle.latest();
    }

    function test_PredeployAddress() public view {
        assertEq(oracle.L1_BLOCK_PREDEPLOY(), 0x4200000000000000000000000000000000000015);
    }

    /// @dev Makes the mock report `hash` as the current Ethereum block.
    function _holdBlock(bytes32 hash) private {
        // forge-lint: disable-next-line(unsafe-typecast)
        l1Block.set(uint64(number), uint64(timestamp), hash);
    }
}
