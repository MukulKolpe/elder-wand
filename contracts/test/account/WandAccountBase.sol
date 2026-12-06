// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { IWandAccount } from "../../src/account/IWandAccount.sol";
import { WandAccount } from "../../src/account/WandAccount.sol";
import { MOCK_EVIDENCE, MockEnsRoleVerifier } from "./MockEnsRoleVerifier.sol";

/// @dev A wallet bound to a made-up name, with a mock verifier in which `master` holds the role
/// and `stranger` holds nothing.
abstract contract WandAccountBase is Test {
    address internal constant REGISTRY = address(0xE45);
    uint256 internal constant LABEL_ID = uint256(keccak256("agent"));
    uint256 internal constant ROLE = 1 << 24;
    uint256 internal constant MAX_AGE = 1 hours;
    uint256 internal constant MAX_LAG = 2 minutes;

    MockEnsRoleVerifier internal verifier;
    WandAccount internal wand;
    address internal master;
    uint256 internal masterKey;
    address internal stranger;
    uint256 internal strangerKey;

    function setUp() public virtual {
        verifier = new MockEnsRoleVerifier();
        wand = new WandAccount(verifier, _binding(ROLE, MAX_AGE));
        (master, masterKey) = makeAddrAndKey("master");
        (stranger, strangerKey) = makeAddrAndKey("stranger");
        verifier.grant(REGISTRY, LABEL_ID, master, ROLE);
    }

    function _binding(uint256 roleBitmap, uint256 maxAge)
        internal
        pure
        returns (IWandAccount.Binding memory)
    {
        return IWandAccount.Binding({
            registry: REGISTRY,
            labelId: LABEL_ID,
            roleBitmap: roleBitmap,
            maxAge: maxAge,
            maxLag: MAX_LAG
        });
    }

    /// @dev A 65-byte ECDSA signature of `digest`.
    function _sign(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    /// @dev The signature format the wallet takes, with evidence the mock accepts.
    function _wandSignature(address claimed, bytes memory ecdsa)
        internal
        pure
        returns (bytes memory)
    {
        return abi.encode(claimed, ecdsa, MOCK_EVIDENCE);
    }
}
