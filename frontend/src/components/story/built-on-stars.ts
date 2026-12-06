/** One technology: where it sits on the star map, what it is, and what Elder Wand does with it. */
export type Star = {
  id: string;
  name: string;
  group: "On Ethereum" | "On each L2" | "Off chain";
  x: number;
  y: number;
  what: string;
  how: string;
  href: string;
};

export const STARS: Star[] = [
  {
    id: "ensv2",
    name: "ENSv2",
    group: "On Ethereum",
    x: 12,
    y: 26,
    what: "The next ENS: a registry for every name, and permissions on every name as roles that its owner grants and revokes.",
    how: "The wand is the SET_RESOLVER role on agent.elderwand.eth in a PermissionedRegistry. The key's role slot and the name's expiry slot are what every proof reads.",
    href: "https://docs.ens.domains",
  },
  {
    id: "mpt",
    name: "Storage proofs",
    group: "On Ethereum",
    x: 24,
    y: 58,
    what: "Ethereum's state is a Merkle-Patricia trie. eth_getProof (EIP-1186) returns the nodes from a block's state root to any account and storage slot.",
    how: "The prover fetches an account proof to the registry and storage proofs to the role and expiry slots. The verifier walks them on chain, in Solidity.",
    href: "https://eips.ethereum.org/EIPS/eip-1186",
  },
  {
    id: "rlp",
    name: "Block headers",
    group: "On Ethereum",
    x: 9,
    y: 80,
    what: "A block header is an RLP list. Its keccak hash is the block hash, and its fourth field is the state root.",
    how: "The oracle decodes the header it is shown, hashes it, and keeps the state root and time only if the hash matches L1Block's.",
    href: "https://ethereum.org/en/developers/docs/data-structures-and-encoding/rlp/",
  },
  {
    id: "l1block",
    name: "OP Stack L1Block",
    group: "On each L2",
    x: 44,
    y: 18,
    what: "A system contract at 0x4200…0015 that every OP Stack chain updates with the newest Ethereum block it has taken in.",
    how: "The one link between Ethereum and the L2 that Elder Wand relies on, and it is not a bridge: a hash the L2 keeps anyway to build its blocks.",
    href: "https://specs.optimism.io/protocol/predeploys.html#l1block",
  },
  {
    id: "contracts",
    name: "Elder Wand contracts",
    group: "On each L2",
    x: 54,
    y: 46,
    what: "L1StateOracle, EnsRoleVerifier, WandAccount and WandFactory, written and tested with Foundry: 190 tests.",
    how: "Deployed at the same addresses on Base Sepolia and OP Sepolia. A check costs about 270k gas with the registry's root cached, a checkpoint about 116k.",
    href: "https://github.com/MukulKolpe/elder-wand/tree/main/contracts",
  },
  {
    id: "erc1271",
    name: "ERC-1271",
    group: "On each L2",
    x: 40,
    y: 74,
    what: "How a contract says a signature is its own: isValidSignature returns the magic value 0x1626ba7e.",
    how: "The wallet returns it only if the master signed and the attached proof shows the master holds the wand on Ethereum.",
    href: "https://eips.ethereum.org/EIPS/eip-1271",
  },
  {
    id: "create2",
    name: "CREATE2",
    group: "On each L2",
    x: 62,
    y: 84,
    what: "Deployment to an address fixed in advance by the deployer, a salt and the code.",
    how: "Every contract, and every wallet a name commands, has one address on every L2.",
    href: "https://eips.ethereum.org/EIPS/eip-1014",
  },
  {
    id: "x402",
    name: "x402",
    group: "Off chain",
    x: 80,
    y: 22,
    what: "HTTP 402 Payment Required, put to work: an API names a price, the client answers with a signed payment, a facilitator settles it.",
    how: "The agent paid real x402 APIs from its wallet, with the stock client and the public facilitator, until the wand was revoked.",
    href: "https://www.x402.org",
  },
  {
    id: "eip3009",
    name: "EIP-712 · EIP-3009",
    group: "Off chain",
    x: 91,
    y: 48,
    what: "Typed data signatures, and USDC's transferWithAuthorization, which moves tokens on a signature alone.",
    how: "x402 signs a transfer authorization. USDC checks a contract wallet's signature through ERC-1271, so the proof rides inside it.",
    href: "https://eips.ethereum.org/EIPS/eip-3009",
  },
  {
    id: "viem",
    name: "viem prover",
    group: "Off chain",
    x: 75,
    y: 62,
    what: "A TypeScript library for Ethereum, and Elder Wand's prover built on it.",
    how: "It fetches proofs, encodes headers and evidence, runs the keeper, and signs as the wallet. This site reads all three chains with it.",
    href: "https://viem.sh",
  },
  {
    id: "next",
    name: "This site",
    group: "Off chain",
    x: 88,
    y: 84,
    what: "Next.js, React, Tailwind and shadcn, with every picture drawn in SVG, canvas and CSS.",
    how: "Its API route builds fresh proofs and asks both verifiers, so the watch page shows the same check a wallet makes.",
    href: "https://nextjs.org",
  },
];

/** Lines between stars: solid within a group, dashed where one group hands to another. */
export const LINKS: [from: string, to: string, across: boolean][] = [
  ["ensv2", "mpt", false],
  ["mpt", "rlp", false],
  ["l1block", "contracts", false],
  ["contracts", "erc1271", false],
  ["contracts", "create2", false],
  ["x402", "eip3009", false],
  ["x402", "viem", false],
  ["viem", "next", false],
  ["rlp", "l1block", true],
  ["mpt", "contracts", true],
  ["erc1271", "eip3009", true],
  ["viem", "contracts", true],
];
