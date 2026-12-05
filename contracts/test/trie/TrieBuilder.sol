// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev Builds small Merkle-Patricia trie nodes by hand for tests. Paths are nibble arrays,
/// one nibble per byte, so tests control the trie's shape exactly.
library TrieBuilder {
    /// @dev RLP of the empty string, which marks an empty branch slot.
    bytes internal constant EMPTY = hex"80";

    /// @dev RLP-encodes `data` as a string.
    function str(bytes memory data) internal pure returns (bytes memory) {
        if (data.length == 1 && uint8(data[0]) < 0x80) return data;
        return bytes.concat(_prefix(0x80, data.length), data);
    }

    /// @dev RLP-encodes already encoded `items` as a list.
    function list(bytes[] memory items) internal pure returns (bytes memory) {
        bytes memory payload;
        for (uint256 i; i < items.length; ++i) {
            payload = bytes.concat(payload, items[i]);
        }
        return bytes.concat(_prefix(0xc0, payload.length), payload);
    }

    /// @dev How a parent points at `node`: embedded when shorter than 32 bytes, else by hash.
    function ref(bytes memory node) internal pure returns (bytes memory) {
        if (node.length < 32) return node;
        return str(abi.encodePacked(keccak256(node)));
    }

    function leaf(bytes memory nibbles, bytes memory value) internal pure returns (bytes memory) {
        bytes[] memory items = new bytes[](2);
        items[0] = str(compact(nibbles, true));
        items[1] = str(value);
        return list(items);
    }

    function extension(bytes memory nibbles, bytes memory child)
        internal
        pure
        returns (bytes memory)
    {
        bytes[] memory items = new bytes[](2);
        items[0] = str(compact(nibbles, false));
        items[1] = ref(child);
        return list(items);
    }

    /// @param children Child nodes by nibble. An empty entry leaves that slot empty.
    function branch(bytes[16] memory children, bytes memory value)
        internal
        pure
        returns (bytes memory)
    {
        bytes[] memory items = new bytes[](17);
        for (uint256 i; i < 16; ++i) {
            items[i] = children[i].length == 0 ? EMPTY : ref(children[i]);
        }
        items[16] = str(value);
        return list(items);
    }

    /// @dev Hex-prefix encodes a nibble path.
    function compact(bytes memory nibbles, bool isLeaf) internal pure returns (bytes memory out) {
        uint256 n = nibbles.length;
        uint256 flag = (isLeaf ? 2 : 0) + n % 2;
        out = new bytes(n / 2 + 1);
        uint256 first = flag << 4;
        uint256 i;
        if (n % 2 == 1) first |= uint8(nibbles[i++]);
        // forge-lint: disable-next-line(unsafe-typecast)
        out[0] = bytes1(uint8(first));
        for (uint256 j = 1; j < out.length; ++j) {
            out[j] = bytes1((uint8(nibbles[i]) << 4) | uint8(nibbles[i + 1]));
            i += 2;
        }
    }

    function _prefix(uint256 base, uint256 length) private pure returns (bytes memory out) {
        if (length < 56) {
            // forge-lint: disable-next-line(unsafe-typecast)
            return abi.encodePacked(uint8(base + length));
        }
        uint256 lengthBytes;
        for (uint256 l = length; l != 0; l >>= 8) {
            ++lengthBytes;
        }
        out = new bytes(1 + lengthBytes);
        // forge-lint: disable-next-line(unsafe-typecast)
        out[0] = bytes1(uint8(base + 55 + lengthBytes));
        for (uint256 i; i < lengthBytes; ++i) {
            // forge-lint: disable-next-line(unsafe-typecast)
            out[lengthBytes - i] = bytes1(uint8(length >> (8 * i)));
        }
    }
}
