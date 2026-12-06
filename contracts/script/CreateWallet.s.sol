// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script } from "forge-std/Script.sol";
import { VmSafe } from "forge-std/Vm.sol";
import { IWandAccount } from "../src/account/IWandAccount.sol";
import { WandAccount } from "../src/account/WandAccount.sol";
import { WandFactory } from "../src/account/WandFactory.sol";

/// @title CreateWallet
/// @notice Creates a wallet on an L2 for a name in the agent registry from
/// `deployments/agent.json`. The factory and salt are the same everywhere, so each wallet has the
/// same address on every chain:
///
///     forge script script/CreateWallet.s.sol --rpc-url base_sepolia --broadcast
///     forge script script/CreateWallet.s.sol --sig "create(string)" apprentice \
///         --rpc-url base_sepolia --broadcast
contract CreateWallet is Script {
    bytes32 public constant SALT = keccak256("elder-wand agent wallet");

    /// @notice How old the Ethereum state behind a check may be.
    uint256 public constant MAX_AGE = 1 hours;

    /// @notice How far evidence may trail the newest checkpoint. With a keeper checkpointing every
    /// 30 seconds, two minutes covers a payment that lands just after a new checkpoint.
    uint256 public constant MAX_LAG = 2 minutes;

    /// @notice Creates the wallet of `agent.elderwand.eth`.
    function run() external returns (WandAccount) {
        return create("agent");
    }

    /// @notice Creates the wallet of `label`'s name in the agent registry and records it in
    /// `deployments/<label>-wallet.json`.
    function create(string memory label) public returns (WandAccount wallet) {
        IWandAccount.Binding memory b = bindingOf(label);
        string memory chainFile = string.concat(vm.toString(block.chainid), ".json");
        WandFactory factory = WandFactory(vm.parseJsonAddress(_read(chainFile), ".factory"));

        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        wallet = factory.createAccount(b, SALT);
        vm.stopBroadcast();
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) _record(label, address(wallet), b);
    }

    /// @notice The agent's name and the role that makes its holder the wallet's master.
    function binding() public view returns (IWandAccount.Binding memory) {
        return bindingOf("agent");
    }

    /// @notice The binding of `label`'s name in the agent registry. Every wallet obeys the same
    /// role, `SET_RESOLVER`, on its own name.
    function bindingOf(string memory label) public view returns (IWandAccount.Binding memory) {
        string memory agent = _read("agent.json");
        return IWandAccount.Binding({
            registry: vm.parseJsonAddress(agent, ".registry"),
            labelId: uint256(keccak256(bytes(label))),
            roleBitmap: vm.parseJsonUint(agent, ".roleBitmap"),
            maxAge: MAX_AGE,
            maxLag: MAX_LAG
        });
    }

    function _record(string memory label, address wallet, IWandAccount.Binding memory b) internal {
        string memory key = "wallet";
        vm.serializeAddress(key, "registry", b.registry);
        vm.serializeBytes32(key, "labelId", bytes32(b.labelId));
        vm.serializeUint(key, "roleBitmap", b.roleBitmap);
        vm.serializeUint(key, "maxAge", b.maxAge);
        vm.serializeUint(key, "maxLag", b.maxLag);
        vm.serializeBytes32(key, "salt", SALT);
        string memory json = vm.serializeAddress(key, "wallet", wallet);
        // forge-lint: disable-next-line(unsafe-cheatcode)
        vm.writeJson(json, _path(string.concat(label, "-wallet.json")));
    }

    function _read(string memory file) internal view returns (string memory) {
        // forge-lint: disable-next-line(unsafe-cheatcode)
        return vm.readFile(_path(file));
    }

    function _path(string memory file) internal view returns (string memory) {
        return string.concat(vm.projectRoot(), "/deployments/", file);
    }
}
