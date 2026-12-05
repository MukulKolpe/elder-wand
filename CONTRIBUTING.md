# Contributing

Thanks for taking a look. This guide covers how changes get into the repository.

## Small changes

Every commit should do one thing and stay under about 400 changed lines. Generated scaffolding,
such as `forge init` or a framework bootstrap, is the only exception and goes in its own commit.

A pull request is a short series of such commits that belong together.

## Branches

Work happens on a branch, never directly on `main`. Name the branch after the kind of change:

| Prefix | Use for |
| --- | --- |
| `feat/` | New behaviour |
| `fix/` | Bug fixes |
| `test/` | Tests only |
| `docs/` | Documentation only |
| `chore/` | Tooling, configuration, housekeeping |
| `ci/` | Workflow changes |

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/):

```
type(scope): short summary in the imperative
```

The scope is the folder the change lives in: `contracts`, `prover`, `showcase`, `frontend`, `docs`
or `github`. Leave it out for changes that span the repository.

## Before opening a pull request

Run the checks for the folder you touched. For `contracts/`:

```sh
cd contracts
forge fmt --check
forge build
forge test
```

The same checks run in CI.

## Pull requests

Fill in the template: what changed, why, and how you tested it. Link the issue if there is one.
Keep unrelated changes out, and expect review comments on anything that touches proof verification
or signature checks.

## Bugs and security

Use the issue templates for bugs and feature requests. Do not open a public issue for a
vulnerability. Follow [SECURITY.md](SECURITY.md) instead.
