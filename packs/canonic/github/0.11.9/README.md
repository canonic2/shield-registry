# canonic/github 0.11.9

Requires Shield `>=0.66.0, <1.0.0`.

Adds [actionlint](https://github.com/rhysd/actionlint) (reviewed against 1.7.12),
the GitHub Actions workflow linter. These rules apply whether or not a
repository is configured.

| Invocation | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| `actionlint -version`, `-h`, `-help` | Allow | Allow | Allow |
| `actionlint` or `actionlint FILE...` from an approved folder | Allow | Allow | Ask |
| `actionlint -` (workflow on standard input) | Allow | Allow | Ask |
| `-shellcheck=PATH` or `-pyflakes=PATH` naming another program | Ask | Ask | Ask |
| `actionlint -init-config` | Ask | Ask | Ask |
| Other options or spellings | Ask | Ask | Ask |

Lint forms accept `-color`, `-no-color`, `-oneline`, `-verbose` and
`-debug`; `-format`, `-ignore` and `-stdin-filename` with an attached
(`-format='{{json .}}'`) or separate value; and `-config-file PATH` with a
separate value. File operands and separate option values are checked as paths:
they must resolve inside approved readable folders, outside protected project
state, or the request asks. Without operands, actionlint lints the nearest
`.github/workflows` folder. With `-`, use attached values only.

By default actionlint runs `shellcheck` and `pyflakes` from `PATH` on
`run:` scripts. `-shellcheck=` and `-pyflakes=` turn them off, and
`-shellcheck=shellcheck` and `-pyflakes=pyflakes` keep the default. Any other
value runs that program, so it asks, as do the separate-value spellings of these
two options. `-init-config` asks because actionlint writes into the nearest
project it finds, which can be above the working folder.

Use single-dash option names. Go's `--name`, `-flag=false` and
`-config-file=PATH` spellings ask.

## Completed job logs

GitHub CLI refuses to print a response that contains terminal escape
sequences, even when the output goes to a file or pipe. Most CI job logs
contain color codes, so the plain GET described in 0.11.7 usually fails with
`pass --allow-escape-sequences to output it anyway`.

With a configured repository, this reads one job's log as soon as that job
completes, while other jobs in the run are still going:

```sh
gh api repos/acme/app/actions/jobs/456/logs --allow-escape-sequences
```

Loose and Recommended allow it; Strict asks. The repository must be listed and
the job ID numeric. `-X GET`, `--method GET` and `--hostname github.com` are
the only other options. Request fields, `--input`, headers, pagination, other
endpoints and other repositories keep their existing decisions, and
`--allow-escape-sequences` elsewhere still asks.

The output contains the log's raw control sequences. To keep plain text, strip
them before reading, for example by piping through
`sed 's/\x1b\[[0-9;]*[A-Za-z]//g'`. `gh run view RUN --job JOB --log` waits
until the whole run completes.

See [0.11.7](../0.11.7/README.md) for GitHub CLI and MCP permissions.

Generate with `node scripts/build-github-actionlint.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/github-actionlint.test.mjs`.
