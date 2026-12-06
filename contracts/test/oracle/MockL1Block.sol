// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IL1Block } from "../../src/oracle/IL1Block.sol";

/// @dev Stands in for the OP Stack `L1Block` predeploy. Tests set the block it reports.
contract MockL1Block is IL1Block {
    uint64 public number;
    uint64 public timestamp;
    bytes32 public hash;

    function set(uint64 number_, uint64 timestamp_, bytes32 hash_) external {
        number = number_;
        timestamp = timestamp_;
        hash = hash_;
    }
}
