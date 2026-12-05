// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { RLPReader } from "../rlp/RLPReader.sol";
import { Nibbles } from "./Nibbles.sol";

/// @title MerkleTrie
/// @notice Verifies Merkle-Patricia trie proofs in the shape `eth_getProof` returns them: the
/// nodes on the path from the root to the key, root first.
/// @dev Keys are used as given. For the state trie and storage tries the caller passes the
/// keccak256 of the address or slot.
library MerkleTrie {
    using RLPReader for RLPReader.Item;
    using RLPReader for bytes;

    /// @notice keccak256(rlp("")), the root of a trie that holds nothing.
    bytes32 internal constant EMPTY_ROOT =
        0x56e81f171bcc55a6ff8345e692c0f86e5b48e01b996cadc001622fb5e363b421;

    /// @notice The root is not empty but the proof has no nodes.
    error EmptyProof();
    /// @notice The path needs node `index` but the proof ends before it.
    error MissingNode(uint256 index);
    /// @notice Node `index` does not hash to the reference its parent holds.
    error BadNodeHash(uint256 index);
    /// @notice A node is neither a 17-item branch nor a 2-item leaf or extension.
    error BadNode();
    /// @notice The walk finished after `used` nodes but the proof has `given`.
    error UnusedNodes(uint256 used, uint256 given);

    /// @notice Returns the value stored under `key` in the trie with root `root`.
    /// @dev Returns empty bytes when the proof shows that `key` is absent. A trie never stores an
    /// empty value, so empty bytes always mean absence. Every node in `proof` must be used.
    function get(bytes memory key, bytes[] memory proof, bytes32 root)
        internal
        pure
        returns (bytes memory value)
    {
        if (root == EMPTY_ROOT) {
            if (proof.length != 0) revert UnusedNodes(0, proof.length);
            return "";
        }
        if (proof.length == 0) revert EmptyProof();

        bytes memory path = Nibbles.fromBytes(key);
        uint256 offset;
        uint256 used = 1;
        RLPReader.Item memory node = _load(proof, 0, root);

        while (true) {
            RLPReader.Item[] memory items = node.readList();
            RLPReader.Item memory next;

            if (items.length == 17) {
                if (offset == path.length) {
                    value = items[16].readBytes();
                    break;
                }
                next = items[uint8(path[offset])];
                ++offset;
            } else if (items.length == 2) {
                (bool isLeaf, bytes memory segment) = Nibbles.decodeCompact(items[0].readBytes());
                uint256 shared = Nibbles.commonPrefix(segment, path, offset);
                if (isLeaf) {
                    if (shared == segment.length && offset + shared == path.length) {
                        value = items[1].readBytes();
                    }
                    break;
                }
                if (shared < segment.length) break;
                offset += shared;
                next = items[1];
            } else {
                revert BadNode();
            }

            // A child shorter than 32 bytes is embedded in its parent instead of hashed.
            if (next.isList()) {
                node = next;
                continue;
            }
            // An empty reference is an empty branch slot, so the key is absent.
            if (next.payloadLength() == 0) break;
            node = _load(proof, used, next.readBytes32());
            ++used;
        }

        if (used != proof.length) revert UnusedNodes(used, proof.length);
    }

    /// @dev Returns proof node `index` after checking that it hashes to `expected`.
    function _load(bytes[] memory proof, uint256 index, bytes32 expected)
        private
        pure
        returns (RLPReader.Item memory)
    {
        if (index >= proof.length) revert MissingNode(index);
        bytes memory node = proof[index];
        if (keccak256(node) != expected) revert BadNodeHash(index);
        return node.toItem();
    }
}
