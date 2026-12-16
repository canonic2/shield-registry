# canonic/gate 0.2.24

Reviewed against Gate 0.41.0. Requires Shield `>=0.82.0, <1.0.0`.

## Select a project with `-C`

Gate 0.41.0 accepts `gate -C <folder>` as the first argument, a shorthand for
`--project <folder>`. Shield decides both forms the same way:

```text
gate -C . status                    # inside the project: the operation's own decision
gate -C /work/other rebase main     # outside the approved roots: asks
```

A folder outside the approved read roots, or a protected folder such as
`.ssh`, asks. A force push to another folder is denied in Strict.

After the operation, `-C` keeps its Gate meaning: `gate commit -C HEAD`
reuses a commit message and `gate switch -C feature main` force-creates a branch.

Other decisions follow [0.2.23](../0.2.23/README.md), including the retained
compatibility names.

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-short-project.test.mjs`.
