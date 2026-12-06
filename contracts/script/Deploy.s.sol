// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Script } from "forge-std/Script.sol";
import { VmSafe } from "forge-std/Vm.sol";
import { WandFactory } from "../src/account/WandFactory.sol";
import { EnsRoleVerifier } from "../src/ens/EnsRoleVerifier.sol";
import { L1StateOracle } from "../src/oracle/L1StateOracle.sol";

/// @title Deploy
/// @notice Deploys the oracle, the verifier and the wallet factory through the standard CREATE2
/// deployer, so they land at the same addresses on every OP Stack chain. Running it again skips
/// whatever is already deployed.
/// @dev `forge script script/Deploy.s.sol --rpc-url base_sepolia --broadcast` deploys and writes
/// `deployments/<chainId>.json`.
contract Deploy is Script {
    /// @notice Changing the salt, or any contract's code, moves every address.
    bytes32 public constant SALT = keccak256("elder-wand.v1");

    /// @notice Where `L1Block` lives on every OP Stack chain.
    address public constant L1_BLOCK = 0x4200000000000000000000000000000000000015;

    struct Deployment {
        address oracle;
        address verifier;
        address factory;
    }

    error DeployFailed(address expected);

    function run() external returns (Deployment memory d) {
        vm.startBroadcast(vm.envUint("DEPLOYER_PRIVATE_KEY"));
        d = deploy();
        vm.stopBroadcast();
        if (vm.isContext(VmSafe.ForgeContext.ScriptBroadcast)) _record(d);
    }

    /// @notice Deploys whatever is missing and returns all three addresses.
    function deploy() public returns (Deployment memory d) {
        d.oracle = _deploy(abi.encodePacked(type(L1StateOracle).creationCode, abi.encode(L1_BLOCK)));
        d.verifier =
            _deploy(abi.encodePacked(type(EnsRoleVerifier).creationCode, abi.encode(d.oracle)));
        d.factory =
            _deploy(abi.encodePacked(type(WandFactory).creationCode, abi.encode(d.verifier)));
    }

    function _deploy(bytes memory initCode) internal returns (address expected) {
        expected = vm.computeCreate2Address(SALT, keccak256(initCode));
        if (expected.code.length != 0) return expected;

        (bool ok, bytes memory out) = CREATE2_FACTORY.call(abi.encodePacked(SALT, initCode));
        // The deployer returns exactly the 20-byte address, checked before the cast is compared.
        // forge-lint: disable-next-line(unsafe-typecast)
        if (!ok || out.length != 20 || address(bytes20(out)) != expected) {
            revert DeployFailed(expected);
        }
    }

    function _record(Deployment memory d) internal {
        string memory key = "deployment";
        vm.serializeUint(key, "chainId", block.chainid);
        vm.serializeBytes32(key, "salt", SALT);
        vm.serializeAddress(key, "oracle", d.oracle);
        vm.serializeAddress(key, "verifier", d.verifier);
        string memory json = vm.serializeAddress(key, "factory", d.factory);
        string memory path =
            string.concat(vm.projectRoot(), "/deployments/", vm.toString(block.chainid), ".json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        vm.writeJson(json, path);
    }
}
