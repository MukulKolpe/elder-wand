// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { EnsRoleProof } from "../../src/ens/EnsRoleProof.sol";

/// @dev Loads `test/fixtures/sepolia-ens-name.json`: one Sepolia block's header, and proofs from
/// that block of one .eth name in the ENSv2 ETHRegistry. The proofs cover the name's entry, its
/// expiry, its owner's roles, and the empty role slot of an account that holds nothing.
abstract contract EnsFixture is Test {
    uint256 internal blockNumber;
    bytes32 internal blockHash;
    bytes32 internal stateRoot;
    uint256 internal timestamp;
    bytes internal header;

    address internal registry;
    bytes32 internal registryStorageRoot;
    uint256 internal labelId;
    address internal holder;
    address internal nonHolder;

    bytes32 internal roleSlot;
    uint256 internal roleWord;
    bytes32 internal entrySlot;
    uint256 internal entryWord;
    bytes32 internal expirySlot;
    uint256 internal expiryWord;
    bytes32 internal nonHolderRoleSlot;

    bytes[] internal accountProof;
    bytes[] internal roleProof;
    bytes[] internal entryProof;
    bytes[] internal expiryProof;
    bytes[] internal nonHolderRoleProof;

    function setUp() public virtual {
        string memory path = string.concat(vm.projectRoot(), "/test/fixtures/sepolia-ens-name.json");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        string memory json = vm.readFile(path);

        blockNumber = vm.parseJsonUint(json, ".blockNumber");
        blockHash = vm.parseJsonBytes32(json, ".blockHash");
        stateRoot = vm.parseJsonBytes32(json, ".stateRoot");
        timestamp = vm.parseJsonUint(json, ".timestamp");
        header = vm.parseJsonBytes(json, ".header");

        registry = vm.parseJsonAddress(json, ".registry");
        registryStorageRoot = vm.parseJsonBytes32(json, ".registryStorageRoot");
        labelId = uint256(vm.parseJsonBytes32(json, ".labelId"));
        holder = vm.parseJsonAddress(json, ".account");
        nonHolder = vm.parseJsonAddress(json, ".nonHolder");

        roleSlot = vm.parseJsonBytes32(json, ".roleSlot");
        roleWord = uint256(vm.parseJsonBytes32(json, ".roleWord"));
        entrySlot = vm.parseJsonBytes32(json, ".entrySlot");
        entryWord = uint256(vm.parseJsonBytes32(json, ".entryWord"));
        expirySlot = vm.parseJsonBytes32(json, ".expirySlot");
        expiryWord = uint256(vm.parseJsonBytes32(json, ".expiryWord"));
        nonHolderRoleSlot = vm.parseJsonBytes32(json, ".nonHolderRoleSlot");

        accountProof = vm.parseJsonBytesArray(json, ".accountProof");
        roleProof = vm.parseJsonBytesArray(json, ".roleProof");
        entryProof = vm.parseJsonBytesArray(json, ".entryProof");
        expiryProof = vm.parseJsonBytesArray(json, ".expiryProof");
        nonHolderRoleProof = vm.parseJsonBytesArray(json, ".nonHolderRoleProof");
    }

    /// @dev The holder's four proofs, packed the way `EnsRoleProof` takes them.
    function _holderProof() internal view returns (EnsRoleProof.Proof memory) {
        return EnsRoleProof.Proof({
            accountProof: accountProof,
            entryProof: entryProof,
            expiryProof: expiryProof,
            roleProof: roleProof
        });
    }
}
