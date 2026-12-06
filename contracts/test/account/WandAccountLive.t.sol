// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { console2 } from "forge-std/console2.sol";
import { IWandAccount } from "../../src/account/IWandAccount.sol";
import { WandAccount } from "../../src/account/WandAccount.sol";
import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";
import { IL1StateOracle } from "../../src/oracle/IL1StateOracle.sol";
import { MerkleTrie } from "../../src/trie/MerkleTrie.sol";
import { VerifierFixture } from "../ens/VerifierFixture.sol";

/// @dev A wallet bound to a real .eth name, driven by the Sepolia proofs in the fixture. The
/// name's owner holds `ROLE_SET_RESOLVER` on Ethereum, so the wallet obeys the owner and nobody
/// else.
contract WandAccountLiveTest is VerifierFixture {
    WandAccount internal wand;
    address internal payee = makeAddr("payee");

    function setUp() public override {
        super.setUp();
        wand = new WandAccount(verifier, _binding(MAX_AGE));
        vm.deal(address(wand), 1 ether);
    }

    function test_TheNamesOwnerSpendsFromTheWallet() public {
        vm.prank(holder);
        wand.execute(_pay(0.1 ether), _fromHeader(_holderProof()));
        assertEq(payee.balance, 0.1 ether);
    }

    function test_ACheckpointWorksAsWellAsAHeader() public {
        oracle.checkpoint(header);
        vm.prank(holder);
        wand.execute(_pay(0.1 ether), _fromCheckpoint(_holderProof()));
        assertEq(payee.balance, 0.1 ether);
    }

    function test_RevertWhen_AnAccountWithoutRolesTries() public {
        _expectRefusal(
            nonHolder,
            abi.encodeWithSelector(IEnsRoleVerifier.MissingRoles.selector, 0, ROLE_SET_RESOLVER)
        );
        vm.prank(nonHolder);
        wand.execute(_pay(0.1 ether), _fromHeader(_nonHolderProof()));
    }

    function test_RevertWhen_SomeoneReusesTheOwnersProof() public {
        // The owner's role proof leads to the owner's slot, not the caller's.
        _expectRefusal(nonHolder, abi.encodeWithSelector(MerkleTrie.BadNodeHash.selector, 1));
        vm.prank(nonHolder);
        wand.execute(_pay(0.1 ether), _fromHeader(_holderProof()));
    }

    function test_RevertWhen_TheStateIsTooOld() public {
        vm.warp(timestamp + MAX_AGE + 1);
        _expectRefusal(
            holder, abi.encodeWithSelector(IEnsRoleVerifier.StaleState.selector, timestamp, MAX_AGE)
        );
        vm.prank(holder);
        wand.execute(_pay(0.1 ether), _fromHeader(_holderProof()));
    }

    function test_RevertWhen_TheMasterFallsBackOnAnOlderCheckpoint() public {
        // As after a revocation: a keeper has checkpointed a later block, and the master offers
        // evidence from before it, when the role was still held.
        oracle.checkpoint(header);
        _checkpointNewerBy(MAX_LAG + 1);
        _expectRefusal(
            holder,
            abi.encodeWithSelector(
                IEnsRoleVerifier.SupersededState.selector,
                timestamp,
                timestamp + MAX_LAG + 1,
                MAX_LAG
            )
        );
        vm.prank(holder);
        wand.execute(_pay(0.1 ether), _fromCheckpoint(_holderProof()));
    }

    function test_RevertWhen_TheNameHasExpired() public {
        // A wallet that accepts state of any age, so only the expiry stops it.
        WandAccount patient = new WandAccount(verifier, _binding(type(uint256).max));
        vm.deal(address(patient), 1 ether);
        vm.warp(EXPIRY);

        bytes memory reason = abi.encodeWithSelector(IEnsRoleVerifier.NameExpired.selector, EXPIRY);
        vm.expectRevert(
            abi.encodeWithSelector(IWandAccount.TheWandWontObey.selector, holder, reason)
        );
        vm.prank(holder);
        patient.execute(_pay(0.1 ether), _fromHeader(_holderProof()));
    }

    function test_RevertWhen_TheL2HasMovedToANewerBlock() public {
        bytes32 newer = keccak256("a newer Ethereum block");
        _holdBlock(newer);
        _expectRefusal(
            holder,
            abi.encodeWithSelector(IL1StateOracle.HeaderNotCurrent.selector, newer, blockHash)
        );
        vm.prank(holder);
        wand.execute(_pay(0.1 ether), _fromHeader(_holderProof()));
    }

    function test_GasOfAPaymentWithLiveProofs() public {
        IWandAccount.Call[] memory calls = _pay(0.1 ether);
        bytes memory evidence = _fromHeader(_holderProof());

        vm.prank(holder);
        uint256 start = gasleft();
        wand.execute(calls, evidence);
        uint256 used = start - gasleft();
        console2.log("gas for a payment checked against live proofs", used);
        assertLt(used, 900_000);
    }

    function _binding(uint256 maxAge) internal view returns (IWandAccount.Binding memory) {
        return IWandAccount.Binding({
            registry: registry,
            labelId: labelId,
            roleBitmap: ROLE_SET_RESOLVER,
            maxAge: maxAge,
            maxLag: MAX_LAG
        });
    }

    function _pay(uint256 amount) internal view returns (IWandAccount.Call[] memory calls) {
        calls = new IWandAccount.Call[](1);
        calls[0] = IWandAccount.Call({ target: payee, value: amount, data: "" });
    }

    function _expectRefusal(address master, bytes memory reason) internal {
        vm.expectRevert(
            abi.encodeWithSelector(IWandAccount.TheWandWontObey.selector, master, reason)
        );
    }
}
