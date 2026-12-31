// Workbench 0.5.3 covers Workbench 0.32.0:
// - `workbench update` asks before downloading and replacing the installed
//   executable, while `--check`, `--help` and `-h` stay Allow.
// - `workbench manager run --private` (stdin JSON requests, replacing `host`)
//   and hidden `workbench mcp __worker` ask unless asking for help.
// - Standalone CLI installer paths on macOS, Linux and Windows match the
//   Workbench launcher regex alongside VS Code extension and ~/.local/bin paths.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cliValues} from './policy.mjs';
import {selfUpdateCases} from './self-update-cases.mjs';

export const previous = packDirectory('workbench', '0.5.2');
export const version = '0.5.3';
export const directory = packDirectory('workbench', version);

const home = '[A-Za-z0-9_][A-Za-z0-9_. -]*';
const unixHome = `/(?:Users|home)/${home}`;
const windowsHome = String.raw`[A-Za-z]:[\\/]Users[\\/]${home}`;
const semver = String.raw`[0-9]+\.[0-9]+\.[0-9]+`;
const extension = String.raw`canonic\.canonic-workbench-${semver}`;
const unixTarget = '(?:darwin|linux)-(?:arm64|x64)';
const windowsTarget = 'win32-(?:arm64|x64)';
const unixStandaloneTarget = '(?:aarch64|x86_64)-(?:apple-darwin|unknown-linux-gnu)';
const windowsStandaloneTarget = '(?:aarch64|x86_64)-pc-windows-msvc';

export const launcher = `^(?:${[
  String.raw`workbench(?:\.(?:cmd|exe))?`,
  '/(?:usr/bin|usr/local/bin|opt/homebrew/bin)/workbench',
  String.raw`${unixHome}/\.local/bin/workbench`,
  String.raw`${unixHome}/\.local/share/workbench/releases/workbench-${semver}-${unixStandaloneTarget}/bin/workbench`,
  String.raw`${unixHome}/\.vscode/extensions/${extension}(?:-${unixTarget})?/server/bin/${unixTarget}/workbench`,
  String.raw`${windowsHome}[\\/]\.local[\\/]bin[\\/]workbench\.cmd`,
  String.raw`${windowsHome}[\\/]AppData[\\/]Local[\\/]Canonic[\\/]Workbench[\\/]releases[\\/]workbench-${semver}-${windowsStandaloneTarget}[\\/]bin[\\/]workbench\.exe`,
  String.raw`${windowsHome}[\\/]\.vscode[\\/]extensions[\\/]${extension}(?:-${windowsTarget})?[\\/]server[\\/]bin[\\/]${windowsTarget}[\\/]workbench\.exe`,
].join('|')})$`;

export const addedPreconditions = ['cli-update', 'cli-manager-private', 'cli-mcp-worker'];

const managerFlags = ['--check', '--private', '--open', '--handoff', '--retain-mcp-installation', '--help', '-h'];

function newPreconditions() {
  const executable = {regex: launcher};
  return [
    {
      id: 'cli-update',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'prefix', values: ['update']}},
      requires_any: [
        {arguments: {kind: 'exact', values: ['update', '--help']}},
        {arguments: {kind: 'exact', values: ['update', '-h']}},
        {
          arguments: {
            kind: 'options',
            prefix: ['update'],
            flags: ['--check', '--json'],
            values: [],
            operands: false,
            require_any: ['--check'],
          },
        },
      ],
      on_unmet: {decision: 'ask', message: 'Download and replace the installed Workbench executable.'},
    },
    {
      id: 'cli-manager-private',
      conditions: {
        domain: 'argv',
        executable: structuredClone(executable),
        arguments: {
          kind: 'options',
          prefix: ['manager', 'run'],
          flags: managerFlags,
          values: cliValues,
          operands: true,
          unknown_options: 'skip',
          require_any: ['--private'],
        },
      },
      requires_any: [
        {
          arguments: {
            kind: 'options',
            prefix: ['manager', 'run'],
            flags: managerFlags,
            values: cliValues,
            operands: true,
            unknown_options: 'skip',
            require_any: ['--help', '-h'],
          },
        },
      ],
      on_unmet: {decision: 'ask', message: 'Review internal Workbench commands whose requests arrive over standard input.'},
    },
    {
      id: 'cli-mcp-worker',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'prefix', values: ['mcp', '__worker']}},
      requires_any: [
        {
          arguments: {
            kind: 'options',
            prefix: ['mcp', '__worker'],
            flags: ['--check', '--help', '-h'],
            values: cliValues,
            operands: true,
            unknown_options: 'skip',
            require_any: ['--help', '-h'],
          },
        },
      ],
      on_unmet: {decision: 'ask', message: 'Review internal Workbench worker processes.'},
    },
  ];
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const oldLauncher = pack.mcp_integrations.workbench.fields['/command'].text.regex;
  pack.mcp_integrations.workbench.fields['/command'].text.regex = launcher;
  for (const check of pack.preconditions) {
    if (check.conditions.executable?.regex === oldLauncher) check.conditions.executable.regex = launcher;
  }
  for (const rule of pack.rules) {
    if (rule.conditions.executable?.regex === oldLauncher) rule.conditions.executable.regex = launcher;
  }
  pack.preconditions.push(...newPreconditions());
  return pack;
}

export const caseFiles = async () => [...await caseDocuments(previous), selfUpdateCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/workbench ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Workbench 0.32.0.

| Request | 0.5.2 | ${version} |
| --- | --- | --- |
| \`workbench update\` (and unknown options or operands) | Allow | Ask |
| \`workbench update --check\`, \`--help\` and \`-h\` | Allow | Allow |
| \`workbench manager run --private\` (stdin JSON requests) | Allow | Ask |
| \`workbench mcp __worker\` (internal IPC worker) | Allow | Ask |
| Standalone CLI installs under \`~/.local/share/workbench/releases/\` and \`%LOCALAPPDATA%\\Canonic\\Workbench\\releases\\\` | Unmatched | Covered |

- \`workbench update\` downloads a release archive and replaces the installed
  executable outside the project folder, so it asks for review. \`--check\`,
  \`--help\`, \`-h\` and \`workbench help update\` inspect version or help output
  without changing files and stay Allow.
- \`workbench manager run --private\` accepts arbitrary JSON requests on standard
  input (replacing removed \`workbench host\`), and \`workbench mcp __worker\`
  connects to a caller-supplied IPC root. Both ask unless requesting help.
- All 23 published MCP tools, path checks and native permissions match
  Workbench 0.32.0 unchanged.

## Retirement status

- \`workbench serve --handoff\`: first absent in published Workbench 0.25.0;
  six subsequent feature releases published (0.26.0, 0.27.0, 0.28.1, 0.29.0,
  0.30.0, 0.31.0). Eligible for retirement; no dedicated rule exists.
- \`workbench host\`: replaced by \`workbench manager run --private\`; first absent
  in published Workbench 0.28.1; subsequent feature releases 0.29.0, 0.30.0,
  0.31.0 (and 0.32.0). Retained in \`cli-internal-input\` as a zero-cost Ask
  safeguard for older installations.

${executablePrefixGuide(['workbench', 'workbench.cmd', 'workbench.exe'])}

Everything else carries forward from [0.5.2](../0.5.2/README.md).

Regenerate with \`npm run build:pack -- workbench\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-self-update.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
