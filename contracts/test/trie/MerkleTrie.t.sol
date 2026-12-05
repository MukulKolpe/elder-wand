// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { RLPReader } from "../../src/rlp/RLPReader.sol";
import { MerkleTrie } from "../../src/trie/MerkleTrie.sol";
import { TrieBuilder } from "./TrieBuilder.sol";

/// @dev Exposes the library through an external call so reverts can be asserted.
contract MerkleTrieHarness {
    function get(bytes memory key, bytes[] memory proof, bytes32 root)
        external
        pure
        returns (bytes memory)
    {
        return MerkleTrie.get(key, proof, root);
    }
}

/// @dev Tries built by hand to reach the node shapes a real proof rarely shows.
contract MerkleTrieTest is Test {
    MerkleTrieHarness internal harness;

    bytes internal constant A = "a value long enough to be hashed";
    bytes internal constant B = "another value long enough to hash";

    function setUp() public {
        harness = new MerkleTrieHarness();
    }

    function test_LeafAsRoot() public view {
        bytes memory leaf = TrieBuilder.leaf(hex"0102", A);
        bytes32 root = keccak256(leaf);
        assertEq(harness.get(hex"12", _proof(leaf), root), A);
        assertEq(harness.get(hex"13", _proof(leaf), root), "", "diverging key is absent");
        assertEq(harness.get(hex"1234", _proof(leaf), root), "", "longer key is absent");
    }

    function test_BranchWithHashedLeaves() public view {
        (bytes32 root, bytes memory branch, bytes memory leafA, bytes memory leafB) = _branchTrie();
        assertEq(harness.get(hex"12", _proof(branch, leafA), root), A);
        assertEq(harness.get(hex"5f", _proof(branch, leafB), root), B);
    }

    function test_EmptyBranchSlotIsAbsent() public view {
        (bytes32 root, bytes memory branch,,) = _branchTrie();
        assertEq(harness.get(hex"72", _proof(branch), root), "");
    }

    function test_ExtensionThenBranch() public view {
        bytes[16] memory children;
        children[1] = TrieBuilder.leaf(hex"02", A);
        children[3] = TrieBuilder.leaf(hex"04", B);
        bytes memory branch = TrieBuilder.branch(children, "");
        bytes memory ext = TrieBuilder.extension(hex"0a0b", branch);
        bytes32 root = keccak256(ext);

        assertEq(harness.get(hex"ab12", _proof(ext, branch, children[1]), root), A);
        assertEq(harness.get(hex"ab34", _proof(ext, branch, children[3]), root), B);
        assertEq(harness.get(hex"ac00", _proof(ext), root), "", "key leaving the extension");
    }

    function test_EmbeddedLeafNeedsNoProofNode() public view {
        bytes[16] memory children;
        children[1] = TrieBuilder.leaf(hex"02", "x");
        children[5] = TrieBuilder.leaf(hex"0f", B);
        bytes memory branch = TrieBuilder.branch(children, "");
        assertLt(children[1].length, 32);

        assertEq(harness.get(hex"12", _proof(branch), keccak256(branch)), "x");
    }

    function test_ValueStoredInBranch() public view {
        bytes[16] memory children;
        children[3] = TrieBuilder.leaf(hex"04", B);
        bytes memory branch = TrieBuilder.branch(children, A);
        bytes memory ext = TrieBuilder.extension(hex"0102", branch);
        bytes32 root = keccak256(ext);

        assertEq(harness.get(hex"12", _proof(ext, branch), root), A);
        assertEq(harness.get(hex"1234", _proof(ext, branch, children[3]), root), B);
    }

    function test_EmptyTrie() public view {
        assertEq(harness.get(hex"12", new bytes[](0), MerkleTrie.EMPTY_ROOT), "");
    }

    function test_RevertWhen_EmptyTrieGetsNodes() public {
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.UnusedNodes.selector, 0, 1));
        harness.get(hex"12", _proof(hex"80"), MerkleTrie.EMPTY_ROOT);
    }

    function test_RevertWhen_ProofIsEmpty() public {
        vm.expectRevert(MerkleTrie.EmptyProof.selector);
        harness.get(hex"12", new bytes[](0), keccak256("root"));
    }

    function test_RevertWhen_RootDoesNotMatch() public {
        (, bytes memory branch, bytes memory leafA,) = _branchTrie();
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 0));
        harness.get(hex"12", _proof(branch, leafA), keccak256("another root"));
    }

    function test_RevertWhen_ChildDoesNotMatch() public {
        (bytes32 root, bytes memory branch,, bytes memory leafB) = _branchTrie();
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        harness.get(hex"12", _proof(branch, leafB), root);
    }

    function test_RevertWhen_ProofStopsEarly() public {
        (bytes32 root, bytes memory branch,,) = _branchTrie();
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.MissingNode.selector, 1));
        harness.get(hex"12", _proof(branch), root);
    }

    function test_RevertWhen_ProofHasExtraNodes() public {
        (bytes32 root, bytes memory branch, bytes memory leafA,) = _branchTrie();
        vm.expectRevert(abi.encodeWithSelector(MerkleTrie.UnusedNodes.selector, 1, 2));
        harness.get(hex"72", _proof(branch, leafA), root);
    }

    function test_RevertWhen_NodeHasThreeItems() public {
        bytes[] memory items = new bytes[](3);
        items[0] = hex"20";
        items[1] = hex"01";
        items[2] = hex"02";
        bytes memory node = TrieBuilder.list(items);
        vm.expectRevert(MerkleTrie.BadNode.selector);
        harness.get(hex"12", _proof(node), keccak256(node));
    }

    function test_RevertWhen_ChildReferenceIsNotAHash() public {
        bytes[] memory items = new bytes[](17);
        for (uint256 i; i < 17; ++i) {
            items[i] = TrieBuilder.EMPTY;
        }
        items[1] = TrieBuilder.str(hex"0102030405");
        bytes memory node = TrieBuilder.list(items);
        vm.expectRevert(abi.encodeWithSelector(RLPReader.UnexpectedLength.selector, 32, 5));
        harness.get(hex"12", _proof(node), keccak256(node));
    }

    /// @dev A branch root with hashed leaves under nibbles 1 and 5: keys 0x12 and 0x5f.
    function _branchTrie()
        private
        pure
        returns (bytes32 root, bytes memory branch, bytes memory leafA, bytes memory leafB)
    {
        bytes[16] memory children;
        leafA = TrieBuilder.leaf(hex"02", A);
        leafB = TrieBuilder.leaf(hex"0f", B);
        children[1] = leafA;
        children[5] = leafB;
        branch = TrieBuilder.branch(children, "");
        root = keccak256(branch);
    }

    function _proof(bytes memory a) private pure returns (bytes[] memory p) {
        p = new bytes[](1);
        p[0] = a;
    }

    function _proof(bytes memory a, bytes memory b) private pure returns (bytes[] memory p) {
        p = new bytes[](2);
        (p[0], p[1]) = (a, b);
    }

    function _proof(bytes memory a, bytes memory b, bytes memory c)
        private
        pure
        returns (bytes[] memory p)
    {
        p = new bytes[](3);
        (p[0], p[1], p[2]) = (a, b, c);
    }
}
