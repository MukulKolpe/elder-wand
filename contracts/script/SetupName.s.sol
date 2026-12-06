// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script } from "forge-std/Script.sol";
import { console2 } from "forge-std/console2.sol";
import { VmSafe } from "forge-std/Vm.sol";
import { EnsV2Sepolia, IUserRegistry, RegistryRoles } from "./ens/EnsV2.sol";

/// @title NameSetup
/// @notice Registers a .eth name with its own subname registry, and in it an agent's name whose
/// `SET_RESOLVER` role is the wand: the wallet obeys whoever holds it.
/// @dev No cheatcodes here, so a fork test can run the same steps under `vm.prank`.
abstract contract NameSetup {
    uint64 internal constant DURATION = 365 days;

    struct Plan {
        string label;
        string agentLabel;
        address owner;
        address agent;
        bytes32 secret;
        /// @dev The name's subregistry, which holds the agent's name.
        address registry;
        uint256 registrySalt;
    }

    error NameTaken(string label);
    error NotCommitted(bytes32 commitment);

    /// @notice The owner's roles on the root of the agent registry. Nobody gets `UPGRADE`, so the
    /// registry's code, and with it the storage the proofs read, can never change.
    function _rootRoles() internal pure returns (uint256) {
        return RegistryRoles.REGISTRAR | RegistryRoles.SET_PARENT | RegistryRoles.UNREGISTER
            | RegistryRoles.RENEW;
    }

    /// @notice The owner's roles on the agent's name. The owner can grant and revoke the wand
    /// role, but does not hold it.
    function _agentOwnerRoles() internal pure returns (uint256) {
        return (RegistryRoles.SET_RESOLVER << RegistryRoles.ADMIN_SHIFT) | RegistryRoles.RENEW
            | RegistryRoles.UNREGISTER;
    }

    function _plan(
        string memory label,
        string memory agentLabel,
        address owner,
        address agent,
        bytes32 secret
    ) internal view returns (Plan memory p) {
        p.label = label;
        p.agentLabel = agentLabel;
        p.owner = owner;
        p.agent = agent;
        p.secret = secret;
        p.registrySalt = uint256(keccak256(abi.encode("elder-wand agent registry", label)));
        p.registry = EnsV2Sepolia.FACTORY.predictProxyAddress(owner, p.registrySalt);
    }

    function _commitment(Plan memory p) internal pure returns (bytes32) {
        return EnsV2Sepolia.REGISTRAR
            .makeCommitment(p.label, p.owner, p.secret, p.registry, address(0), DURATION, 0);
    }

    /// @notice Step one: get the payment token, approve it, and commit to the name.
    function _commit(Plan memory p) internal returns (bytes32 commitment) {
        if (!EnsV2Sepolia.REGISTRAR.isAvailable(p.label)) revert NameTaken(p.label);
        (uint256 base, uint256 premium) = EnsV2Sepolia.REGISTRAR
            .getRegisterPrice(p.label, DURATION, address(EnsV2Sepolia.PAYMENT_TOKEN));
        uint256 price = base + premium;
        uint256 balance = EnsV2Sepolia.PAYMENT_TOKEN.balanceOf(p.owner);
        if (balance < price) EnsV2Sepolia.PAYMENT_TOKEN.mint(p.owner, price - balance);
        EnsV2Sepolia.PAYMENT_TOKEN.approve(address(EnsV2Sepolia.REGISTRAR), price);

        commitment = _commitment(p);
        EnsV2Sepolia.REGISTRAR.commit(commitment);
    }

    /// @notice Step two, at least a minute later: deploy the agent registry, register the name
    /// with it as the subregistry, register the agent's name and hand the agent the wand role.
    function _register(Plan memory p) internal returns (uint256 agentLabelId, uint64 expiry) {
        if (p.registry.code.length == 0) {
            IUserRegistry.Grant[] memory grants = new IUserRegistry.Grant[](1);
            grants[0] = IUserRegistry.Grant({ account: p.owner, roleBitmap: _rootRoles() });
            EnsV2Sepolia.FACTORY
                .deployProxy(
                    EnsV2Sepolia.USER_REGISTRY_IMPL,
                    p.registrySalt,
                    abi.encodeCall(IUserRegistry.initialize, (grants))
                );
        }

        uint256 tokenId = EnsV2Sepolia.REGISTRAR
            .register(
                p.label,
                p.owner,
                p.secret,
                p.registry,
                address(0),
                DURATION,
                address(EnsV2Sepolia.PAYMENT_TOKEN),
                0
            );
        expiry = IUserRegistry(EnsV2Sepolia.ETH_REGISTRY).getExpiry(tokenId);

        IUserRegistry registry = IUserRegistry(p.registry);
        registry.setParent(EnsV2Sepolia.ETH_REGISTRY, p.label);
        registry.register(p.agentLabel, p.owner, address(0), address(0), _agentOwnerRoles(), expiry);
        agentLabelId = uint256(keccak256(bytes(p.agentLabel)));
        registry.grantRoles(agentLabelId, RegistryRoles.SET_RESOLVER, p.agent);
    }
}

