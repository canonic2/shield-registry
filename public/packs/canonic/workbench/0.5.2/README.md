# Workbench permissions 0.5.2

To inspect a CLI screenshot, save a copy in the project:

```sh
workbench page screenshot pages/home.html --project . --size laptop --json --save
```

Open the path in `saved` under `.canonic/.handoffs/`. The `file` path can point
outside approved read folders. Baseline 0.21.31 includes the `--save` example
in file-read refusals. This grants no access to the manager’s files.

Other decisions follow [0.5.1](../0.5.1/README.md).

Regenerate with `npm run build:pack -- workbench`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-capture-guidance.test.mjs`.
