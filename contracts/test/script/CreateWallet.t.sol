// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { CreateWallet } from "../../script/CreateWallet.s.sol";
import { Deploy } from "../../script/Deploy.s.sol";
import { IWandAccount } from "../../src/account/IWandAccount.sol";
import { WandFactory } from "../../src/account/WandFactory.sol";

/// @dev Checks the recorded wallets against the factory at their deterministic addresses, so a
/// change to the wallet's code or binding fails here before it reaches a chain.
contract CreateWalletTest is Test {
    CreateWallet internal script;
    WandFactory internal factory;
    string internal agent;

    function setUp() public {
        script = new CreateWallet();
        factory = WandFactory(new Deploy().deploy().factory);
        agent = _read("agent.json");
    }

    function test_TheBindingIsTheAgentsName() public view {
        IWandAccount.Binding memory b = script.binding();
        assertEq(b.registry, vm.parseJsonAddress(agent, ".registry"));
        assertEq(b.labelId, uint256(vm.parseJsonBytes32(agent, ".agentLabelId")));
        assertEq(b.labelId, uint256(keccak256("agent")));
        assertEq(b.roleBitmap, 1 << 24, "SET_RESOLVER is the wand");
        assertEq(b.maxAge, script.MAX_AGE());
        assertEq(b.maxLag, script.MAX_LAG());
    }

    function test_TheApprenticeHasItsOwnWallet() public view {
        IWandAccount.Binding memory apprentice = script.bindingOf("apprentice");
        IWandAccount.Binding memory agentBinding = script.binding();
        assertEq(apprentice.labelId, uint256(keccak256("apprentice")));
        assertEq(apprentice.registry, agentBinding.registry);
        assertEq(apprentice.roleBitmap, agentBinding.roleBitmap);
        assertTrue(
            factory.accountAddress(apprentice, script.SALT())
                != factory.accountAddress(agentBinding, script.SALT())
        );
    }

    function test_MatchesTheRecordedAgentWallet() public {
        _checkRecord("agent");
    }

    function test_MatchesTheRecordedApprenticeWallet() public {
        _checkRecord("apprentice");
    }

    function _checkRecord(string memory label) internal {
        IWandAccount.Binding memory b = script.bindingOf(label);
        string memory wallet = _read(string.concat(label, "-wallet.json"));
        address recorded = vm.parseJsonAddress(wallet, ".wallet");

        assertEq(factory.accountAddress(b, script.SALT()), recorded);
        assertEq(address(factory.createAccount(b, script.SALT())), recorded);

        assertEq(vm.parseJsonAddress(wallet, ".registry"), b.registry);
        assertEq(uint256(vm.parseJsonBytes32(wallet, ".labelId")), b.labelId);
        assertEq(vm.parseJsonUint(wallet, ".roleBitmap"), b.roleBitmap);
        assertEq(vm.parseJsonUint(wallet, ".maxAge"), b.maxAge);
        assertEq(vm.parseJsonUint(wallet, ".maxLag"), b.maxLag);
        assertEq(vm.parseJsonBytes32(wallet, ".salt"), script.SALT());
    }

    function _read(string memory file) internal view returns (string memory) {
        // forge-lint: disable-next-line(unsafe-cheatcode)
        return vm.readFile(string.concat(vm.projectRoot(), "/deployments/", file));
    }
}
