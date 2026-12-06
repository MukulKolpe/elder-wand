// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IEnsRoleVerifier } from "../ens/IEnsRoleVerifier.sol";
import { IWandAccount } from "./IWandAccount.sol";
import { WandAccount } from "./WandAccount.sol";

/// @title WandFactory
/// @notice Deploys wallets with CREATE2, so a wallet's address follows from its binding and salt.
/// @dev Deploy the factory and its verifier at the same addresses on every L2, and a name's wallet
/// has the same address on all of them. Anyone may deploy any wallet: the result is the same.
contract WandFactory {
    /// @notice The verifier every wallet from this factory uses.
    IEnsRoleVerifier public immutable VERIFIER;

    event AccountCreated(
        address indexed account, address indexed registry, uint256 indexed labelId, bytes32 salt
    );

    constructor(IEnsRoleVerifier verifier) {
        VERIFIER = verifier;
    }

    /// @notice Deploys the wallet for `binding` and `salt`, or returns it if it already exists.
    function createAccount(IWandAccount.Binding calldata binding, bytes32 salt)
        external
        returns (WandAccount account)
    {
        address predicted = accountAddress(binding, salt);
        if (predicted.code.length != 0) return WandAccount(payable(predicted));

        account = new WandAccount{ salt: salt }(VERIFIER, binding);
        emit AccountCreated(address(account), binding.registry, binding.labelId, salt);
    }

    // forge-lint: disable-next-item(asm-keccak256)
    /// @notice The address `createAccount` deploys to, whether or not it exists yet.
    function accountAddress(IWandAccount.Binding calldata binding, bytes32 salt)
        public
        view
        returns (address)
    {
        bytes32 initCodeHash = keccak256(
            abi.encodePacked(type(WandAccount).creationCode, abi.encode(VERIFIER, binding))
        );
        bytes32 hash = keccak256(abi.encodePacked(bytes1(0xff), address(this), salt, initCodeHash));
        // forge-lint: disable-next-line(unsafe-typecast)
        return address(uint160(uint256(hash)));
    }
}
