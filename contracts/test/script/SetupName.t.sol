// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { EnsV2Sepolia, IUserRegistry, RegistryRoles } from "../../script/ens/EnsV2.sol";
import { NameSetup } from "../../script/SetupName.s.sol";
import { EnsSlots } from "../../src/ens/EnsSlots.sol";

/// @dev Runs the name setup against the real ENSv2 contracts on a Sepolia fork. Skipped when
/// `SEPOLIA_RPC_URL` is not set, as in CI.
contract SetupNameTest is Test, NameSetup {
    uint256 internal constant SET_RESOLVER = RegistryRoles.SET_RESOLVER;
    uint256 internal constant UPGRADE = 1 << 124;

    // Labels unlikely to match a key someone has used on Sepolia: the well-known test key for
    // "owner" has an EIP-7702 delegation there, which refuses ERC-1155 tokens.
    address internal owner = makeAddr("elder-wand fork owner");
    address internal agent = makeAddr("elder-wand fork agent");
    Plan internal p;

    modifier onSepoliaFork() {
        string memory rpc = vm.envOr("SEPOLIA_RPC_URL", string(""));
        if (bytes(rpc).length == 0) vm.skip(true);
        vm.createSelectFork(rpc);
        string memory label = string.concat("wand-fork-", vm.toString(block.number));
        p = _plan(label, "agent", owner, agent, keccak256("secret"));
        _;
    }

    function test_RegistersTheNameAndHandsTheAgentTheWand() public onSepoliaFork {
        uint256 agentLabelId = _setUp();
        IUserRegistry registry = IUserRegistry(p.registry);

        assertEq(IUserRegistry(EnsV2Sepolia.ETH_REGISTRY).getSubregistry(p.label), p.registry);
        (address parent, string memory label) = registry.getParent();
        assertEq(parent, EnsV2Sepolia.ETH_REGISTRY);
        assertEq(label, p.label);

        assertEq(registry.roles(agentLabelId, agent), SET_RESOLVER);
        uint256 ownerRoles = registry.roles(agentLabelId, owner);
        assertEq(ownerRoles & SET_RESOLVER, 0, "owner does not hold the wand itself");
        assertEq(ownerRoles & (SET_RESOLVER << 128), SET_RESOLVER << 128, "owner can grant it");
    }

    function test_TheProverReadsTheAgentRegistrysStorage() public onSepoliaFork {
        uint256 agentLabelId = _setUp();
        IUserRegistry registry = IUserRegistry(p.registry);

        // The same slots `EnsRoleProof` proves, read straight from the fork.
        uint256 entryWord = uint256(vm.load(p.registry, EnsSlots.entrySlot(agentLabelId)));
        uint256 nameResource = EnsSlots.resource(agentLabelId, EnsSlots.eacVersionId(entryWord));
        assertEq(nameResource, registry.getResource(agentLabelId));

        uint256 expiryWord = uint256(vm.load(p.registry, EnsSlots.expirySlot(agentLabelId)));
        assertEq(EnsSlots.expiry(expiryWord), registry.getExpiry(agentLabelId));

        bytes32 roleSlot = EnsSlots.roleSlot(nameResource, agent);
        assertEq(uint256(vm.load(p.registry, roleSlot)), SET_RESOLVER);
    }

    function test_TheOwnerCanTakeTheWandBack() public onSepoliaFork {
        uint256 agentLabelId = _setUp();
        IUserRegistry registry = IUserRegistry(p.registry);

        vm.prank(owner);
        registry.revokeRoles(agentLabelId, SET_RESOLVER, agent);
        assertEq(registry.roles(agentLabelId, agent), 0);

        uint256 nameResource = registry.getResource(agentLabelId);
        assertEq(uint256(vm.load(p.registry, EnsSlots.roleSlot(nameResource, agent))), 0);
    }

    function test_NobodyCanUpgradeTheAgentRegistry() public onSepoliaFork {
        _setUp();
        assertEq(IUserRegistry(p.registry).roles(0, owner) & UPGRADE, 0);
        assertEq(IUserRegistry(p.registry).roles(0, owner), _rootRoles());
    }

    function test_RevertWhen_RegisteringBeforeTheCommitmentMatures() public onSepoliaFork {
        vm.startPrank(owner);
        _commit(p);
        vm.expectRevert();
        this.registerAs(owner);
        vm.stopPrank();
    }

    /// @dev Lets a test call `_register` externally, so `expectRevert` can catch it.
    function registerAs(address who) external {
        vm.startPrank(who);
        _register(p);
        vm.stopPrank();
    }

    function _setUp() internal returns (uint256 agentLabelId) {
        vm.startPrank(owner);
        _commit(p);
        vm.warp(block.timestamp + 61);
        (agentLabelId,) = _register(p);
        vm.stopPrank();
    }
}
