// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { SignatureRecovery } from "../../src/account/SignatureRecovery.sol";

contract SignatureRecoveryTest is Test {
    /// @dev The order of the secp256k1 curve.
    uint256 internal constant ORDER =
        0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141;

    uint256 internal constant KEY = 0xA11CE;
    bytes32 internal constant DIGEST = keccak256("the wand chooses the wizard");

    function testFuzz_RecoversTheSigner(uint256 key, bytes32 digest) public pure {
        key = bound(key, 1, ORDER - 1);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        assertEq(SignatureRecovery.recover(digest, abi.encodePacked(r, s, v)), vm.addr(key));
    }

    function test_AnotherDigestRecoversSomeoneElse() public pure {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, DIGEST);
        address recovered = SignatureRecovery.recover(keccak256("other"), abi.encodePacked(r, s, v));
        assertTrue(recovered != vm.addr(KEY));
    }

    function test_ReturnsZeroForTheWrongLength() public pure {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, DIGEST);
        assertEq(SignatureRecovery.recover(DIGEST, abi.encodePacked(r, s)), address(0));
        assertEq(SignatureRecovery.recover(DIGEST, abi.encodePacked(r, s, v, v)), address(0));
        assertEq(SignatureRecovery.recover(DIGEST, ""), address(0));
    }

    function test_ReturnsZeroForTheHighSTwin() public pure {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(KEY, DIGEST);
        bytes32 highS = bytes32(ORDER - uint256(s));
        uint8 flippedV = v == 27 ? 28 : 27;

        // The precompile accepts the twin and returns the same signer.
        assertEq(ecrecover(DIGEST, flippedV, r, highS), vm.addr(KEY));
        assertEq(
            SignatureRecovery.recover(DIGEST, abi.encodePacked(r, highS, flippedV)), address(0)
        );
    }

    function test_ReturnsZeroForAnUnknownV() public pure {
        (, bytes32 r, bytes32 s) = vm.sign(KEY, DIGEST);
        uint8[3] memory badVs = [uint8(0), 1, 29];
        for (uint256 i; i < badVs.length; ++i) {
            assertEq(
                SignatureRecovery.recover(DIGEST, abi.encodePacked(r, s, badVs[i])), address(0)
            );
        }
    }

    function test_ReturnsZeroWhenNothingRecovers() public pure {
        (uint8 v,, bytes32 s) = vm.sign(KEY, DIGEST);
        assertEq(SignatureRecovery.recover(DIGEST, abi.encodePacked(bytes32(0), s, v)), address(0));
    }
}
