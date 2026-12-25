# Python permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

Python's package managers, test runners, type checkers and linters run without
asking, unless a rule below asks. 0.2.0 asked for nearly all of them:

```sh
python3 scripts/check.py --verbose
python3 -m pytest -q
uv sync && uv run pytest
pip install -r requirements.txt
mypy --strict src
```

The tools also run from the project's `.venv/bin` or `venv/bin`. These run
project code: tests, plugins, build backends and hooks.

`python` runs scripts in the approved write folders, and these modules with
`-m`: `pytest`, `unittest`, `doctest`, `venv`, `json.tool`, `compileall`, `py_compile`, `mypy`, `ruff`, `black`, `isort`, `flake8`, `pylint`, `ty`, `coverage`, `build`, `tox`, `nox`, `pyright`, `bandit`, `pre_commit`, `pip`.

## Settings

Each is `allow` by default; choose `ask` to review every request.

| Setting | Covers |
| --- | --- |
| `package_additions` | `pip install PACKAGE`, `python -m pip install`, `uv add`, `uv pip install`, `poetry add`, `pipenv install PACKAGE`, `pipenv upgrade PACKAGE` |
| `tool_installs` | `uv tool install`, `pipx install` and similar, and installing Python versions |
| `package_execution` | `uvx`, `uv tool run`, `uv run --with`, `pipx run` |
| `package_publishing` | `uv publish`, `poetry publish`, `hatch publish` |

The Go, Node, PHP and Rust packs use the same names. Installing from a
requirements file or a lockfile, `pip install -e .` and publishing with
`--dry-run` never ask because of a setting.

## Asks with any setting

- Python code on the command line (`-c`), from standard input or in an
  interactive session, interpreter options before a script, and other modules
  such as `http.server`;
- `run` with a shell, `-c`, `curl` or a URL, through uv, Poetry, Pipenv, Hatch
  or `tox exec`,
  and `watchfiles`, which runs any command;
- packages from a URL or another index, and `--system` or
  `--break-system-packages`;
- registry credentials, on the command line or stored;
- user-wide settings: `pip config set`, `poetry config`, `poetry self`,
  `uv self update`, `pipx ensurepath` and `hatch config set`;
- a file outside the approved folders, or a protected one such as `.env`. An
  attached value such as `--config=/x` asks when it is absolute or starts with
  `~` or `..`.

Black and Ruff keep their path rules from [0.2.0](../0.2.0/README.md).

Regenerate with `npm run build:pack -- python`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/python/python-action-settings.test.mjs`.
