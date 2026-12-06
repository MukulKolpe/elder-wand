// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IWandAccount
/// @notice A wallet on an L2 that obeys whoever holds the right roles on an ENSv2 name on
/// Ethereum. Granting the roles on Ethereum hands over the wallet; revoking them takes it back.
/// @dev Every action carries evidence for `IEnsRoleVerifier`: Merkle proofs of the name's roles
/// under an Ethereum state root that the L2 already knows.
interface IWandAccount {
    /// @notice The name the wallet is bound to, and what its master must hold.
    struct Binding {
        /// @dev The ENSv2 registry that holds the name on Ethereum.
        address registry;
        /// @dev The name's labelhash, token id or resource in that registry.
        uint256 labelId;
        /// @dev Every bit set here must be held by the master.
        uint256 roleBitmap;
        /// @dev The oldest Ethereum state accepted, in seconds before now.
        uint256 maxAge;
        /// @dev How far evidence may trail the oracle's newest checkpoint, in seconds. A revoked
        /// master keeps the wallet only until a later block is checkpointed and this has passed.
        uint256 maxLag;
    }

    /// @notice One call the wallet makes.
    struct Call {
        address target;
        uint256 value;
        bytes data;
    }

    /// @notice The wallet ran `callCount` calls for `master`.
    event Executed(address indexed master, uint256 callCount);

    error EmptyBinding();
    error InvalidSignature();
    error SignatureExpired(uint256 deadline);
    error CallFailed(uint256 index, bytes reason);
    /// @notice `master` does not hold the roles. `reason` is the verifier's revert data.
    error TheWandWontObey(address master, bytes reason);

    /// @notice The name this wallet obeys.
    function binding() external view returns (Binding memory);

    /// @notice The nonce the next signed execution must use.
    function nonce() external view returns (uint256);

    /// @notice ERC-1271. Returns `0x1626ba7e` if a role holder signed `hash` for this wallet.
    /// @param signature `abi.encode(address master, bytes ecdsa, bytes evidence)`, where `ecdsa`
    /// signs `messageDigest(hash)` and `evidence` is what `IEnsRoleVerifier` takes.
    function isValidSignature(bytes32 hash, bytes calldata signature) external view returns (bytes4);

    /// @notice Runs `calls` for the sender, who must hold the roles.
    /// @param evidence The sender's role proofs, as `IEnsRoleVerifier` takes them.
    function execute(Call[] calldata calls, bytes calldata evidence) external payable;

    /// @notice Runs `calls` for a role holder who signed them. Anyone may submit.
    /// @param signature `abi.encode(address master, bytes ecdsa, bytes evidence)`, where `ecdsa`
    /// signs `executionDigest(calls, nonce(), deadline)`.
    function executeWithSignature(Call[] calldata calls, uint256 deadline, bytes calldata signature)
        external;

    /// @notice The EIP-712 digest a master signs to approve `hash` through `isValidSignature`.
    function messageDigest(bytes32 hash) external view returns (bytes32);

    /// @notice The EIP-712 digest a master signs to approve `calls`.
    function executionDigest(Call[] calldata calls, uint256 nonce_, uint256 deadline)
        external
        view
        returns (bytes32);
}
