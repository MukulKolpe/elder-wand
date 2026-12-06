// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { RLPReader } from "../../src/rlp/RLPReader.sol";
import { BlockHeader } from "../../src/oracle/BlockHeader.sol";
import { TrieBuilder } from "../trie/TrieBuilder.sol";
import { HeaderBuilder } from "./HeaderBuilder.sol";

/// @dev Exposes the library through an external call so reverts can be asserted.
contract BlockHeaderHarness {
    function decode(bytes memory header) external pure returns (BlockHeader.Header memory) {
        return BlockHeader.decode(header);
    }
}

/// @dev Headers built by hand: older and newer field counts, and malformed fields.
contract BlockHeaderShapesTest is Test {
    BlockHeaderHarness internal harness;

    uint256 internal constant MERGE_BLOCK = 15_537_394;
    uint256 internal constant MERGE_TIME = 1_663_224_179;
    bytes32 internal constant ROOT = keccak256("state");

    function setUp() public {
        harness = new BlockHeaderHarness();
    }

    function test_DecodesALondonHeader() public view {
        bytes memory header = TrieBuilder.list(_fields(16));
        BlockHeader.Header memory h = harness.decode(header);
        assertEq(h.hash, keccak256(header));
        assertEq(h.parentHash, keccak256("parent"));
        assertEq(h.stateRoot, ROOT);
        assertEq(h.number, MERGE_BLOCK);
        assertEq(h.timestamp, MERGE_TIME);
    }

    function test_IgnoresFieldsAddedByLaterForks() public view {
        BlockHeader.Header memory h = harness.decode(TrieBuilder.list(_fields(40)));
        assertEq(h.number, MERGE_BLOCK);
        assertEq(h.stateRoot, ROOT);
    }

    function test_BlockZeroDecodes() public view {
        assertEq(harness.decode(HeaderBuilder.build(0, MERGE_TIME, ROOT)).number, 0);
    }

    function test_RevertWhen_HeaderHasTooFewFields() public {
        vm.expectRevert(abi.encodeWithSelector(BlockHeader.TooFewFields.selector, 15));
        harness.decode(TrieBuilder.list(_fields(15)));
    }

    function test_RevertWhen_HeaderIsNotAList() public {
        vm.expectRevert(RLPReader.ExpectedList.selector);
        harness.decode(TrieBuilder.str(abi.encodePacked(keccak256("not a header"))));
    }

    function test_RevertWhen_StateRootIsShort() public {
        bytes[] memory fields = _fields(16);
        fields[3] = TrieBuilder.str(new bytes(31));
        vm.expectRevert(abi.encodeWithSelector(RLPReader.UnexpectedLength.selector, 32, 31));
        harness.decode(TrieBuilder.list(fields));
    }

    function test_RevertWhen_NumberIsLongerThan32Bytes() public {
        bytes[] memory fields = _fields(16);
        fields[8] = TrieBuilder.str(new bytes(33));
        vm.expectRevert(abi.encodeWithSelector(RLPReader.UnexpectedLength.selector, 32, 33));
        harness.decode(TrieBuilder.list(fields));
    }

    function test_RevertWhen_TimestampIsAList() public {
        bytes[] memory fields = _fields(16);
        fields[11] = TrieBuilder.list(new bytes[](0));
        vm.expectRevert(RLPReader.ExpectedString.selector);
        harness.decode(TrieBuilder.list(fields));
    }

    function _fields(uint256 count) private pure returns (bytes[] memory) {
        return HeaderBuilder.fields(count, MERGE_BLOCK, MERGE_TIME, ROOT);
    }
}
