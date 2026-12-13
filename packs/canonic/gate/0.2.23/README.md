# canonic/gate 0.2.23

Reviewed against Gate 0.39.0. Requires Shield `>=0.82.0, <1.0.0`.

## Inspect the main checkout from a workspace

An agent working in a Hub workspace can inspect the main checkout that the
workspace belongs to without an approval:

```text
status({ project: "/work/acme", repo: "acme" })
branch_fast_forward_preview({ project: "/work/acme", repo: "acme", branch: "main", revision: "feature" })
```

This applies to `status`, `branch_list`, `session_status`, `worktree_list`, `worktree_status`, `branch_fast_forward_preview`, `merge_preview`
and `rebase_preview`. They report repository metadata and leave refs,
the index and working files unchanged.

Shield checks Hub's workspace record and the live checkout. Name the main
checkout by its absolute path, without a symlink or `..`. Any other folder
outside the approved roots asks, and so does a main checkout Shield can't verify.

`rebase` and `merge` with `ff_only: true` can also target the verified main
checkout and keep their own decision: Allow in Loose and Recommended, Ask in
Strict. A preview gives no permission to run the change. Other tools ask when
they target it, including `diff`, which can return file contents.

Other decisions follow [0.2.22](../0.2.22/README.md), including the retained
compatibility names.

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-main-checkout.test.mjs`.
