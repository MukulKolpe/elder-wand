// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title SignatureRecovery
/// @notice Recovers the signer of a 65-byte ECDSA signature, returning zero instead of reverting.
/// @dev Accepts only low-s signatures with `v` of 27 or 28, so each signature has one valid form.
/// A caller must treat a zero result as "no signer", never as an address that signed.
library SignatureRecovery {
    /// @dev Half the order of the secp256k1 curve. A larger `s` is the malleable twin.
    uint256 internal constant HALF_ORDER =
        0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;

    /// @notice Returns the address that signed `digest`, or zero if the signature is malformed,
    /// malleable or does not recover.
    /// @param signature `r`, `s` and `v` packed into 65 bytes.
    function recover(bytes32 digest, bytes memory signature) internal pure returns (address) {
        if (signature.length != 65) return address(0);

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly ("memory-safe") {
            r := mload(add(signature, 0x20))
            s := mload(add(signature, 0x40))
            v := byte(0, mload(add(signature, 0x60)))
        }

        if (uint256(s) > HALF_ORDER) return address(0);
        if (v != 27 && v != 28) return address(0);
        return ecrecover(digest, v, r, s);
    }
}
