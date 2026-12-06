// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IL1StateOracle
/// @notice Ethereum state roots, recorded on an L2 from block headers the L2 itself vouches for.
interface IL1StateOracle {
    /// @notice A recorded Ethereum block.
    struct Checkpoint {
        bytes32 stateRoot;
        uint256 timestamp;
    }

    /// @notice Ethereum block `number` was recorded.
    event Checkpointed(
        uint256 indexed number, bytes32 indexed blockHash, bytes32 stateRoot, uint256 timestamp
    );

    /// @notice The header given is not the block the L2 currently holds.
    error HeaderNotCurrent(bytes32 current, bytes32 given);

    /// @notice No checkpoint exists for Ethereum block `number`.
    error UnknownBlock(uint256 number);

    /// @notice Records the header of the Ethereum block the L2 currently holds. Anyone may call.
    /// @return number The recorded block number.
    function checkpoint(bytes calldata header) external returns (uint256 number);

    /// @notice Checks `header` against the block the L2 currently holds, without recording it.
    /// @dev For view-only callers, such as an ERC-1271 signature check.
    function readCurrent(bytes calldata header)
        external
        view
        returns (uint256 number, bytes32 stateRoot, uint256 timestamp);

    /// @notice The recorded state root and timestamp of Ethereum block `number`.
    function stateRootAt(uint256 number)
        external
        view
        returns (bytes32 stateRoot, uint256 timestamp);

    /// @notice The highest Ethereum block recorded so far.
    function latest() external view returns (uint256 number, bytes32 stateRoot, uint256 timestamp);
}
