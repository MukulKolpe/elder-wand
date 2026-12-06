// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { RLPReader } from "../rlp/RLPReader.sol";

/// @title BlockHeader
/// @notice Reads the fields Elder Wand needs from an RLP-encoded Ethereum block header.
/// @dev Fields are read by position. Forks only ever append fields, so headers from later forks
/// still decode. Sepolia headers already carry 23 fields.
library BlockHeader {
    using RLPReader for RLPReader.Item;
    using RLPReader for bytes;

    struct Header {
        bytes32 hash;
        bytes32 parentHash;
        bytes32 stateRoot;
        uint256 number;
        uint256 timestamp;
    }

    uint256 private constant PARENT_HASH = 0;
    uint256 private constant STATE_ROOT = 3;
    uint256 private constant NUMBER = 8;
    uint256 private constant TIMESTAMP = 11;

    /// @dev London added the base fee as field 15, so every header since has at least 16 fields.
    uint256 private constant MIN_FIELDS = 16;

    /// @notice The header has fewer fields than any header since London.
    error TooFewFields(uint256 count);

    /// @notice Decodes `header` and hashes it.
    /// @dev The hash is what an L2 compares with the L1 block hash it holds. Decoding alone proves
    /// nothing about the header, so callers must check `hash` against a trusted source.
    function decode(bytes memory header) internal pure returns (Header memory h) {
        RLPReader.Item[] memory fields = header.toItem().readList();
        if (fields.length < MIN_FIELDS) revert TooFewFields(fields.length);

        h.hash = keccak256(header);
        h.parentHash = fields[PARENT_HASH].readBytes32();
        h.stateRoot = fields[STATE_ROOT].readBytes32();
        h.number = fields[NUMBER].readUint();
        h.timestamp = fields[TIMESTAMP].readUint();
    }
}
