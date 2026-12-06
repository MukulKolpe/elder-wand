// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { RLPReader } from "../rlp/RLPReader.sol";
import { MerkleTrie } from "./MerkleTrie.sol";

/// @title StateProof
/// @notice Reads Ethereum accounts and storage slots from the proofs `eth_getProof` returns.
library StateProof {
    using RLPReader for RLPReader.Item;
    using RLPReader for bytes;

    /// @notice The four fields Ethereum stores for every account.
    struct Account {
        uint256 nonce;
        uint256 balance;
        bytes32 storageRoot;
        bytes32 codeHash;
    }

    /// @notice An account leaf does not hold exactly four fields.
    error BadAccount();

    /// @notice Reads `account` from the state trie whose root is `stateRoot`.
    /// @param proof The `accountProof` array from `eth_getProof`.
    /// @return exists False when the proof shows the account does not exist.
    /// @return data The account fields, all zero when the account does not exist.
    function getAccount(bytes32 stateRoot, address account, bytes[] memory proof)
        internal
        pure
        returns (bool exists, Account memory data)
    {
        bytes memory key = abi.encodePacked(keccak256(abi.encodePacked(account)));
        bytes memory encoded = MerkleTrie.get(key, proof, stateRoot);
        if (encoded.length == 0) return (false, data);

        RLPReader.Item[] memory fields = encoded.toItem().readList();
        if (fields.length != 4) revert BadAccount();
        data = Account({
            nonce: fields[0].readUint(),
            balance: fields[1].readUint(),
            storageRoot: fields[2].readBytes32(),
            codeHash: fields[3].readBytes32()
        });
        exists = true;
    }

    /// @notice Reads storage `slot` from the storage trie whose root is `storageRoot`.
    /// @param proof The `proof` array of one `storageProof` entry from `eth_getProof`.
    /// @return The slot's value. A slot that was never written, or was cleared, reads as zero.
    function getStorage(bytes32 storageRoot, bytes32 slot, bytes[] memory proof)
        internal
        pure
        returns (uint256)
    {
        bytes memory key = abi.encodePacked(keccak256(abi.encodePacked(slot)));
        bytes memory encoded = MerkleTrie.get(key, proof, storageRoot);
        if (encoded.length == 0) return 0;
        return encoded.toItem().readUint();
    }
}