/// @title SetupName
/// @notice Runs `NameSetup` on Sepolia with the keys in `.env`:
///
///     forge script script/SetupName.s.sol --sig "commit()" --rpc-url sepolia --broadcast
///     # wait at least a minute
///     forge script script/SetupName.s.sol --sig "register()" --rpc-url sepolia --broadcast
///
/// `ENS_LABEL` and `AGENT_LABEL` pick the names, `elderwand` and `agent` by default. The deployer
/// owns both names; the agent key gets the wand role.
contract SetupName is Script, NameSetup {
    function commit() external {
        (Plan memory p, uint256 key) = _planFromEnv();
        vm.startBroadcast(key);
        bytes32 commitment = _commit(p);
        vm.stopBroadcast();
        console2.log("committed to", string.concat(p.label, ".eth"));
        console2.logBytes32(commitment);
    }

    function register() external {
        (Plan memory p, uint256 key) = _planFromEnv();
        bytes32 commitment = _commitment(p);
        if (EnsV2Sepolia.REGISTRAR.commitmentAt(commitment) == 0) revert NotCommitted(commitment);

        vm.startBroadcast(key);
        (uint256 agentLabelId, uint64 expiry) = _register(p);
        vm.stopBroadcast();
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) _record(p, agentLabelId, expiry);
    }

    function _planFromEnv() internal view returns (Plan memory p, uint256 key) {
        key = vm.envUint("DEPLOYER_PRIVATE_KEY");
        string memory label = vm.envOr("ENS_LABEL", string("elderwand"));
        string memory agentLabel = vm.envOr("AGENT_LABEL", string("agent"));
        address agent = vm.addr(vm.envUint("AGENT_PRIVATE_KEY"));
        // Only the deployer can derive the secret, and the second step derives it again.
        bytes32 secret = keccak256(abi.encode(key, label));
        p = _plan(label, agentLabel, vm.addr(key), agent, secret);
    }

    function _record(Plan memory p, uint256 agentLabelId, uint64 expiry) internal {
        string memory key = "agent";
        vm.serializeString(key, "name", string.concat(p.label, ".eth"));
        vm.serializeString(key, "agentName", string.concat(p.agentLabel, ".", p.label, ".eth"));
        vm.serializeAddress(key, "owner", p.owner);
        vm.serializeAddress(key, "agent", p.agent);
        vm.serializeAddress(key, "registry", p.registry);
        vm.serializeBytes32(key, "agentLabelId", bytes32(agentLabelId));
        vm.serializeUint(key, "roleBitmap", RegistryRoles.SET_RESOLVER);
        string memory json = vm.serializeUint(key, "expiry", expiry);
        // forge-lint: disable-next-line(unsafe-cheatcode)
        vm.writeJson(json, string.concat(vm.projectRoot(), "/deployments/agent.json"));
    }
}
