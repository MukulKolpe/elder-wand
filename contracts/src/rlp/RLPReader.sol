// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title RLPReader
/// @notice Strict reader for RLP-encoded data held in memory.
/// @dev An item is a view into the original buffer. Nothing is copied until a value is read.
///      The bytes it decodes (block headers, trie nodes) come from untrusted callers, so every
///      declared length is checked against the bytes actually available.
library RLPReader {
    /// @dev `len` bytes starting at memory address `ptr`, prefix included.
    struct Item {
        uint256 len;
        uint256 ptr;
    }

    error EmptyInput();
    error LengthOutOfBounds();
    error TrailingBytes();
    error NonCanonical();
    error ExpectedList();
    error ExpectedString();
    error UnexpectedLength(uint256 expected, uint256 actual);

    uint256 private constant STRING_SHORT = 0x80;
    uint256 private constant STRING_LONG = 0xb8;
    uint256 private constant LIST_SHORT = 0xc0;
    uint256 private constant LIST_LONG = 0xf8;

    /// @notice Wraps `data` as one item. The item must span the whole buffer.
    function toItem(bytes memory data) internal pure returns (Item memory item) {
        uint256 len = data.length;
        if (len == 0) revert EmptyInput();
        uint256 ptr;
        assembly ("memory-safe") {
            ptr := add(data, 0x20)
        }
        if (_itemLength(ptr, len) != len) revert TrailingBytes();
        item = Item({ len: len, ptr: ptr });
    }

    function isList(Item memory item) internal pure returns (bool) {
        return _firstByte(item.ptr) >= LIST_SHORT;
    }

    /// @notice Splits a list into its direct children.
    function readList(Item memory item) internal pure returns (Item[] memory items) {
        if (!isList(item)) revert ExpectedList();
        (uint256 offset, uint256 length) = _decodePrefix(item.ptr, item.len);
        // No overflow: every child is checked to end within the list, and the list is in memory.
        unchecked {
            uint256 start = item.ptr + offset;
            uint256 end = start + length;

            uint256 count;
            for (uint256 cursor = start; cursor < end; ++count) {
                cursor += _itemLength(cursor, end - cursor);
            }

            items = new Item[](count);
            uint256 next = start;
            for (uint256 i; i < count; ++i) {
                uint256 len = _itemLength(next, end - next);
                items[i] = Item({ len: len, ptr: next });
                next += len;
            }
        }
    }

    /// @notice Copies a string item's payload.
    function readBytes(Item memory item) internal pure returns (bytes memory out) {
        (uint256 src, uint256 length) = _stringPayload(item);
        out = new bytes(length);
        assembly ("memory-safe") {
            mcopy(add(out, 0x20), src, length)
        }
    }

    /// @notice Reads a string item as a big-endian integer of up to 32 bytes.
    function readUint(Item memory item) internal pure returns (uint256 value) {
        (uint256 src, uint256 length) = _stringPayload(item);
        if (length > 32) revert UnexpectedLength(32, length);
        if (length == 0) return 0;
        assembly ("memory-safe") {
            value := shr(mul(8, sub(32, length)), mload(src))
        }
    }

    /// @notice Reads a string item that must be exactly 32 bytes, such as a hash or a root.
    function readBytes32(Item memory item) internal pure returns (bytes32 value) {
        (uint256 src, uint256 length) = _stringPayload(item);
        if (length != 32) revert UnexpectedLength(32, length);
        assembly ("memory-safe") {
            value := mload(src)
        }
    }

    /// @notice Reads a string item that must be exactly 20 bytes.
    function readAddress(Item memory item) internal pure returns (address value) {
        (uint256 src, uint256 length) = _stringPayload(item);
        if (length != 20) revert UnexpectedLength(20, length);
        assembly ("memory-safe") {
            value := shr(96, mload(src))
        }
    }

    function payloadLength(Item memory item) internal pure returns (uint256 length) {
        (, length) = _decodePrefix(item.ptr, item.len);
    }

    /// @notice Copies the full encoding of an item, prefix included.
    function rawBytes(Item memory item) internal pure returns (bytes memory out) {
        uint256 len = item.len;
        uint256 src = item.ptr;
        out = new bytes(len);
        assembly ("memory-safe") {
            mcopy(add(out, 0x20), src, len)
        }
    }

    /// @notice keccak256 of the full encoding of an item.
    function hash(Item memory item) internal pure returns (bytes32 result) {
        uint256 len = item.len;
        uint256 ptr = item.ptr;
        assembly ("memory-safe") {
            result := keccak256(ptr, len)
        }
    }

    function _stringPayload(Item memory item) private pure returns (uint256 src, uint256 length) {
        if (isList(item)) revert ExpectedString();
        uint256 offset;
        (offset, length) = _decodePrefix(item.ptr, item.len);
        src = item.ptr + offset;
    }

    function _firstByte(uint256 ptr) private pure returns (uint256 b) {
        assembly ("memory-safe") {
            b := byte(0, mload(ptr))
        }
    }

    /// @dev Total encoded length of the item at `ptr`, which must fit in `available` bytes.
    function _itemLength(uint256 ptr, uint256 available) private pure returns (uint256) {
        (uint256 offset, uint256 length) = _decodePrefix(ptr, available);
        return offset + length;
    }

    /// @dev Returns where the payload starts, relative to `ptr`, and how long it is.
    function _decodePrefix(uint256 ptr, uint256 available)
        private
        pure
        returns (uint256 offset, uint256 length)
    {
        if (available == 0) revert LengthOutOfBounds();
        uint256 word;
        assembly ("memory-safe") {
            word := mload(ptr)
        }
        uint256 prefix = word >> 248;

        if (prefix < STRING_SHORT) return (0, 1);

        // No overflow: each subtraction follows a comparison that bounds it, and a long-form
        // length has at most 8 bytes, so offset + length stays far below 2**256.
        unchecked {
            if (prefix < STRING_LONG) {
                offset = 1;
                length = prefix - STRING_SHORT;
            } else if (prefix < LIST_SHORT) {
                (offset, length) = _longLength(word, prefix - (STRING_LONG - 1), available);
            } else if (prefix < LIST_LONG) {
                offset = 1;
                length = prefix - LIST_SHORT;
            } else {
                (offset, length) = _longLength(word, prefix - (LIST_LONG - 1), available);
            }

            if (offset + length > available) revert LengthOutOfBounds();
        }

        // A lone byte below 0x80 is its own encoding and must not be wrapped as a string.
        if (prefix == STRING_SHORT + 1 && ((word >> 240) & 0xff) < STRING_SHORT) {
            revert NonCanonical();
        }
    }

    /// @dev Long form: the `lengthBytes` bytes after the prefix hold the payload length.
    function _longLength(uint256 word, uint256 lengthBytes, uint256 available)
        private
        pure
        returns (uint256 offset, uint256 length)
    {
        // No overflow: `lengthBytes` is between 1 and 8.
        unchecked {
            offset = 1 + lengthBytes;
            if (offset > available) revert LengthOutOfBounds();
            // Drop the prefix byte, then keep the top `lengthBytes` bytes.
            length = (word << 8) >> (8 * (32 - lengthBytes));
            // The long form is only for payloads over 55 bytes, written without leading zeros.
            if (length < 56) revert NonCanonical();
            if (lengthBytes > 1 && length >> (8 * (lengthBytes - 1)) == 0) revert NonCanonical();
        }
    }
}
