// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IWandAccount } from "../../src/account/IWandAccount.sol";
import { WandAccount } from "../../src/account/WandAccount.sol";
import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";
import { WandAccountBase } from "./WandAccountBase.sol";

/// @dev ERC-1271: the wallet approves a hash only when a role holder signed it for this wallet.
contract WandAccountSignatureTest is WandAccountBase {
    bytes4 internal constant MAGIC = 0x1626ba7e;
    bytes4 internal constant INVALID = 0xffffffff;
    bytes32 internal constant HASH = keccak256("pay 1 USDC to the oracle of the north");

    function test_AcceptsTheMastersSignature() public view {
        bytes memory ecdsa = _sign(masterKey, wand.messageDigest(HASH));
        assertEq(wand.isValidSignature(HASH, _wandSignature(master, ecdsa)), MAGIC);
    }

    function test_RefusesASignerWithoutTheRoles() public view {
        bytes memory ecdsa = _sign(strangerKey, wand.messageDigest(HASH));
        assertEq(wand.isValidSignature(HASH, _wandSignature(stranger, ecdsa)), INVALID);
    }

    function test_RefusesWhenTheClaimedMasterDidNotSign() public view {
        bytes memory ecdsa = _sign(strangerKey, wand.messageDigest(HASH));
        assertEq(wand.isValidSignature(HASH, _wandSignature(master, ecdsa)), INVALID);
    }

    function test_RefusesASignatureOverTheBareHash() public view {
        bytes memory ecdsa = _sign(masterKey, HASH);
        assertEq(wand.isValidSignature(HASH, _wandSignature(master, ecdsa)), INVALID);
    }

    function test_RefusesASignatureMadeForAnotherWallet() public {
        WandAccount twin = new WandAccount(verifier, _binding(ROLE, MAX_AGE));
        bytes memory ecdsa = _sign(masterKey, twin.messageDigest(HASH));
        assertEq(twin.isValidSignature(HASH, _wandSignature(master, ecdsa)), MAGIC);
        assertEq(wand.isValidSignature(HASH, _wandSignature(master, ecdsa)), INVALID);
    }

    function test_RefusesASignatureMadeOnAnotherChain() public {
        bytes memory ecdsa = _sign(masterKey, wand.messageDigest(HASH));
        vm.chainId(block.chainid + 1);
        assertEq(wand.isValidSignature(HASH, _wandSignature(master, ecdsa)), INVALID);
    }

    function test_RefusesEvidenceTheVerifierRejects() public view {
        bytes memory ecdsa = _sign(masterKey, wand.messageDigest(HASH));
        bytes memory signature = abi.encode(master, ecdsa, bytes("forged proofs"));
        assertEq(wand.isValidSignature(HASH, signature), INVALID);
    }

    function test_RefusesTheMasterOfAnotherName() public {
        verifier.grant(REGISTRY, LABEL_ID + 1, stranger, ROLE);
        bytes memory ecdsa = _sign(strangerKey, wand.messageDigest(HASH));
        assertEq(wand.isValidSignature(HASH, _wandSignature(stranger, ecdsa)), INVALID);
    }

    function test_RefusesAMasterWithOnlySomeOfTheRoles() public {
        WandAccount strict = new WandAccount(verifier, _binding(ROLE | 1, MAX_AGE));
        bytes memory ecdsa = _sign(masterKey, strict.messageDigest(HASH));
        assertEq(strict.isValidSignature(HASH, _wandSignature(master, ecdsa)), INVALID);
    }

    function test_RefusesTheZeroAddressAsMaster() public {
        // A signature that recovers nothing must not count as signed by address zero, even if
        // address zero held the role.
        verifier.grant(REGISTRY, LABEL_ID, address(0), ROLE);
        bytes memory garbage = new bytes(65);
        assertEq(wand.isValidSignature(HASH, _wandSignature(address(0), garbage)), INVALID);
    }

    function test_RevertWhen_TheSignatureIsNotEncoded() public {
        bytes memory ecdsa = _sign(masterKey, wand.messageDigest(HASH));
        vm.expectRevert();
        wand.isValidSignature(HASH, ecdsa);
    }

    function test_MessageDigestFollowsEip712() public view {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("Elder Wand"),
                keccak256("1"),
                block.chainid,
                address(wand)
            )
        );
        bytes32 structHash = keccak256(abi.encode(keccak256("WandMessage(bytes32 hash)"), HASH));
        assertEq(wand.domainSeparator(), domain);
        assertEq(
            wand.messageDigest(HASH), keccak256(abi.encodePacked("\x19\x01", domain, structHash))
        );
    }

    function test_PublishesItsDomain() public view {
        (
            bytes1 fields,
            string memory name,
            string memory version,
            uint256 chainId,
            address verifyingContract,
            bytes32 salt,
            uint256[] memory extensions
        ) = wand.eip712Domain();
        assertEq(fields, hex"0f");
        assertEq(name, "Elder Wand");
        assertEq(version, "1");
        assertEq(chainId, block.chainid);
        assertEq(verifyingContract, address(wand));
        assertEq(salt, bytes32(0));
        assertEq(extensions.length, 0);
    }

    function test_ExposesItsBinding() public view {
        IWandAccount.Binding memory b = wand.binding();
        assertEq(b.registry, REGISTRY);
        assertEq(b.labelId, LABEL_ID);
        assertEq(b.roleBitmap, ROLE);
        assertEq(b.maxAge, MAX_AGE);
        assertEq(b.maxLag, MAX_LAG);
        assertEq(address(wand.VERIFIER()), address(verifier));
    }

    function test_RevertWhen_TheBindingIsEmpty() public {
        IWandAccount.Binding memory b = _binding(0, MAX_AGE);
        vm.expectRevert(IWandAccount.EmptyBinding.selector);
        new WandAccount(verifier, b);

        b = _binding(ROLE, MAX_AGE);
        b.registry = address(0);
        vm.expectRevert(IWandAccount.EmptyBinding.selector);
        new WandAccount(verifier, b);

        vm.expectRevert(IWandAccount.EmptyBinding.selector);
        new WandAccount(IEnsRoleVerifier(address(0)), _binding(ROLE, MAX_AGE));
    }
}
