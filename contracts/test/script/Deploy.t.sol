// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Deploy } from "../../script/Deploy.s.sol";
import { WandFactory } from "../../src/account/WandFactory.sol";
import { EnsRoleVerifier } from "../../src/ens/EnsRoleVerifier.sol";
import { L1StateOracle } from "../../src/oracle/L1StateOracle.sol";

contract DeployTest is Test {
    uint256 internal constant BASE_SEPOLIA = 84_532;
    uint256 internal constant OP_SEPOLIA = 11_155_420;

    Deploy internal script;

    function setUp() public {
        script = new Deploy();
    }

    function test_DeploysAndWiresEverything() public {
        Deploy.Deployment memory d = script.deploy();
        assertEq(address(L1StateOracle(d.oracle).L1_BLOCK()), script.L1_BLOCK());
        assertEq(address(EnsRoleVerifier(d.verifier).ORACLE()), d.oracle);
        assertEq(address(WandFactory(d.factory).VERIFIER()), d.verifier);
    }

    function test_RunningTwiceChangesNothing() public {
        Deploy.Deployment memory first = script.deploy();
        Deploy.Deployment memory second = script.deploy();
        assertEq(second.oracle, first.oracle);
        assertEq(second.verifier, first.verifier);
        assertEq(second.factory, first.factory);
    }

    function test_TheSameAddressesOnEveryChain() public {
        uint256 snapshot = vm.snapshotState();
        vm.chainId(BASE_SEPOLIA);
        Deploy.Deployment memory onBase = script.deploy();

        vm.revertToState(snapshot);
        vm.chainId(OP_SEPOLIA);
        Deploy.Deployment memory onOp = script.deploy();

        assertEq(onOp.oracle, onBase.oracle);
        assertEq(onOp.verifier, onBase.verifier);
        assertEq(onOp.factory, onBase.factory);
    }

    /// @dev Fails if a contract's code changes without a new deployment.
    function test_MatchesTheRecordedDeployments() public {
        Deploy.Deployment memory d = script.deploy();
        uint256[2] memory chains = [BASE_SEPOLIA, OP_SEPOLIA];
        for (uint256 i; i < chains.length; ++i) {
            string memory path =
                string.concat(vm.projectRoot(), "/deployments/", vm.toString(chains[i]), ".json");
            // forge-lint: disable-next-line(unsafe-cheatcode)
            string memory json = vm.readFile(path);
            assertEq(vm.parseJsonUint(json, ".chainId"), chains[i]);
            assertEq(vm.parseJsonBytes32(json, ".salt"), script.SALT());
            assertEq(vm.parseJsonAddress(json, ".oracle"), d.oracle);
            assertEq(vm.parseJsonAddress(json, ".verifier"), d.verifier);
            assertEq(vm.parseJsonAddress(json, ".factory"), d.factory);
        }
    }
}
