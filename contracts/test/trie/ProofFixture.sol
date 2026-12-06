// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";

/// @dev Loads `test/fixtures/sepolia-role-proof.json`: one `eth_getProof` response from Sepolia
/// for the ENSv2 ETHRegistry, taken at a single block. It holds a slot of the registry's role
/// mapping that grants roles, a slot that was never written, and an address with no account.
abstract contract ProofFixture is Test {
    uint256 internal blockNumber;
    bytes32 internal blockHash;
    bytes32 internal stateRoot;

    address internal registry;
    uint256 internal registryNonce;
    bytes32 internal registryCodeHash;
    bytes32 internal registryStorageRoot;

    bytes32 internal resource;
    address internal account;
    bytes32 internal roleSlot;
    uint256 internal roleBitmap;
    bytes32 internal emptySlot;
    address internal missingAccount;

    bytes[] internal accountProof;
    bytes[] internal roleProof;
    bytes[] internal emptySlotProof;
    bytes[] internal missingAccountProof;

    function setUp() public virtual {
        string memory path =
            string.concat(vm.projectRoot(), "/test/fixtures/sepolia-role-proof.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        string memory json = vm.readFile(path);

        blockNumber = vm.parseJsonUint(json, ".blockNumber");
        blockHash = vm.parseJsonBytes32(json, ".blockHash");
        stateRoot = vm.parseJsonBytes32(json, ".stateRoot");

        registry = vm.parseJsonAddress(json, ".registry");
        registryNonce = vm.parseJsonUint(json, ".registryNonce");
        registryCodeHash = vm.parseJsonBytes32(json, ".registryCodeHash");
        registryStorageRoot = vm.parseJsonBytes32(json, ".registryStorageRoot");

        resource = vm.parseJsonBytes32(json, ".resource");
        account = vm.parseJsonAddress(json, ".account");
        roleSlot = vm.parseJsonBytes32(json, ".roleSlot");
        roleBitmap = uint256(vm.parseJsonBytes32(json, ".roleBitmap"));
        emptySlot = vm.parseJsonBytes32(json, ".emptySlot");
        missingAccount = vm.parseJsonAddress(json, ".missingAccount");

        accountProof = vm.parseJsonBytesArray(json, ".accountProof");
        roleProof = vm.parseJsonBytesArray(json, ".roleProof");
        emptySlotProof = vm.parseJsonBytesArray(json, ".emptySlotProof");
        missingAccountProof = vm.parseJsonBytesArray(json, ".missingAccountProof");
    }
}
