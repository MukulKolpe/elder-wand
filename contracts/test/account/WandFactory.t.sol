// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { IWandAccount } from "../../src/account/IWandAccount.sol";
import { WandAccount } from "../../src/account/WandAccount.sol";
import { WandFactory } from "../../src/account/WandFactory.sol";
import { MockEnsRoleVerifier } from "./MockEnsRoleVerifier.sol";

contract WandFactoryTest is Test {
    uint256 internal constant BASE_SEPOLIA = 84_532;
    uint256 internal constant OP_SEPOLIA = 11_155_420;
    bytes32 internal constant SALT = keccak256("first wand");

    MockEnsRoleVerifier internal verifier;
    WandFactory internal factory;

    function setUp() public {
        verifier = new MockEnsRoleVerifier();
        factory = new WandFactory(verifier);
    }

    function test_DeploysAtThePredictedAddress() public {
        IWandAccount.Binding memory b = _binding(1, 1 << 24);
        address predicted = factory.accountAddress(b, SALT);
        assertEq(predicted.code.length, 0);

        vm.expectEmit(address(factory));
        emit WandFactory.AccountCreated(predicted, b.registry, b.labelId, SALT);
        WandAccount wand = factory.createAccount(b, SALT);

        assertEq(address(wand), predicted);
        assertEq(address(wand.VERIFIER()), address(verifier));
        assertEq(wand.binding().labelId, 1);
        assertEq(wand.binding().roleBitmap, 1 << 24);
    }

    function test_CreatingTwiceReturnsTheSameWallet() public {
        IWandAccount.Binding memory b = _binding(1, 1 << 24);
        WandAccount first = factory.createAccount(b, SALT);

        vm.recordLogs();
        WandAccount second = factory.createAccount(b, SALT);
        assertEq(address(second), address(first));
        assertEq(vm.getRecordedLogs().length, 0);
    }

    function testFuzz_EachBindingAndSaltHasItsOwnAddress(uint256 labelId, bytes32 salt)
        public
        view
    {
        vm.assume(labelId != 1 && salt != SALT);
        address base = factory.accountAddress(_binding(1, 1 << 24), SALT);
        assertTrue(factory.accountAddress(_binding(labelId, 1 << 24), SALT) != base);
        assertTrue(factory.accountAddress(_binding(1, 1 << 24), salt) != base);
        assertTrue(factory.accountAddress(_binding(1, 1 << 20), SALT) != base);
    }

    function test_TheSameWalletAddressOnEveryChain() public {
        IWandAccount.Binding memory b = _binding(1, 1 << 24);
        uint256 snapshot = vm.snapshotState();

        vm.chainId(BASE_SEPOLIA);
        (address onBase, bytes32 baseDomain) = _deployEverything(b);

        vm.revertToState(snapshot);
        vm.chainId(OP_SEPOLIA);
        (address onOp, bytes32 opDomain) = _deployEverything(b);

        assertEq(onBase, onOp);
        // Same address, but a signature made on one chain does not work on the other.
        assertTrue(baseDomain != opDomain);
    }

    function test_RevertWhen_TheBindingIsEmpty() public {
        vm.expectRevert(IWandAccount.EmptyBinding.selector);
        factory.createAccount(_binding(1, 0), SALT);
    }

    /// @dev Deploys the verifier, factory and wallet the way a deterministic deployer would: the
    /// same sender, salts and code on each chain.
    function _deployEverything(IWandAccount.Binding memory b)
        internal
        returns (address wand, bytes32 domain)
    {
        MockEnsRoleVerifier v = new MockEnsRoleVerifier{ salt: SALT }();
        WandFactory f = new WandFactory{ salt: SALT }(v);
        WandAccount account = f.createAccount(b, SALT);
        return (address(account), account.domainSeparator());
    }

    function _binding(uint256 labelId, uint256 roles)
        internal
        pure
        returns (IWandAccount.Binding memory)
    {
        return IWandAccount.Binding({
            registry: address(0xE45),
            labelId: labelId,
            roleBitmap: roles,
            maxAge: 1 hours,
            maxLag: 2 minutes
        });
    }
}
