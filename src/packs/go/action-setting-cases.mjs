// Independent expected decisions for Go 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

/** Retained cases, by number, that still ask. Every other one is now allowed. */
export const stillAsk = [
  0, 22, 43, 44, 46, 49, 50, 51, 52, 53, 54, 55, 56, 63, 67, 79, 81, 82, 80, 90, 97, // go
  108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 122, // gofmt keeps its own rules
  156, 158, 159, 160, 161, 134, 167, 168, 171, 178, 182, 183, 184, 185, 190, 191,
  202, 203, 204, 205, 206, 207, 208, 209, 210, // go-junit-report keeps its own rules
  237, 238, 242, 243, 247, 248, 252, 253, 257, 258, 262, 263, 267, 268, 272, 273, 277, 278, 282, 283, 287, 288, 292, 293,
  297, 298, 302, 303, // other executables
].map(number => `go-${number}-recommended`).concat('unmatched-go-mcp-recommended');

const follows = bothForms([
  ['get', 'go get example.com/acme@v1.0.0', 'package_additions'],
  ['get-tool', 'go get -tool example.com/tool@latest', 'package_additions'],
  ['get-update', 'go get -u ./...', 'package_additions'],
  ['get-directory', 'go -C . get example.com/acme', 'package_additions'],
  ['get-attached-directory', 'go -C=. get example.com/acme', 'package_additions'],
  ['install-directory', 'go -C . install example.com/tool@latest', 'tool_installs'],
  ['run-remote-directory', 'go -C . run example.com/tool@latest', 'package_execution'],
  ['install', 'go install example.com/tool@latest', 'tool_installs'],
  ['install-local', 'go install ./cmd/acme', 'tool_installs'],
  ['run-remote', 'go run example.com/tool@v1.2.3 ./...', 'package_execution'],
  ['run-remote-flag', 'go run -mod=mod example.com/tool@latest', 'package_execution'],
]);

const always = bothForms([
  ['test', 'go test ./...', 'allow'],
  ['test-run', 'go test -race -count=1 -run TestExample/case ./internal/acme', 'allow'],
  ['test-cover', 'go test -coverprofile=coverage.out ./...', 'allow'],
  ['test-cover-separate', 'go test -coverprofile coverage.out ./...', 'allow'],
  ['build', 'go build -o bin/acme ./cmd/acme', 'allow'],
  ['vet', 'go vet ./...', 'allow'],
  ['run', 'go run ./cmd/acme --verbose', 'allow'],
  ['generate', 'go generate ./...', 'allow'],
  ['mod-tidy', 'go mod tidy', 'allow'],
  ['doc', 'go doc net/http', 'allow'],
  ['env', 'go env', 'allow'],
  ['clean', 'go clean -testcache', 'allow'],
  ['future', 'go future-command --option', 'allow'],
  ['lint', 'golangci-lint run --fix ./...', 'allow'],
  ['govulncheck', 'govulncheck ./...', 'allow'],
  ['staticcheck', 'staticcheck ./...', 'allow'],
  ['gotestsum', 'gotestsum --format testname -- -race ./...', 'allow'],
  ['ginkgo', 'ginkgo -r --dry-run', 'allow'],
  ['goimports', 'goimports -w main.go', 'allow'],
  ['env-write', 'go env -w GOTOOLCHAIN=auto', 'ask'],
  ['env-unset', 'go env -u GOPROXY', 'ask'],
  ['env-write-directory', 'go -C . env -w GOTOOLCHAIN=auto', 'ask'],
  ['telemetry', 'go telemetry on', 'ask'],
  ['bug', 'go bug', 'ask'],
  ['toolexec', 'go build -toolexec=./tool ./...', 'ask'],
  ['toolexec-double', 'go build --toolexec ./tool ./...', 'ask'],
  ['exec', 'go test -exec ./runner ./...', 'ask'],
  ['vettool', 'go vet -vettool=./tool ./...', 'ask'],
  ['build-outside', 'go build -o /outside/acme ./cmd/acme', 'ask'],
  ['build-outside-attached', 'go build -o=/outside/acme ./cmd/acme', 'ask'],
  ['cover-outside', 'go test -coverprofile=/outside/coverage.out ./...', 'ask'],
  ['modfile-outside', 'go build -modfile=/outside/go.mod ./...', 'ask'],
  ['directory-outside', 'go -C /outside test ./...', 'ask'],
  ['test-outside', 'go test /outside/acme', 'ask'],
  ['get-outside', 'go get -modfile=/outside/go.mod example.com/acme', 'ask'],
  ['gotestsum-raw', 'gotestsum --raw-command -- ./scripts/test.sh', 'ask'],
  ['gotestsum-hook', 'gotestsum --post-run-command ./hook', 'ask'],
  ['ginkgo-hook', 'ginkgo --after-run-hook=./hook ./...', 'ask'],
  ['lint-outside', 'golangci-lint run --config=/outside/lint.yml', 'ask'],
  ['goimports-outside', 'goimports -w /outside/main.go', 'ask'],
]);

export const actionSettingCases = settingCases('settings', ['package_additions', 'tool_installs', 'package_execution'], {follows, always});
