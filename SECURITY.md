# Security policy

## Status

Elder Wand is hackathon software. It has not been audited, and it is deployed on testnets only.
Do not use it to hold funds you cannot afford to lose.

## What matters most

The contracts decide whether a wallet obeys a signer, so these parts deserve the closest look:

- RLP decoding and Merkle-Patricia proof verification
- Recording Ethereum's state root on an L2
- Reading ENSv2 role and expiry state from a proof
- Signature validation in the wallet
- The freshness window that bounds how stale a proof may be

## Known limits

- A revoked role keeps working until the freshness window has passed.
- Proofs depend on the storage layout of the deployed ENSv2 contracts. A contract upgrade that
  changes the layout needs a matching update here.
- Only chains that expose the Ethereum block hash on-chain are supported.

## Reporting a vulnerability

Please report privately through GitHub: open the repository's **Security** tab and choose
**Report a vulnerability**. Include what you found, how to reproduce it, and the impact you expect.

Do not open a public issue or pull request for a vulnerability.

You can expect a first reply within a few days. Once a fix is ready the report is credited in the
release notes, unless you ask to stay anonymous.
