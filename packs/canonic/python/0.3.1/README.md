# Python permissions 0.3.1

`python -m basedpyright` is allowed on the same terms as `python -m pyright`
and the `basedpyright` command, including through `.venv/bin/python` and
`venv/bin/python`.

```sh
.venv/bin/python -m basedpyright src
python3 -m basedpyright --project pyproject.toml src
```

Files outside the approved write folders, protected files such as `.env`,
unlisted modules and inline code still ask.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- python`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/python/python-basedpyright-module.test.mjs`.
