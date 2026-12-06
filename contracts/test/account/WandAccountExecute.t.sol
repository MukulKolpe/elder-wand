// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IWandAccount } from "../../src/account/IWandAccount.sol";
import { WandAccount } from "../../src/account/WandAccount.sol";
import { IEnsRoleVerifier } from "../../src/ens/IEnsRoleVerifier.sol";
import { MOCK_EVIDENCE, MockEnsRoleVerifier } from "./MockEnsRoleVerifier.sol";
import { WandAccountBase } from "./WandAccountBase.sol";

/// @dev Records every call it receives, in order.
contract Recorder {
    error Refused();

    uint256[] public seen;
    uint256 public received;

    function record(uint256 x) external payable {
        seen.push(x);
        received += msg.value;
    }

    function refuse() external pure {
        revert Refused();
    }

    function count() external view returns (uint256) {
        return seen.length;
    }
}

/// @dev Running calls: directly by a role holder, or signed by one and sent by anyone.
contract WandAccountExecuteTest is WandAccountBase {
    Recorder internal recorder;
    address internal relayer = makeAddr("relayer");

    function setUp() public override {
        super.setUp();
        recorder = new Recorder();
        vm.deal(address(wand), 10 ether);
    }

    function test_TheMasterExecutesDirectly() public {
        vm.expectEmit(address(wand));
        emit IWandAccount.Executed(master, 1);
        vm.prank(master);
        wand.execute(_record(7, 1 ether), MOCK_EVIDENCE);

        assertEq(recorder.seen(0), 7);
        assertEq(recorder.received(), 1 ether);
    }

    function test_RunsABatchInOrder() public {
        IWandAccount.Call[] memory calls = new IWandAccount.Call[](3);
        calls[0] = _call(1, 0);
        calls[1] = _call(2, 0);
        calls[2] = IWandAccount.Call({ target: relayer, value: 2 ether, data: "" });

        vm.prank(master);
        wand.execute(calls, MOCK_EVIDENCE);

        assertEq(recorder.count(), 2);
        assertEq(recorder.seen(0), 1);
        assertEq(recorder.seen(1), 2);
        assertEq(relayer.balance, 2 ether);
    }

    function test_RevertWhen_AStrangerExecutes() public {
        bytes memory reason =
            abi.encodeWithSelector(IEnsRoleVerifier.MissingRoles.selector, 0, ROLE);
        vm.expectRevert(
            abi.encodeWithSelector(IWandAccount.TheWandWontObey.selector, stranger, reason)
        );
        vm.prank(stranger);
        wand.execute(_record(7, 0), MOCK_EVIDENCE);
    }

    function test_RevertWhen_TheEvidenceIsRejected() public {
        bytes memory reason = abi.encodeWithSelector(MockEnsRoleVerifier.BadEvidence.selector);
        vm.expectRevert(
            abi.encodeWithSelector(IWandAccount.TheWandWontObey.selector, master, reason)
        );
        vm.prank(master);
        wand.execute(_record(7, 0), "forged proofs");
    }

    function test_RevertWhen_ACallFails() public {
        IWandAccount.Call[] memory calls = new IWandAccount.Call[](2);
        calls[0] = _call(1, 0);
        calls[1] = IWandAccount.Call({
            target: address(recorder), value: 0, data: abi.encodeCall(Recorder.refuse, ())
        });

        bytes memory reason = abi.encodeWithSelector(Recorder.Refused.selector);
        vm.expectRevert(abi.encodeWithSelector(IWandAccount.CallFailed.selector, 1, reason));
        vm.prank(master);
        wand.execute(calls, MOCK_EVIDENCE);
        assertEq(recorder.count(), 0);
    }

    function test_ARelayerSubmitsASignedBatch() public {
        IWandAccount.Call[] memory calls = _record(9, 1 ether);
        uint256 deadline = block.timestamp + 10 minutes;
        bytes memory signature = _signExecution(masterKey, master, calls, deadline);

        vm.expectEmit(address(wand));
        emit IWandAccount.Executed(master, 1);
        vm.prank(relayer);
        wand.executeWithSignature(calls, deadline, signature);

        assertEq(recorder.seen(0), 9);
        assertEq(wand.nonce(), 1);
    }

    function test_RevertWhen_ASignedBatchIsReplayed() public {
        IWandAccount.Call[] memory calls = _record(9, 0);
        uint256 deadline = block.timestamp + 10 minutes;
        bytes memory signature = _signExecution(masterKey, master, calls, deadline);
        wand.executeWithSignature(calls, deadline, signature);

        vm.expectRevert(IWandAccount.InvalidSignature.selector);
        wand.executeWithSignature(calls, deadline, signature);
    }

    function test_RevertWhen_TheDeadlineHasPassed() public {
        IWandAccount.Call[] memory calls = _record(9, 0);
        uint256 deadline = block.timestamp + 10 minutes;
        bytes memory signature = _signExecution(masterKey, master, calls, deadline);

        vm.warp(deadline + 1);
        vm.expectRevert(abi.encodeWithSelector(IWandAccount.SignatureExpired.selector, deadline));
        wand.executeWithSignature(calls, deadline, signature);
    }

    function test_RevertWhen_TheRelayerChangesACall() public {
        IWandAccount.Call[] memory calls = _record(9, 0);
        uint256 deadline = block.timestamp + 10 minutes;
        bytes memory signature = _signExecution(masterKey, master, calls, deadline);

        calls[0].value = 5 ether;
        vm.expectRevert(IWandAccount.InvalidSignature.selector);
        wand.executeWithSignature(calls, deadline, signature);
    }

    function test_RevertWhen_TheMasterLostTheRolesAfterSigning() public {
        IWandAccount.Call[] memory calls = _record(9, 0);
        uint256 deadline = block.timestamp + 10 minutes;
        bytes memory signature = _signExecution(masterKey, master, calls, deadline);
        verifier.grant(REGISTRY, LABEL_ID, master, 0);

        bytes memory reason =
            abi.encodeWithSelector(IEnsRoleVerifier.MissingRoles.selector, 0, ROLE);
        vm.expectRevert(
            abi.encodeWithSelector(IWandAccount.TheWandWontObey.selector, master, reason)
        );
        wand.executeWithSignature(calls, deadline, signature);
        assertEq(wand.nonce(), 0);
    }

    function test_RevertWhen_AStrangerSignsABatch() public {
        IWandAccount.Call[] memory calls = _record(9, 0);
        uint256 deadline = block.timestamp + 10 minutes;
        bytes memory signature = _signExecution(strangerKey, stranger, calls, deadline);

        bytes memory reason =
            abi.encodeWithSelector(IEnsRoleVerifier.MissingRoles.selector, 0, ROLE);
        vm.expectRevert(
            abi.encodeWithSelector(IWandAccount.TheWandWontObey.selector, stranger, reason)
        );
        wand.executeWithSignature(calls, deadline, signature);
    }

    function test_ExecutionDigestFollowsEip712() public view {
        IWandAccount.Call[] memory calls = new IWandAccount.Call[](2);
        calls[0] = _call(1, 3);
        calls[1] = IWandAccount.Call({ target: relayer, value: 4, data: "" });

        bytes32 callType = keccak256("Call(address target,uint256 value,bytes data)");
        bytes32 first = keccak256(
            abi.encode(callType, calls[0].target, calls[0].value, keccak256(calls[0].data))
        );
        bytes32 second = keccak256(abi.encode(callType, relayer, 4, keccak256("")));
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256(
                    "Execute(Call[] calls,uint256 nonce,uint256 deadline)Call(address target,uint256 value,bytes data)"
                ),
                keccak256(abi.encodePacked(first, second)),
                uint256(5),
                uint256(6)
            )
        );
        bytes32 expected =
            keccak256(abi.encodePacked("\x19\x01", wand.domainSeparator(), structHash));
        assertEq(wand.executionDigest(calls, 5, 6), expected);
    }

    function test_ReceivesEtherAndTokens() public {
        (bool ok,) = address(wand).call{ value: 1 ether }("");
        assertTrue(ok);
        assertEq(address(wand).balance, 11 ether);
        assertEq(
            wand.onERC721Received(address(this), address(this), 1, ""),
            WandAccount.onERC721Received.selector
        );
    }

    function _call(uint256 x, uint256 value) internal view returns (IWandAccount.Call memory) {
        return IWandAccount.Call({
            target: address(recorder), value: value, data: abi.encodeCall(Recorder.record, (x))
        });
    }

    function _record(uint256 x, uint256 value)
        internal
        view
        returns (IWandAccount.Call[] memory calls)
    {
        calls = new IWandAccount.Call[](1);
        calls[0] = _call(x, value);
    }

    function _signExecution(
        uint256 key,
        address claimed,
        IWandAccount.Call[] memory calls,
        uint256 deadline
    ) internal view returns (bytes memory) {
        bytes32 digest = wand.executionDigest(calls, wand.nonce(), deadline);
        return _wandSignature(claimed, _sign(key, digest));
    }
}
