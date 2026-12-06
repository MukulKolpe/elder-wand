// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { BlockHeader } from "./BlockHeader.sol";
import { IL1Block } from "./IL1Block.sol";
import { IL1StateOracle } from "./IL1StateOracle.sol";

/// @title L1StateOracle
/// @notice Records Ethereum state roots on an OP Stack L2, with no bridge, relayer or committee.
/// @dev The L2 already holds the hash of a recent Ethereum block in the `L1Block` predeploy. A
/// header that hashes to it is that block's header, so its state root can be trusted. Anyone may
/// submit it.
contract L1StateOracle is IL1StateOracle {
    /// @notice Where `L1Block` lives on every OP Stack chain.
    address public constant L1_BLOCK_PREDEPLOY = 0x4200000000000000000000000000000000000015;

    /// @notice The contract that holds the current Ethereum block hash.
    IL1Block public immutable L1_BLOCK;

    /// @notice The highest Ethereum block recorded so far, or zero before the first checkpoint.
    uint256 public latestNumber;

    mapping(uint256 number => Checkpoint) private _checkpoints;

    /// @param l1Block Usually `L1_BLOCK_PREDEPLOY`. Tests pass a mock.
    constructor(IL1Block l1Block) {
        L1_BLOCK = l1Block;
    }

    /// @inheritdoc IL1StateOracle
    function checkpoint(bytes calldata header) external returns (uint256 number) {
        BlockHeader.Header memory h = _current(header);
        number = h.number;
        // A block is recorded once. A second call for it changes nothing.
        if (_checkpoints[number].stateRoot != bytes32(0)) return number;

        _checkpoints[number] = Checkpoint({ stateRoot: h.stateRoot, timestamp: h.timestamp });
        if (number > latestNumber) latestNumber = number;
        emit Checkpointed(number, h.hash, h.stateRoot, h.timestamp);
    }

    /// @inheritdoc IL1StateOracle
    function readCurrent(bytes calldata header)
        external
        view
        returns (uint256 number, bytes32 stateRoot, uint256 timestamp)
    {
        BlockHeader.Header memory h = _current(header);
        return (h.number, h.stateRoot, h.timestamp);
    }

    /// @inheritdoc IL1StateOracle
    function stateRootAt(uint256 number)
        external
        view
        returns (bytes32 stateRoot, uint256 timestamp)
    {
        Checkpoint storage c = _checkpoints[number];
        if (c.stateRoot == bytes32(0)) revert UnknownBlock(number);
        return (c.stateRoot, c.timestamp);
    }

    /// @inheritdoc IL1StateOracle
    function latest() external view returns (uint256 number, bytes32 stateRoot, uint256 timestamp) {
        number = latestNumber;
        Checkpoint storage c = _checkpoints[number];
        if (c.stateRoot == bytes32(0)) revert UnknownBlock(number);
        return (number, c.stateRoot, c.timestamp);
    }

    /// @dev Decodes `header` and checks it is the block `L1Block` holds right now.
    function _current(bytes calldata header) private view returns (BlockHeader.Header memory h) {
        h = BlockHeader.decode(header);
        bytes32 current = L1_BLOCK.hash();
        if (h.hash != current) revert HeaderNotCurrent(current, h.hash);
    }
}
