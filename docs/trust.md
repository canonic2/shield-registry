# Trust and versioning

## Optional second catalog signature

Use Node 24.6 or later with ML-DSA-65 support. Keep its signing key outside
the checkout and review the corresponding public SPKI PEM independently.
On a clean, verified publication, run
`node scripts/registry-release.mjs enroll-ml-dsa . PRIVATE_KEY PUBLIC_PEM`.
This adds `keys/main.ml-dsa-65.pub` and `public/catalog.ml-dsa-65.sig`.
Review both files together. The printed public SPKI hex is the pin for
clients. Distribute it independently of the catalog after deployment.
Commit and review both enrollment files in one pull request before the next
pack release. The ordinary release command excludes key changes. If enrollment
is interrupted, restore the clean reviewed publication before retrying.
The pin is singular. Replacing it requires a coordinated client rollout.

For a 1Password Document, set `CANONIC_CATALOG_ML_DSA_PRIVATE_KEY_REF`
to `op://Vault/item-id/catalog.pem` and optionally set
`CANONIC_ML_DSA_OP_ACCOUNT`. Copy `.env.example` to `.env` at the repository
root and set both there. Git ignores `.env` and `npm run release` loads it. It
holds references and paths only, never key material. Other commands load it with
Node's `--env-file`. For example, enroll with
`node --env-file=.env scripts/registry-release.mjs enroll-ml-dsa . PUBLIC_PEM`.
For subsequent releases use
`npm run release -- canonic/PACK@VERSION`.
The signer uses `op read` in memory only when the reviewed pin is present.

The new file contains a lowercase hexadecimal ML-DSA-65 signature of the
same exact bytes as `catalog.sig`. The original Ed25519 signature stays in
place. After enrollment, configure the reference or pass `--ml-dsa-key PATH`
on each signing release. Supplying both is an error.
Publication checks require both files and the live check compares both
signatures with the reviewed publication. Keep the old signing keys available
until replacement pins have been distributed and recovery tested.

Run `node test-support/catalog-vector.mjs` to produce a disposable public test
vector. It never writes the private key.

A permission pack is a reviewed policy for a tool. Installing it gives Shield
rules for deciding which operations can proceed, need approval, or are denied.
The registry distributes those rules; the Shield client and agent integration
enforce them.

## What a signature establishes

The main registry's signing root is pinned in Shield. Its Ed25519 signature
authenticates the exact catalog bytes. Each catalog entry identifies a pack by
publisher/name, version, artifact path and SHA-256 digest.

Before acquisition, Shield checks the signing root, signature, expiry, sequence,
artifact digest and release identity. Retained checkpoints detect catalog
rollback and changed bytes under an installed release. A key published beside a
catalog is verification material, not a replacement for the client's trusted root.

The public artifacts are available for inspection:

| Artifact | Purpose |
| --- | --- |
| [catalog.json](https://canonic2.github.io/shield-registry/catalog.json) | Release identities, versions, paths, digests, sequence and expiry |
| [catalog.sig](https://canonic2.github.io/shield-registry/catalog.sig) | Ed25519 signature of the exact catalog bytes |
| [catalog-key.pub](https://canonic2.github.io/shield-registry/catalog-key.pub) | Public verification key |
| [Versioned pack directories](../packs/canonic/) | Policy, expected cases, coverage guides, inventories and licenses |

Signing establishes authenticity and integrity. Review a pack's coverage and
permissions for your project; a signature does not establish that every permitted
command is appropriate in your environment.

## Decisions and host enforcement

Each rule in a pack has one decision: Allow, Ask or Deny. Settings adapt a
pack to a project, such as its package manager or trusted repositories. The
decisions depend on the tool and operation, so use the pack's versioned guide
rather than assuming two packs treat similar operations alike.

Packs declare required Shield versions and capabilities. Unsupported capabilities
are refused rather than silently ignored. Installed packs can also interact with
project rules and other packs. An Ask decision follows the host's configured
approval or fallback path; it does not guarantee a prompt.

A pack does not install the tool or interception integration. Tool configuration,
environment, hooks and executable identity still require host enforcement.

## Pinning and updates

An unversioned addition selects the latest stable release. Use an exact reference
to pin a release, for example `main/git@0.8.0`. Published policy and companion
assets are immutable; corrections are published under a new version.

Catalog publication does not rewrite a consuming project's permissions. Review
an update explicitly. An older pinned version retains its older behavior,
including any limits later addressed in a new release. See
[discovery and updates](command-discovery.md).

Installed verified bytes remain available for offline evaluation. An expired
catalog blocks new acquisition; it does not erase installed policy. Signature,
digest or rollback failures should be investigated rather than bypassed.

For a suspected bypass or tampering issue, follow the
[security reporting guide](../SECURITY.md). Maintainers can inspect a local signed
publication with `node scripts/registry-release.mjs check public`.
