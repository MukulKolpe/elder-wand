import { parseAbi } from "viem";

/** The OP Stack predeploy that holds the Ethereum block an L2 currently sees. */
export const l1BlockAbi = parseAbi([
  "function number() view returns (uint64)",
  "function timestamp() view returns (uint64)",
  "function hash() view returns (bytes32)",
]);

/** Errors from the proof libraries, which any check may revert with. */
const proofErrors = [
  "error EmptyProof()",
  "error MissingNode(uint256 index)",
  "error BadNodeHash(uint256 index)",
  "error BadNode()",
  "error UnusedNodes(uint256 used, uint256 given)",
  "error RegistryNotFound(address registry)",
  "error TooFewFields(uint256 count)",
] as const;

/** `L1StateOracle`. */
export const oracleAbi = parseAbi([
  "function checkpoint(bytes header) returns (uint256 number)",
  "function readCurrent(bytes header) view returns (uint256 number, bytes32 stateRoot, uint256 timestamp)",
  "function stateRootAt(uint256 number) view returns (bytes32 stateRoot, uint256 timestamp)",
  "function latest() view returns (uint256 number, bytes32 stateRoot, uint256 timestamp)",
  "event Checkpointed(uint256 indexed number, bytes32 indexed blockHash, bytes32 stateRoot, uint256 timestamp)",
  "error HeaderNotCurrent(bytes32 current, bytes32 given)",
  "error UnknownBlock(uint256 number)",
  ...proofErrors,
]);

/** `WandAccount`: the parts a signer, a payer and a relayer use. */
export const wandAccountAbi = parseAbi([
  "struct Call { address target; uint256 value; bytes data; }",
  "function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)",
  "function executeWithSignature(Call[] calls, uint256 deadline, bytes signature)",
  "function messageDigest(bytes32 hash) view returns (bytes32)",
  "function executionDigest(Call[] calls, uint256 nonce, uint256 deadline) view returns (bytes32)",
  "function nonce() view returns (uint256)",
  "event Executed(address indexed master, uint256 callCount)",
  "error InvalidSignature()",
  "error SignatureExpired(uint256 deadline)",
  "error CallFailed(uint256 index, bytes reason)",
  "error TheWandWontObey(address master, bytes reason)",
]);

/** `EnsRoleVerifier`. Includes the oracle's errors, which `verify` passes through. */
export const verifierAbi = parseAbi([
  "struct Query { address registry; uint256 labelId; address account; uint256 roleBitmap; uint256 maxAge; uint256 maxLag; }",
  "function verify(Query query, bytes evidence) view returns (uint256 roles)",
  "function hasRoles(Query query, bytes evidence) view returns (bool)",
  "function cacheStorageRoot(address registry, uint256 l1Block, bytes[] accountProof) returns (bytes32 storageRoot)",
  "function storageRootAt(address registry, uint256 l1Block) view returns (bytes32)",
  "event StorageRootCached(address indexed registry, uint256 indexed l1Block, bytes32 storageRoot)",
  "error EmptyRoleQuery()",
  "error StaleState(uint256 l1Timestamp, uint256 maxAge)",
  "error SupersededState(uint256 l1Timestamp, uint256 newestTimestamp, uint256 maxLag)",
  "error NameExpired(uint64 expiry)",
  "error MissingRoles(uint256 held, uint256 wanted)",
  "error StorageRootNotCached(address registry, uint256 l1Block)",
  "error HeaderNotCurrent(bytes32 current, bytes32 given)",
  "error UnknownBlock(uint256 number)",
  ...proofErrors,
]);
