// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { RLPReader } from "../../src/rlp/RLPReader.sol";

/// @dev Exposes the library through external calls so reverts can be asserted.
contract RLPHarness {
    using RLPReader for bytes;
    using RLPReader for RLPReader.Item;

    function itemLength(bytes memory data) external pure returns (uint256) {
        return data.toItem().len;
    }

    function listLength(bytes memory data) external pure returns (uint256) {
        return data.toItem().readList().length;
    }

    function readBytes(bytes memory data) external pure returns (bytes memory) {
        return data.toItem().readBytes();
    }

    function readUint(bytes memory data) external pure returns (uint256) {
        return data.toItem().readUint();
    }

    function readBytes32(bytes memory data) external pure returns (bytes32) {
        return data.toItem().readBytes32();
    }

    function readAddress(bytes memory data) external pure returns (address) {
        return data.toItem().readAddress();
    }
}

contract RLPReaderMalformedTest is Test {
    RLPHarness internal harness;

    function setUp() public {
        harness = new RLPHarness();
    }

    function test_RevertWhen_InputIsEmpty() public {
        vm.expectRevert(RLPReader.EmptyInput.selector);
        harness.itemLength("");
    }

    function test_RevertWhen_BytesFollowTheItem() public {
        vm.expectRevert(RLPReader.TrailingBytes.selector);
        harness.itemLength(hex"8000");
    }

    function test_RevertWhen_StringRunsPastTheBuffer() public {
        vm.expectRevert(RLPReader.LengthOutOfBounds.selector);
        harness.itemLength(hex"83646f");
    }

    function test_RevertWhen_LengthBytesRunPastTheBuffer() public {
        vm.expectRevert(RLPReader.LengthOutOfBounds.selector);
        harness.itemLength(hex"b9");
    }

    function test_RevertWhen_ChildRunsPastItsList() public {
        // The list holds two bytes, but its child claims a three-byte payload.
        vm.expectRevert(RLPReader.LengthOutOfBounds.selector);
        harness.listLength(hex"c28364");
    }

    function test_RevertWhen_SingleByteIsWrappedAsAString() public {
        vm.expectRevert(RLPReader.NonCanonical.selector);
        harness.itemLength(hex"8105");
    }

    function test_RevertWhen_LongFormHoldsAShortPayload() public {
        vm.expectRevert(RLPReader.NonCanonical.selector);
        harness.itemLength(hex"b80161");
    }

    function test_RevertWhen_LengthHasALeadingZero() public {
        bytes memory payload = new bytes(56);
        vm.expectRevert(RLPReader.NonCanonical.selector);
        harness.itemLength(abi.encodePacked(hex"b90038", payload));
    }

    function test_RevertWhen_ListIsReadFromAString() public {
        vm.expectRevert(RLPReader.ExpectedList.selector);
        harness.listLength(hex"83646f67");
    }

    function test_RevertWhen_BytesAreReadFromAList() public {
        vm.expectRevert(RLPReader.ExpectedString.selector);
        harness.readBytes(hex"c0");
    }

    function test_RevertWhen_UintIsLongerThanAWord() public {
        bytes memory payload = new bytes(33);
        payload[0] = 0x01;
        vm.expectRevert(abi.encodeWithSelector(RLPReader.UnexpectedLength.selector, 32, 33));
        harness.readUint(abi.encodePacked(hex"a1", payload));
    }

    function test_RevertWhen_Bytes32HasTheWrongLength() public {
        vm.expectRevert(abi.encodeWithSelector(RLPReader.UnexpectedLength.selector, 32, 3));
        harness.readBytes32(hex"83646f67");
    }

    function test_RevertWhen_AddressHasTheWrongLength() public {
        vm.expectRevert(abi.encodeWithSelector(RLPReader.UnexpectedLength.selector, 20, 3));
        harness.readAddress(hex"83646f67");
    }
}
