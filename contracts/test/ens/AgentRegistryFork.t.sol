// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { IUserRegistry, RegistryRoles } from "../../script/ens/EnsV2.sol";
import { EnsSlots } from "../../src/ens/EnsSlots.sol";

/// @dev Pins the ENSv2 behaviour the showcase's apprentice and revoke runs rely on, on the live
/// agent registry of `elderwand.eth` as its owner. Skipped when `SEPOLIA_RPC_URL` is not set, as
/// in CI.
contract AgentRegistryForkTest is Test {
    uint256 internal constant SET_RESOLVER = RegistryRoles.SET_RESOLVER;
    uint64 internal constant TERM = 15 minutes;

    IUserRegistry internal registry;
    address internal owner;
    address internal agent;
    uint256 internal agentId = uint256(keccak256("agent"));
    uint256 internal apprenticeId = uint256(keccak256("apprentice"));

    // Labels unlikely to match a key with an EIP-7702 delegation on Sepolia.
    address internal first = makeAddr("elder-wand fork apprentice one");
    address internal second = makeAddr("elder-wand fork apprentice two");

    modifier onSepoliaFork() {
        string memory rpc = vm.envOr("SEPOLIA_RPC_URL", string(""));
        if (bytes(rpc).length == 0) vm.skip(true);
        vm.createSelectFork(rpc);

        string memory path = string.concat(vm.projectRoot(), "/deployments/agent.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        string memory record = vm.readFile(path);
        registry = IUserRegistry(vm.parseJsonAddress(record, ".registry"));
        owner = vm.parseJsonAddress(record, ".owner");
        agent = vm.parseJsonAddress(record, ".agent");

        // A live run may have an apprentice in post. Start after its term.
        uint64 expiry = registry.getExpiry(apprenticeId);
        if (expiry > block.timestamp) vm.warp(expiry);
        _;
    }

    function test_TheOwnerHiresAnApprenticeForAFixedTerm() public onSepoliaFork {
        uint64 end = _hire(first);

        assertEq(registry.roles(apprenticeId, first), SET_RESOLVER);
        assertEq(registry.getExpiry(apprenticeId), end);
        // The expiry `EnsRoleProof` reads, which the verifier holds against the L2's clock.
        assertEq(EnsSlots.expiry(_word(EnsSlots.expirySlot(apprenticeId))), end);
    }

    function test_TheWandLapsesWithTheTermWithoutATransaction() public onSepoliaFork {
        uint64 end = _hire(first);
        vm.warp(end - 1);
        assertEq(registry.roles(apprenticeId, first), SET_RESOLVER);
        vm.warp(end);
        assertEq(registry.roles(apprenticeId, first), 0);
    }

    function test_TheNextApprenticeStartsWithAFreshVersion() public onSepoliaFork {
        _hire(first);
        uint32 firstVersion = _version();
        uint256 firstResource = EnsSlots.resource(apprenticeId, firstVersion);
        vm.warp(registry.getExpiry(apprenticeId));

        _hire(second);
        uint256 secondResource = EnsSlots.resource(apprenticeId, _version());
        assertEq(_version(), firstVersion + 1);
        assertEq(registry.getResource(apprenticeId), secondResource);

        // The first apprentice's grant is still in storage, under a version the entry no longer
        // names, so a proof that follows the entry cannot reach it.
        assertEq(_roleWord(firstResource, first), SET_RESOLVER);
        assertEq(_roleWord(secondResource, first), 0);
        assertEq(_roleWord(secondResource, second), SET_RESOLVER);
    }

    function test_TheOwnerCanEndATermEarly() public onSepoliaFork {
        _hire(first);
        vm.warp(block.timestamp + 1 minutes);

        vm.prank(owner);
        registry.unregister(apprenticeId);
        assertEq(EnsSlots.expiry(_word(EnsSlots.expirySlot(apprenticeId))), block.timestamp);
        assertEq(registry.roles(apprenticeId, first), 0);
    }

    function test_TheOwnerRevokesAndRegrantsTheAgentsWand() public onSepoliaFork {
        uint256 agentResource = registry.getResource(agentId);
        assertEq(_roleWord(agentResource, agent), SET_RESOLVER);

        vm.prank(owner);
        registry.revokeRoles(agentId, SET_RESOLVER, agent);
        assertEq(_roleWord(agentResource, agent), 0);

        // Granting and revoking regenerate the token, not the resource, so the slot is the same.
        vm.prank(owner);
        registry.grantRoles(agentId, SET_RESOLVER, agent);
        assertEq(registry.getResource(agentId), agentResource);
        assertEq(_roleWord(agentResource, agent), SET_RESOLVER);
    }

    function test_RevertWhen_HiringWhileATermRuns() public onSepoliaFork {
        _hire(first);
        vm.expectRevert();
        this.hire(second);
    }

    /// @dev Lets a test call `_hire` externally, so `expectRevert` can catch it.
    function hire(address apprentice) external {
        _hire(apprentice);
    }

    /// @dev What the showcase sends: the apprentice owns the name for one term and holds only the
    /// wand role, so it can neither renew nor hand the name on.
    function _hire(address apprentice) internal returns (uint64 end) {
        end = uint64(block.timestamp) + TERM;
        vm.prank(owner);
        registry.register("apprentice", apprentice, address(0), address(0), SET_RESOLVER, end);
    }

    function _version() internal view returns (uint32) {
        return EnsSlots.eacVersionId(_word(EnsSlots.entrySlot(apprenticeId)));
    }

    function _roleWord(uint256 nameResource, address account) internal view returns (uint256) {
        return _word(EnsSlots.roleSlot(nameResource, account));
    }

    function _word(bytes32 slot) internal view returns (uint256) {
        return uint256(vm.load(address(registry), slot));
    }
}
