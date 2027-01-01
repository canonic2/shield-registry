# Python permissions 0.3.2

Requires Shield `>=0.98.0, <1.0.0`.

## Inline Python code (`inline_code`)

Adds the `inline_code` setting (`allow` by default; choose `ask` to review),
shared with the Node, PHP, Bun and Baseline packs:

- With `allow`, directly supplied literal inline Python (`python -c CODE`,
  `python3 -c CODE`, `.venv/bin/python -c CODE`, with optional harmless
  interpreter flags such as `-u`, `-B`, `-I`, `-S`, `-E`, `-s`, `-O`, `-q`,
  `-v`, `-b`, `-d`, `-P`) runs from an approved write folder with
  `trust_inline_code: true`.
- With either value, opaque shell substitutions (`python3 -c "$(...)"`), piped
  code (`curl ... | python3 -`), standard input (`python3 -`, interactive
  `python3`), startup environment overrides (`PYTHONPATH`, `PYTHONHOME`,
  `PYTHONSTARTUP`, `PYTHONINSPECT`), unlisted flags and running outside
  approved write folders continue to ask or be refused.

## Leading interpreter flags before `-m`

`python-module-flag-1` through `python-module-flag-3` allow up to three harmless
interpreter flags (`-B`, `-u`, `-I`, `-E`, `-s`, `-O`, `-OO`, and two-flag
clusters such as `-Bu`) before `-m <listed-module>` with the same `cwd`,
`trust_execution: true`, and `argument_paths` protections as `python-module`:

```sh
python3 -B -m unittest discover -s tests -p test_example.py
python3 -u -m pytest tests/
python3 -B -u -m compileall src
```

All `pip` ask guards (`package_additions`, alternate index/VCS/system installs,
and `pip config set/unset/edit`) apply identically when leading flags precede
`-m pip`. Unlisted flags (`-W`, `-X`), unlisted modules (`http.server`), and
outside or protected paths continue to ask.

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with `npm run build:pack -- python`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/python/python-inline-code.test.mjs`.
