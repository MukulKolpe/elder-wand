// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Nibbles } from "../../src/trie/Nibbles.sol";

/// @dev Exposes the library through external calls so reverts can be asserted.
contract NibblesHarness {
    function decodeCompact(bytes memory path) external pure returns (bool, bytes memory) {
        return Nibbles.decodeCompact(path);
    }
}

contract NibblesTest is Test {
    NibblesHarness internal harness;

    function setUp() public {
        harness = new NibblesHarness();
    }

    function test_FromBytesSplitsHighThenLow() public pure {
        assertEq(Nibbles.fromBytes(hex"12ab"), hex"01020a0b");
    }

    function test_FromBytesOfNothingIsNothing() public pure {
        assertEq(Nibbles.fromBytes("").length, 0);
    }

    function test_DecodeEvenExtension() public pure {
        (bool isLeaf, bytes memory nibbles) = Nibbles.decodeCompact(hex"001234");
        assertFalse(isLeaf);
        assertEq(nibbles, hex"01020304");
    }

    function test_DecodeOddExtension() public pure {
        (bool isLeaf, bytes memory nibbles) = Nibbles.decodeCompact(hex"1123");
        assertFalse(isLeaf);
        assertEq(nibbles, hex"010203");
    }

    function test_DecodeEvenLeaf() public pure {
        (bool isLeaf, bytes memory nibbles) = Nibbles.decodeCompact(hex"20abcd");
        assertTrue(isLeaf);
        assertEq(nibbles, hex"0a0b0c0d");
    }

    function test_DecodeOddLeaf() public pure {
        (bool isLeaf, bytes memory nibbles) = Nibbles.decodeCompact(hex"3f1c");
        assertTrue(isLeaf);
        assertEq(nibbles, hex"0f010c");
    }

    function test_DecodeLeafWithNoPath() public pure {
        (bool isLeaf, bytes memory nibbles) = Nibbles.decodeCompact(hex"20");
        assertTrue(isLeaf);
        assertEq(nibbles.length, 0);
    }

    function test_RevertWhen_CompactPathIsEmpty() public {
        vm.expectRevert(Nibbles.BadCompactPath.selector);
        harness.decodeCompact("");
    }

    function test_RevertWhen_CompactFlagIsUnknown() public {
        vm.expectRevert(Nibbles.BadCompactPath.selector);
        harness.decodeCompact(hex"4012");
    }

    function test_RevertWhen_EvenPathPadIsNotZero() public {
        vm.expectRevert(Nibbles.BadCompactPath.selector);
        harness.decodeCompact(hex"2512");
    }

    function test_CommonPrefixStopsAtFirstDifference() public pure {
        assertEq(Nibbles.commonPrefix(hex"010203", hex"0a01020f", 1), 2);
    }

    function test_CommonPrefixIsBoundedBySegment() public pure {
        assertEq(Nibbles.commonPrefix(hex"0102", hex"01020304", 0), 2);
    }

    function test_CommonPrefixIsBoundedByKey() public pure {
        assertEq(Nibbles.commonPrefix(hex"03040506", hex"01020304", 2), 2);
    }

    function test_CommonPrefixPastTheKeyIsZero() public pure {
        assertEq(Nibbles.commonPrefix(hex"01", hex"0102", 2), 0);
        assertEq(Nibbles.commonPrefix(hex"01", hex"0102", 9), 0);
    }

    function testFuzz_FromBytesRoundTrips(bytes memory data) public pure {
        bytes memory nibbles = Nibbles.fromBytes(data);
        assertEq(nibbles.length, data.length * 2);
        for (uint256 i; i < data.length; ++i) {
            uint8 high = uint8(nibbles[2 * i]);
            uint8 low = uint8(nibbles[2 * i + 1]);
            assertLt(high, 16);
            assertLt(low, 16);
            assertEq(uint8(data[i]), high * 16 + low);
        }
    }

    function testFuzz_EvenLeafRoundTrips(bytes memory packed) public pure {
        (bool isLeaf, bytes memory nibbles) = Nibbles.decodeCompact(bytes.concat(hex"20", packed));
        assertTrue(isLeaf);
        assertEq(nibbles, Nibbles.fromBytes(packed));
    }
}
