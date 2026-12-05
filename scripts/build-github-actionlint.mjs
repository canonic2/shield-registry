import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubActionlintCases } from './github-actionlint-cases.mjs';
import { githubJobLogCases } from './github-job-logs-cases.mjs';

export const version = '0.11.9';
export const previous = packDirectory('github', '0.11.8');
export const destination = packDirectory('github', version);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// actionlint 1.7.12 parses flags with Go's flag package: single-dash long names,
// `-name value` or `-name=value`, and the first operand ends option parsing.
const executable = { one_of: ['actionlint', ...['/usr/bin', '/usr/local/bin', '/opt/homebrew/bin', '/opt/local/bin',
  '/home/linuxbrew/.linuxbrew/bin'].map(folder => `${folder}/actionlint`)] };
const protectedPaths = ['.git', '.shield', '.ssh', '.aws', '.codex', '.claude', '.env', '.mcp.json']
  .map(path => ({ root: 'project', path }));
const readable = { within: { root: 'read' }, exclude: protectedPaths };
const all = decision => ({ loose: decision, recommended: decision, strict: decision });
const lint = { loose: 'allow', recommended: 'allow', strict: 'ask' };

// Shield option grammars declare only `-x` and `--long` names, so each token is
// matched on its own. Reviewed tokens are output flags, attached values, the
// default or empty `-shellcheck`/`-pyflakes` (they name a program actionlint
// runs on `run:` scripts; empty disables it, the default searches PATH), and
// bare value options. A bare option's value is then the next token, which the
// rule treats as an operand and checks as a path: that is the check
// `-config-file VALUE` needs and is harmless for templates and labels. Attached
// `-config-file=` and bare `-shellcheck`/`-pyflakes` stay unclassified.
const option = '-(?:color|no-color|oneline|verbose|debug|format|ignore|stdin-filename|config-file)'
  + '|-(?:format|ignore|stdin-filename)=[^\\x00\\r\\n]*'
  + '|-shellcheck=(?:shellcheck)?|-pyflakes=(?:pyflakes)?';
const tokens = alternatives => ({ kind: 'sequence', prefix: [],
  rest: { kind: 'each', match: { regex: `(?:${alternatives})` }, min: 0, max: 256 } });
// The path check parses the same argv, skipping every option token without
// treating its letters as a cluster.
const pathGrammar = { kind: 'options', prefix: [], flags: [], values: [], operands: true,
  unknown_options: 'skip', short_clusters: false };

export function actionlintRules() {
  return [
    { id: 'actionlint-info', conditions: { domain: 'argv', executable, arguments: { kind: 'sequence',
      prefix: [{ one_of: ['-version', '--version', '-h', '-help', '--help'] }], rest: { kind: 'none' } } },
    decision: all('allow'), reason: 'Print the installed actionlint version or its usage.' },
    { id: 'actionlint-check', conditions: { domain: 'argv', executable,
      arguments: tokens(`${option}|[^-\\x00\\r\\n][^\\x00\\r\\n]*`), cwd: readable },
    decision: lint,
    reason: 'Lint GitHub Actions workflows in approved folders; actionlint runs shellcheck and pyflakes from PATH unless disabled.',
    requirements: { argument_paths: { grammar: pathGrammar, operands: { path: readable, recursive: true } } },
    on_unmet: { decision: 'ask',
      message: 'Review workflow or configuration paths outside approved roots, protected state, or paths that cannot be established.' } },
    // Without file operands; `-` reads the workflow from standard input.
    { id: 'actionlint-stdin', conditions: { domain: 'argv', executable, arguments: tokens(`${option}|-`), cwd: readable },
      decision: lint,
      reason: 'Lint a workflow from standard input or the nearest workflows folder; actionlint runs shellcheck and pyflakes from PATH unless disabled.' },
    { id: 'actionlint-init-config', conditions: { domain: 'argv', executable,
      arguments: { kind: 'exact', values: ['-init-config'] } },
    decision: all('ask'),
    reason: 'Review writing .github/actionlint.yaml in the nearest project actionlint finds, which may be above the working folder.' },
    { id: 'actionlint-unclassified', conditions: { domain: 'argv', executable, arguments: { kind: 'any' } },
      decision: all('ask'),
      reason: 'Review actionlint options this pack has not classified, including a program named by -shellcheck or -pyflakes.' },
  ];
}

