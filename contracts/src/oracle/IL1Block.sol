// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IL1Block
/// @notice The OP Stack predeploy that holds the latest Ethereum block an L2 has seen.
/// @dev Lives at `0x4200000000000000000000000000000000000015` on every OP Stack chain. The
/// sequencer updates it at the start of each L2 block, trailing Ethereum's head by a few blocks.
interface IL1Block {
    function number() external view returns (uint64);

    function timestamp() external view returns (uint64);

    function hash() external view returns (bytes32);
}
