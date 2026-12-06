// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @dev The parts of ENSv2 on Sepolia the setup scripts use. Addresses and signatures come from
/// the verified contracts on Sepolia's Blockscout, which match commit 07e55a05 of
/// ensdomains/contracts-v2.
library EnsV2Sepolia {
    /// @dev The .eth registrar. It holds `ROLE_REGISTRAR` and `ROLE_RENEW` on the .eth registry.
    IETHRegistrar internal constant REGISTRAR =
        IETHRegistrar(0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3);
    /// @dev The .eth registry.
    address internal constant ETH_REGISTRY = 0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4;
    /// @dev Deploys registry proxies at addresses that depend only on the sender and a salt.
    IVerifiableFactory internal constant FACTORY =
        IVerifiableFactory(0xDa70306C98E97eCe36F997a21368e53298572991);
    /// @dev The `UserRegistry` implementation most subname registries use.
    address internal constant USER_REGISTRY_IMPL = 0x9BD8a88719068D09ecee662f36C0E3856708366a;
    /// @dev A mock USDC the registrar accepts. Anyone may mint it.
    IMintableToken internal constant PAYMENT_TOKEN =
        IMintableToken(0x240b0316Df57887DBBE58b586508b19e633a14aa);
}

/// @dev ENSv2 registry roles. Each admin role is its base role shifted left by 128.
library RegistryRoles {
    uint256 internal constant REGISTRAR = 1 << 0;
    uint256 internal constant SET_PARENT = 1 << 8;
    uint256 internal constant UNREGISTER = 1 << 12;
    uint256 internal constant RENEW = 1 << 16;
    uint256 internal constant SET_SUBREGISTRY = 1 << 20;
    uint256 internal constant SET_RESOLVER = 1 << 24;
    uint256 internal constant ADMIN_SHIFT = 128;
}

interface IETHRegistrar {
    function isAvailable(string calldata label) external view returns (bool);
    function getRegisterPrice(string calldata label, uint64 duration, address paymentToken)
        external
        view
        returns (uint256 base, uint256 premium);
    function makeCommitment(
        string calldata label,
        address owner,
        bytes32 secret,
        address subregistry,
        address resolver,
        uint64 duration,
        bytes32 referrer
    ) external pure returns (bytes32);
    function commitmentAt(bytes32 commitment) external view returns (uint64);
    function commit(bytes32 commitment) external;
    function register(
        string calldata label,
        address owner,
        bytes32 secret,
        address subregistry,
        address resolver,
        uint64 duration,
        address paymentToken,
        bytes32 referrer
    ) external returns (uint256 tokenId);
}

interface IVerifiableFactory {
    function deployProxy(address implementation, uint256 salt, bytes calldata data)
        external
        returns (address proxy);
    function predictProxyAddress(address deployer, uint256 salt) external view returns (address);
}

interface IUserRegistry {
    struct Grant {
        address account;
        uint256 roleBitmap;
    }

    function initialize(Grant[] calldata grants) external;
    function register(
        string calldata label,
        address owner,
        address registry,
        address resolver,
        uint256 roleBitmap,
        uint64 expiry
    ) external returns (uint256 tokenId);
    function unregister(uint256 anyId) external;
    function setParent(address parent, string calldata label) external;
    function grantRoles(uint256 anyId, uint256 roleBitmap, address account) external returns (bool);
    function revokeRoles(uint256 anyId, uint256 roleBitmap, address account) external returns (bool);
    function roles(uint256 anyId, address account) external view returns (uint256);
    function getExpiry(uint256 anyId) external view returns (uint64);
    function getResource(uint256 anyId) external view returns (uint256);
    function getSubregistry(string calldata label) external view returns (address);
    function getParent() external view returns (address parent, string memory label);
}

interface IMintableToken {
    function mint(address to, uint256 amount) external;
    function approve(address spender, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}