// gh refuses to print a response containing terminal escape sequences, even to
// a file or pipe, and nearly every CI job log has colors. Allow the override on
// the job log endpoint only: the API scope and path gates already confine the
// repository to the configured list and refuse traversal and placeholders.
// Strict keeps review because raw control sequences reach the host's output.
export function jobLogRule(executable) {
  return {
    id: 'repository-job-log', when: [{ var: 'repository', set: true }],
    conditions: { domain: 'argv', executable, arguments: {
      kind: 'options', prefix: ['api'], flags: ['--allow-escape-sequences'],
      values: [{ name: '-X', match: 'GET' }, { name: '--method', match: 'GET' }, { name: '--hostname', match: 'github.com' }],
      operands: { match: { regex: 'repos/[^/]+/[^/]+/actions/jobs/[0-9]+/logs' }, min: 1, max: 1 },
      require_all: ['--allow-escape-sequences'],
    } },
    decision: { loose: 'allow', recommended: 'allow', strict: 'ask' },
    reason: 'Read one completed Actions job log from a configured repository, including its terminal escape sequences.',
  };
}

const rest = pack => pack.rules.find(rule => rule.id === 'repository-rest-read-0');

export async function githubActionlintPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.description += ' actionlint checks of workflow files in approved folders. Completed job logs with escape sequences.';
  pack.rules.push(...actionlintRules(), jobLogRule(rest(pack).conditions.executable));
  return pack;
}

export async function githubActionlintInventory() {
  const inventory = await read('commands.json');
  inventory.commands.find(command => command.name === 'gh').rule_ids.push('repository-job-log');
  inventory.commands.push({ name: 'actionlint', rule_ids: actionlintRules().map(rule => rule.id) });
  return inventory;
}

export const guide = `# canonic/github ${version}

Requires Shield \`>=0.66.0, <1.0.0\`.

Adds [actionlint](https://github.com/rhysd/actionlint) (reviewed against 1.7.12),
the GitHub Actions workflow linter. These rules apply whether or not a
repository is configured.

| Invocation | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| \`actionlint -version\`, \`-h\`, \`-help\` | Allow | Allow | Allow |
| \`actionlint\` or \`actionlint FILE...\` from an approved folder | Allow | Allow | Ask |
| \`actionlint -\` (workflow on standard input) | Allow | Allow | Ask |
| \`-shellcheck=PATH\` or \`-pyflakes=PATH\` naming another program | Ask | Ask | Ask |
| \`actionlint -init-config\` | Ask | Ask | Ask |
| Other options or spellings | Ask | Ask | Ask |

Lint forms accept \`-color\`, \`-no-color\`, \`-oneline\`, \`-verbose\` and
\`-debug\`; \`-format\`, \`-ignore\` and \`-stdin-filename\` with an attached
(\`-format='{{json .}}'\`) or separate value; and \`-config-file PATH\` with a
separate value. File operands and separate option values are checked as paths:
they must resolve inside approved readable folders, outside protected project
state, or the request asks. Without operands, actionlint lints the nearest
\`.github/workflows\` folder. With \`-\`, use attached values only.

By default actionlint runs \`shellcheck\` and \`pyflakes\` from \`PATH\` on
\`run:\` scripts. \`-shellcheck=\` and \`-pyflakes=\` turn them off, and
\`-shellcheck=shellcheck\` and \`-pyflakes=pyflakes\` keep the default. Any other
value runs that program, so it asks, as do the separate-value spellings of these
two options. \`-init-config\` asks because actionlint writes into the nearest
project it finds, which can be above the working folder.

Use single-dash option names. Go's \`--name\`, \`-flag=false\` and
\`-config-file=PATH\` spellings ask.

## Completed job logs

GitHub CLI refuses to print a response that contains terminal escape
sequences, even when the output goes to a file or pipe. Most CI job logs
contain color codes, so the plain GET described in 0.11.7 usually fails with
\`pass --allow-escape-sequences to output it anyway\`.

With a configured repository, this reads one job's log as soon as that job
completes, while other jobs in the run are still going:

\`\`\`sh
gh api repos/acme/app/actions/jobs/456/logs --allow-escape-sequences
\`\`\`

Loose and Recommended allow it; Strict asks. The repository must be listed and
the job ID numeric. \`-X GET\`, \`--method GET\` and \`--hostname github.com\` are
the only other options. Request fields, \`--input\`, headers, pagination, other
endpoints and other repositories keep their existing decisions, and
\`--allow-escape-sequences\` elsewhere still asks.

The output contains the log's raw control sequences. To keep plain text, strip
them before reading, for example by piping through
\`sed 's/\\x1b\\[[0-9;]*[A-Za-z]//g'\`. \`gh run view RUN --job JOB --log\` waits
until the whole run completes.

See [0.11.7](../0.11.7/README.md) for GitHub CLI and MCP permissions.

Generate with \`node scripts/build-github-actionlint.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/github-actionlint.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubActionlintPack()) + '\n');
  for (const [name, document] of [
    ['commands.json', await githubActionlintInventory()],
    ['cases-4.json', githubActionlintCases()],
    ['cases-5.json', githubJobLogCases()],
  ]) await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
