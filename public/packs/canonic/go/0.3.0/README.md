# Go permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

`go`, `gofumpt`, `goimports`, `golangci-lint`, `govulncheck`, `staticcheck`,
`gotestsum`, `ginkgo`, `gocov`, `gocov-xml` and `gocover-cobertura` run without
asking, unless a rule below asks. 0.2.0 asked for nearly all of them:

```sh
go test -race ./...
go build -o bin/acme ./cmd/acme
go mod tidy
golangci-lint run --fix ./...
```

These run project code: tests, generators, build scripts and linter plugins.

## Settings

Each is `allow` by default; choose `ask` to review every request.

| Setting | Covers |
| --- | --- |
| `package_additions` | `go get` |
| `tool_installs` | `go install` |
| `package_execution` | `go run MODULE@VERSION` |

The Node, PHP, Python and Rust packs use the same names.

## Asks with any setting

- `go env -w` and `-u`, `go telemetry on` or `off`, and `go bug`;
- `-exec`, `-toolexec` and `-vettool`, `gotestsum --raw-command` and
  `--post-run-command`, and `ginkgo --after-run-hook`, which run other programs;
- a file outside the approved folders, or a protected one such as `.env`. An
  attached value such as `-coverprofile=/tmp/x` asks whenever it is absolute or
  starts with `~` or `..`; write `-coverprofile /tmp/x` to have the folder
  checked instead;
- an inline `GOFLAGS` or `GOENV` assignment.

`gofmt` and `go-junit-report` keep the rules of [0.2.0](../0.2.0/README.md).

Regenerate with `npm run build:pack -- go`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/go/go-action-settings.test.mjs`.
