// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { RLPReader } from "../../src/rlp/RLPReader.sol";

contract RLPReaderTest is Test {
    using RLPReader for bytes;
    using RLPReader for RLPReader.Item;

    function test_SingleByteIsItsOwnPayload() public pure {
        RLPReader.Item memory item = _item(hex"0f");
        assertFalse(item.isList());
        assertEq(item.readUint(), 15);
        assertEq(item.readBytes(), hex"0f");
        assertEq(item.payloadLength(), 1);
    }

    function test_EmptyString() public pure {
        RLPReader.Item memory item = _item(hex"80");
        assertFalse(item.isList());
        assertEq(item.readBytes().length, 0);
        assertEq(item.readUint(), 0);
    }

    function test_ShortString() public pure {
        assertEq(_item(hex"83646f67").readBytes(), bytes("dog"));
    }

    function test_Integer() public pure {
        assertEq(_item(hex"820400").readUint(), 1024);
    }

    function test_LongString() public pure {
        bytes memory payload = bytes("Lorem ipsum dolor sit amet, consectetur adipisicing elit");
        assertEq(payload.length, 56);
        RLPReader.Item memory item = abi.encodePacked(hex"b838", payload).toItem();
        assertEq(item.payloadLength(), 56);
        assertEq(item.readBytes(), payload);
    }

    function test_EmptyList() public pure {
        RLPReader.Item memory item = _item(hex"c0");
        assertTrue(item.isList());
        assertEq(item.readList().length, 0);
    }

    function test_ListOfStrings() public pure {
        RLPReader.Item[] memory items = _item(hex"c88363617483646f67").readList();
        assertEq(items.length, 2);
        assertEq(items[0].readBytes(), bytes("cat"));
        assertEq(items[1].readBytes(), bytes("dog"));
    }

    function test_NestedLists() public pure {
        // [ [], [[]], [ [], [[]] ] ]
        RLPReader.Item[] memory items = _item(hex"c7c0c1c0c3c0c1c0").readList();
        assertEq(items.length, 3);
        assertEq(items[0].readList().length, 0);
        assertEq(items[1].readList().length, 1);
        assertEq(items[2].readList().length, 2);
    }

    function test_LongList() public pure {
        bytes32 a = keccak256("a");
        bytes32 b = keccak256("b");
        bytes32 c = keccak256("c");
        // Three 33-byte items make a 99-byte payload, which needs the long list form.
        bytes memory encoded = abi.encodePacked(hex"f863", hex"a0", a, hex"a0", b, hex"a0", c);
        RLPReader.Item[] memory items = encoded.toItem().readList();
        assertEq(items.length, 3);
        assertEq(items[0].readBytes32(), a);
        assertEq(items[1].readBytes32(), b);
        assertEq(items[2].readBytes32(), c);
    }

    function test_Address() public pure {
        address who = 0x8004A818BFB912233c491871b3d84c89A494BD9e;
        assertEq(abi.encodePacked(hex"94", who).toItem().readAddress(), who);
    }

    function test_RawBytesAndHashCoverThePrefix() public pure {
        RLPReader.Item[] memory items = _item(hex"c88363617483646f67").readList();
        assertEq(items[1].rawBytes(), hex"83646f67");
        assertEq(items[1].hash(), keccak256(hex"83646f67"));
    }

    function testFuzz_UintRoundTrip(uint256 value) public pure {
        assertEq(_encodeUint(value).toItem().readUint(), value);
    }

    function _item(bytes memory data) private pure returns (RLPReader.Item memory) {
        return data.toItem();
    }

    /// @dev Minimal big-endian RLP encoding of an integer.
    function _encodeUint(uint256 value) private pure returns (bytes memory) {
        if (value == 0) return hex"80";
        // forge-lint: disable-next-line(unsafe-typecast)
        if (value < 0x80) return abi.encodePacked(uint8(value));
        uint256 size;
        for (uint256 rest = value; rest != 0; rest >>= 8) {
            size++;
        }
        bytes memory bigEndian = new bytes(size);
        for (uint256 i; i < size; i++) {
            // forge-lint: disable-next-line(unsafe-typecast)
            bigEndian[size - 1 - i] = bytes1(uint8(value >> (8 * i)));
        }
        // forge-lint: disable-next-line(unsafe-typecast)
        return abi.encodePacked(uint8(0x80 + size), bigEndian);
    }
}
