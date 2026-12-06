// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { TrieBuilder } from "../trie/TrieBuilder.sol";

/// @dev Builds block headers by hand for tests. Only the fields Elder Wand reads carry values.
library HeaderBuilder {
    /// @dev `count` encoded fields with a parent hash, state root, block number and timestamp in
    /// their header positions. Every other field is an empty string.
    function fields(uint256 count, uint256 number, uint256 timestamp, bytes32 stateRoot)
        internal
        pure
        returns (bytes[] memory out)
    {
        out = new bytes[](count);
        for (uint256 i; i < count; ++i) {
            out[i] = TrieBuilder.EMPTY;
        }
        out[0] = TrieBuilder.str(abi.encodePacked(keccak256("parent")));
        out[3] = TrieBuilder.str(abi.encodePacked(stateRoot));
        out[8] = TrieBuilder.str(minimal(number));
        out[11] = TrieBuilder.str(minimal(timestamp));
    }

    /// @dev A header shaped like a post-Prague one: 21 fields.
    function build(uint256 number, uint256 timestamp, bytes32 stateRoot)
        internal
        pure
        returns (bytes memory)
    {
        return TrieBuilder.list(fields(21, number, timestamp, stateRoot));
    }

    /// @dev Big-endian bytes of `value` without leading zeros, as RLP stores integers.
    function minimal(uint256 value) internal pure returns (bytes memory out) {
        bytes memory full = abi.encodePacked(value);
        uint256 skip;
        while (skip < 32 && full[skip] == 0) {
            ++skip;
        }
        out = new bytes(32 - skip);
        for (uint256 i; i < out.length; ++i) {
            out[i] = full[skip + i];
        }
    }
}
