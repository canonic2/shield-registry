// Go 0.3.0: allow the Go toolchain and its common tools by default, ask for
// named risks, and let settings decide about packages.
//
// 0.2.0 asked for nearly every command, `go test` and `go build` included. Go
// commands run project code, so one Allow per tool replaces those reviews, with
// every word and output file checked as a path. gofmt and go-junit-report
// already allowed their checked forms and are unchanged.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, executableOf, option, outsideValue, readable, regex, rule, starts, wordCheck, writable}
  from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('go', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('go', version);
export const settings = pickSettings('package_additions', 'tool_installs', 'package_execution');
export const addedCapabilities = ['negated-selectors-v1'];

const tools = ['go', 'gofumpt', 'goimports', 'golangci-lint', 'govulncheck', 'staticcheck', 'gotestsum', 'ginkgo', 'gocov',
  'gocov-xml', 'gocover-cobertura'];
const kept = ['gofmt-unclassified', 'gofmt-profile-review', 'go-junit-report-unclassified', 'junit-file-review'];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
export const removedRules = old.rules.filter(({id, decision}) => decision === 'ask' && !kept.includes(id)).map(({id}) => id);
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];

// Go accepts -name and --name, each with a separate or attached value.
const flag = (...names) => names.flatMap(name => option(`-${name}`, `--${name}`));
// Shield's option grammar cannot name Go's single-dash long options, such as
// -coverprofile. Their separate values are checked as words, and attached ones
// by the outside-value scan.
const goPaths = wordCheck({short_clusters: false, values: ['-o'], options: {'-o': writable}});

// `go -C DIR` comes before the subcommand.
const directories = [['', []], ['-in-directory', [regex('--?C'), regex('(?s).*')]], ['-in-attached-directory', [regex('(?s)--?C=.*')]]];
const remoteModule = regex(String.raw`[^-][^\s@]*\.[^\s@]*/[^\s@]*@[^\s@]+`);
const subcommands = [
  ['module-get', ['get'], words => starts(...words), {setting: 'package_additions', reason: 'Add or update dependencies.'}],
  ['program-install', ['install'], words => starts(...words), {setting: 'tool_installs', reason: 'Install a Go program for this user account.'}],
  ['run-remote', ['run'], words => contains([remoteModule], words), {setting: 'package_execution', reason: 'Download and run a Go program.'}],
  ['env-change', ['env'], words => contains(['-w', '-u', '--w', '--u'], words), {reason: 'Change the Go settings of this user account.'}],
  ['telemetry-change', ['telemetry', regex('[^-].*')], words => starts(...words), {reason: 'Change whether Go sends telemetry.'}],
  ['bug-report', ['bug'], words => starts(...words), {reason: 'Open a public bug report with details of this machine.'}],
];

function newRules() {
  const go = executableOf(old.rules, 'go-unclassified');
  const tool = name => executableOf(old.rules, `${name}-unclassified`);
  const allow = (name, check) => rule(`${name}-default`, tool(name), {kind: 'any'},
    {decision: 'allow', reason: 'Run Go tooling in the project. Rules for known risks ask first.', ...check});
  return [
    ...tools.map(name => allow(name, name === 'go' ? goPaths
      : wordCheck({short_clusters: false, words: ['gofumpt', 'goimports'].includes(name) ? writable : readable}))),
    ...tools.map(name => rule(`${name}-outside-value`, tool(name), contains([outsideValue]),
      {reason: 'Review an option value outside the project. Use a project-relative path.'})),
    ...subcommands.flatMap(([id, words, args, detail]) => directories.map(([suffix, before]) =>
      rule(`go-${id}${suffix}`, go, args([...before, ...words]), detail))),
    rule('go-run-with', go, contains(flag('exec', 'toolexec', 'vettool')), {reason: 'Run another program in place of a Go tool or test.'}),
    rule('gotestsum-command', tool('gotestsum'), contains([...option('--raw-command', '--post-run-command')]),
      {reason: 'Run a command other than go test.'}),
    rule('ginkgo-hook', tool('ginkgo'), contains([...flag('after-run-hook', 'afterSuiteHook')]), {reason: 'Run a command after the tests.'}),
  ];
}
export const addedRules = newRules().map(({id}) => id);
// GOFLAGS can add -toolexec to any command, and GOENV selects a file that sets it.
export const packFields = {code_variables: [
  {name: 'GOFLAGS', reason: 'Adds options to every Go command, including ones that run other programs.'},
  {name: 'GOENV', reason: 'Selects another file of Go settings.'},
]};

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  Object.assign(pack, structuredClone(packFields));
  pack.settings = structuredClone(settings);
  pack.capabilities.push('settings-v1', 'code-variables-v1');
  pack.rules = [...pack.rules.filter(({id}) => !removedRules.includes(id)), ...newRules()];
  return pack;
}

/** The command index with the new rules in place of the removed ones. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const names = [...tools].sort((a, b) => b.length - a.length);
  for (const command of index.commands) {
    command.rule_ids = command.rule_ids.filter(id => !removedRules.includes(id));
    command.rule_ids.push(...addedRules.filter(id => names.find(name => id.startsWith(`${name}-`)) === command.name));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const nowAllowed = askedExcept(await caseDocuments(previous), stillAsk);
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Go permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

\`go\`, \`gofumpt\`, \`goimports\`, \`golangci-lint\`, \`govulncheck\`, \`staticcheck\`,
\`gotestsum\`, \`ginkgo\`, \`gocov\`, \`gocov-xml\` and \`gocover-cobertura\` run without
asking, unless a rule below asks. 0.2.0 asked for nearly all of them:

\`\`\`sh
go test -race ./...
go build -o bin/acme ./cmd/acme
go mod tidy
golangci-lint run --fix ./...
\`\`\`

These run project code: tests, generators, build scripts and linter plugins.

## Settings

Each is \`allow\` by default; choose \`ask\` to review every request.

| Setting | Covers |
| --- | --- |
| \`package_additions\` | \`go get\` |
| \`tool_installs\` | \`go install\` |
| \`package_execution\` | \`go run MODULE@VERSION\` |

The Node, PHP, Python and Rust packs use the same names.

## Asks with any setting

- \`go env -w\` and \`-u\`, \`go telemetry on\` or \`off\`, and \`go bug\`;
- \`-exec\`, \`-toolexec\` and \`-vettool\`, \`gotestsum --raw-command\` and
  \`--post-run-command\`, and \`ginkgo --after-run-hook\`, which run other programs;
- a file outside the approved folders, or a protected one such as \`.env\`. An
  attached value such as \`-coverprofile=/tmp/x\` asks whenever it is absolute or
  starts with \`~\` or \`..\`; write \`-coverprofile /tmp/x\` to have the folder
  checked instead;
- an inline \`GOFLAGS\` or \`GOENV\` assignment.

\`gofmt\` and \`go-junit-report\` keep the rules of [0.2.0](../0.2.0/README.md).

Regenerate with \`npm run build:pack -- go\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/go/go-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
