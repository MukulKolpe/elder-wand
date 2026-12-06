// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IEnsRoleVerifier } from "../ens/IEnsRoleVerifier.sol";
import { IWandAccount } from "./IWandAccount.sol";
import { SignatureRecovery } from "./SignatureRecovery.sol";

/// @title WandAccount
/// @notice A wallet bound to an ENSv2 name. Whoever holds the bound roles on Ethereum is its
/// master, on every L2 the wallet is deployed to. The wallet keeps no list of owners.
/// @dev Roles are granted to addresses on Ethereum and checked against the same address here.
/// Grant them to keys, or to contracts that have the same code at the same address on the L2.
contract WandAccount is IWandAccount {
    bytes4 internal constant ERC1271_MAGIC = 0x1626ba7e;
    bytes4 internal constant ERC1271_INVALID = 0xffffffff;

    bytes32 internal constant DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    bytes32 internal constant NAME_HASH = keccak256("Elder Wand");
    bytes32 internal constant VERSION_HASH = keccak256("1");

    /// @notice EIP-712 type of a hash approved through `isValidSignature`.
    bytes32 public constant WAND_MESSAGE_TYPEHASH = keccak256("WandMessage(bytes32 hash)");
    /// @notice EIP-712 type of one call.
    bytes32 public constant CALL_TYPEHASH =
        keccak256("Call(address target,uint256 value,bytes data)");
    /// @notice EIP-712 type of a signed execution.
    bytes32 public constant EXECUTE_TYPEHASH = keccak256(
        "Execute(Call[] calls,uint256 nonce,uint256 deadline)Call(address target,uint256 value,bytes data)"
    );

    /// @notice Checks role proofs against Ethereum state.
    IEnsRoleVerifier public immutable VERIFIER;

    address internal immutable REGISTRY;
    uint256 internal immutable LABEL_ID;
    uint256 internal immutable ROLE_BITMAP;
    uint256 internal immutable MAX_AGE;
    uint256 internal immutable MAX_LAG;

    /// @inheritdoc IWandAccount
    uint256 public nonce;

    constructor(IEnsRoleVerifier verifier, Binding memory b) {
        if (address(verifier) == address(0) || b.registry == address(0) || b.roleBitmap == 0) {
            revert EmptyBinding();
        }
        VERIFIER = verifier;
        REGISTRY = b.registry;
        LABEL_ID = b.labelId;
        ROLE_BITMAP = b.roleBitmap;
        MAX_AGE = b.maxAge;
        MAX_LAG = b.maxLag;
    }

    receive() external payable { }

    /// @inheritdoc IWandAccount
    function binding() external view returns (Binding memory) {
        return Binding({
            registry: REGISTRY,
            labelId: LABEL_ID,
            roleBitmap: ROLE_BITMAP,
            maxAge: MAX_AGE,
            maxLag: MAX_LAG
        });
    }

    /// @inheritdoc IWandAccount
    function isValidSignature(bytes32 hash, bytes calldata signature)
        external
        view
        returns (bytes4)
    {
        (address master, bytes memory ecdsa, bytes memory evidence) =
            abi.decode(signature, (address, bytes, bytes));
        if (!_signedBy(master, messageDigest(hash), ecdsa)) return ERC1271_INVALID;
        if (!VERIFIER.hasRoles(_query(master), evidence)) return ERC1271_INVALID;
        return ERC1271_MAGIC;
    }

    /// @inheritdoc IWandAccount
    function execute(Call[] calldata calls, bytes calldata evidence) external payable {
        _obey(msg.sender, evidence);
        _run(msg.sender, calls);
    }

    /// @inheritdoc IWandAccount
    function executeWithSignature(Call[] calldata calls, uint256 deadline, bytes calldata signature)
        external
    {
        if (block.timestamp > deadline) revert SignatureExpired(deadline);
        (address master, bytes memory ecdsa, bytes memory evidence) =
            abi.decode(signature, (address, bytes, bytes));

        uint256 current = nonce;
        if (!_signedBy(master, executionDigest(calls, current, deadline), ecdsa)) {
            revert InvalidSignature();
        }
        _obey(master, evidence);
        nonce = current + 1;
        _run(master, calls);
    }

    /// @notice Accepts ERC-721 tokens sent with `safeTransferFrom`, such as an ERC-8004 identity.
    function onERC721Received(address, address, uint256, bytes calldata)
        external
        pure
        returns (bytes4)
    {
        return this.onERC721Received.selector;
    }

    /// @inheritdoc IWandAccount
    function messageDigest(bytes32 hash) public view returns (bytes32) {
        return _typedDigest(keccak256(abi.encode(WAND_MESSAGE_TYPEHASH, hash)));
    }

    /// @inheritdoc IWandAccount
    function executionDigest(Call[] calldata calls, uint256 nonce_, uint256 deadline)
        public
        view
        returns (bytes32)
    {
        bytes32[] memory callHashes = new bytes32[](calls.length);
        for (uint256 i; i < calls.length; ++i) {
            callHashes[i] = keccak256(
                abi.encode(CALL_TYPEHASH, calls[i].target, calls[i].value, keccak256(calls[i].data))
            );
        }
        return _typedDigest(
            keccak256(
                abi.encode(
                    EXECUTE_TYPEHASH, keccak256(abi.encodePacked(callHashes)), nonce_, deadline
                )
            )
        );
    }

    // forge-lint: disable-next-item(asm-keccak256)
    /// @notice The EIP-712 domain separator: this wallet on this chain.
    function domainSeparator() public view returns (bytes32) {
        return keccak256(
            abi.encode(DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, block.chainid, address(this))
        );
    }

    /// @notice EIP-5267, so signing tools can find the domain.
    function eip712Domain()
        external
        view
        returns (
            bytes1 fields,
            string memory name,
            string memory version,
            uint256 chainId,
            address verifyingContract,
            bytes32 salt,
            uint256[] memory extensions
        )
    {
        return (hex"0f", "Elder Wand", "1", block.chainid, address(this), bytes32(0), extensions);
    }

    /// @dev Reverts with `TheWandWontObey` unless `master` holds the bound roles.
    function _obey(address master, bytes memory evidence) private view {
        try VERIFIER.verify(_query(master), evidence) returns (uint256) { }
        catch (bytes memory reason) {
            revert TheWandWontObey(master, reason);
        }
    }

    function _run(address master, Call[] calldata calls) private {
        for (uint256 i; i < calls.length; ++i) {
            (bool ok, bytes memory reason) =
                calls[i].target.call{ value: calls[i].value }(calls[i].data);
            if (!ok) revert CallFailed(i, reason);
        }
        emit Executed(master, calls.length);
    }

    function _signedBy(address master, bytes32 digest, bytes memory ecdsa)
        private
        pure
        returns (bool)
    {
        return master != address(0) && SignatureRecovery.recover(digest, ecdsa) == master;
    }

    function _query(address master) private view returns (IEnsRoleVerifier.Query memory) {
        return IEnsRoleVerifier.Query({
            registry: REGISTRY,
            labelId: LABEL_ID,
            account: master,
            roleBitmap: ROLE_BITMAP,
            maxAge: MAX_AGE,
            maxLag: MAX_LAG
        });
    }

    function _typedDigest(bytes32 structHash) private view returns (bytes32) {
        // forge-lint: disable-next-line(asm-keccak256)
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }
}
