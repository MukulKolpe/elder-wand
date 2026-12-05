// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Nibbles
/// @notice Path helpers for Merkle-Patricia tries, which branch on 4-bit nibbles.
/// @dev A nibble array holds one nibble, 0 to 15, in each byte.
library Nibbles {
    /// @notice The hex-prefix path is empty, has an unknown flag, or pads with a nonzero nibble.
    error BadCompactPath();

    /// @notice Splits every byte of `data` into its high nibble and its low nibble.
    function fromBytes(bytes memory data) internal pure returns (bytes memory nibbles) {
        uint256 length = data.length;
        nibbles = new bytes(length * 2);
        assembly ("memory-safe") {
            let src := add(data, 0x20)
            let dst := add(nibbles, 0x20)
            for { let i := 0 } lt(i, length) { i := add(i, 1) } {
                let b := byte(0, mload(add(src, i)))
                let at := add(dst, shl(1, i))
                mstore8(at, shr(4, b))
                mstore8(add(at, 1), and(b, 0x0f))
            }
        }
    }

    /// @notice Decodes a hex-prefix path, as in appendix C of the Ethereum yellow paper.
    /// @dev The first nibble is a flag: 0 or 1 for an extension, 2 or 3 for a leaf, odd when the
    /// path has an odd number of nibbles. An even path pads the flag byte with a zero nibble.
    /// @return isLeaf True for a leaf node, false for an extension node.
    /// @return nibbles The path, one nibble per byte.
    function decodeCompact(bytes memory path)
        internal
        pure
        returns (bool isLeaf, bytes memory nibbles)
    {
        if (path.length == 0) revert BadCompactPath();
        uint8 first = uint8(path[0]);
        uint8 flag = first >> 4;
        if (flag > 3) revert BadCompactPath();
        isLeaf = flag >= 2;
        bool odd = (flag & 1) == 1;
        if (!odd && (first & 0x0f) != 0) revert BadCompactPath();

        uint256 rest = (path.length - 1) * 2;
        nibbles = new bytes(odd ? rest + 1 : rest);
        assembly ("memory-safe") {
            let dst := add(nibbles, 0x20)
            if odd {
                mstore8(dst, and(first, 0x0f))
                dst := add(dst, 1)
            }
            let src := add(path, 0x20)
            let end := add(src, mload(path))
            for { src := add(src, 1) } lt(src, end) { src := add(src, 1) } {
                let b := byte(0, mload(src))
                mstore8(dst, shr(4, b))
                mstore8(add(dst, 1), and(b, 0x0f))
                dst := add(dst, 2)
            }
        }
    }

    /// @notice Counts how many leading nibbles of `segment` match `key` from position `offset`.
    /// @dev Returns 0 when `offset` is at or past the end of `key`.
    function commonPrefix(bytes memory segment, bytes memory key, uint256 offset)
        internal
        pure
        returns (uint256 n)
    {
        uint256 max = segment.length;
        uint256 available = offset < key.length ? key.length - offset : 0;
        if (available < max) max = available;
        // Reads stay in bounds: n < max <= segment.length and offset + n < key.length.
        assembly ("memory-safe") {
            let a := add(segment, 0x20)
            let b := add(add(key, 0x20), offset)
            for { } lt(n, max) { n := add(n, 1) } {
                if iszero(eq(byte(0, mload(add(a, n))), byte(0, mload(add(b, n))))) { break }
            }
        }
    }
}
