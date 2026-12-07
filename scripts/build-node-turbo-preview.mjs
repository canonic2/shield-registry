// Node 0.6.9: `turbo run` previews through a package manager (issue #63). Up to
// 0.6.8 every `yarn|pnpm turbo ...` request other than help or version
// matched `ecosystem-manager-tsc-review`. That includes a bare `--graph`, which
// prints the task graph as DOT on stdout, and `--dry`, which describes the
// tasks instead of executing them.
//
// The new rules allow those previews, with Ask in Strict as for
// `turbo --version`. Turborepo's `--graph` takes an optional value, so a word
// after it could be read as an output file. The task names therefore sit in
// the fixed prefix and the grammar takes no operands: no bare word can follow
// `--graph`. A dry run reports cache details, and the Turborepo docs don't say
// whether it asks the Remote Cache. So the dry forms also need a `--cache`
// value that names `remote:` with no access. Flags override Turborepo's
// environment variables, so `TURBO_CACHE` and `TURBO_REMOTE_ONLY` can't widen
// that value. Filters exclude Git specifiers, which make turbo run Git.
// `--affected`, other flags, `--graph=FILE`, and environment variables that
// swap the binary, preload Node code or write logs, summaries or traces keep
// review.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { nodeTurboPreviewCases } from './node-turbo-preview-cases.mjs';

export const version = '0.6.9';
export const previous = new URL('../packs/canonic/node/0.6.8/', import.meta.url);
export const candidate = new URL(`../packs/canonic/node/${version}/`, import.meta.url);
export const maxTasks = 6;
export const forms = ['graph', 'dry', 'dry-flag'];
export const ruleId = (form, tasks) => `turbo-run-${form}-preview-${tasks}`;
export const ruleIds = forms.flatMap(form => Array.from({length: maxTasks}, (_, index) => ruleId(form, index + 1)));

// A task, `package#task` or root `//#task` name; never an option or a path
// with a leading dot.
export const taskName = '[A-Za-z0-9_@/][A-Za-z0-9_:.@/#-]*';
// Package names, directories, `tag:` filters, negation and the dependency
// microsyntax; no Git specifier (`[...]`), whitespace or leading `-`.
export const filterValue = '[^\\s\\[\\]-][^\\s\\[\\]]*';
// Both cache sources named, with no access to the remote one.
export const localOnlyCache = '(?:local:(?:r|rw)?,remote:|remote:,local:(?:r|rw)?)';
export const reviewedEnvironment = ['NODE_OPTIONS', 'TURBO_BINARY_PATH', 'TURBO_DOWNLOAD_LOCAL_ENABLED',
  'TURBO_LOG_FILE', 'TURBO_RUN_SUMMARY', 'TURBO_EXPERIMENTAL_TRACE'];

const filters = [{name: '--filter', match: {regex: filterValue}}, {name: '-F', match: {regex: filterValue}}];
const cache = {name: '--cache', match: {regex: localOnlyCache}};
const grammars = {
  graph: {flags: ['--graph'], values: [...filters, cache], require_all: ['--graph']},
  dry: {flags: [], values: [{name: '--dry', match: {one_of: ['text', 'json']}}, ...filters, cache],
    require_all: ['--dry', '--cache']},
  'dry-flag': {flags: ['--dry'], values: [...filters, cache], require_all: ['--dry', '--cache']},
};
const reasons = {
  graph: 'Print the Turborepo task graph to stdout without running tasks.',
  dry: 'Describe the Turborepo tasks that would run, without running them or using the Remote Cache.',
  'dry-flag': 'Describe the Turborepo tasks that would run, without running them or using the Remote Cache.',
};

export async function nodeTurboPreviewPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const metadata = pack.rules.find(rule => rule.id === 'ecosystem-manager-turbo-metadata-version');
  for (const form of forms) for (let tasks = 1; tasks <= maxTasks; tasks++) {
    const {flags, values, require_all} = grammars[form];
    pack.rules.push({
      id: ruleId(form, tasks),
      conditions: {
        domain: 'argv',
        executable: structuredClone(metadata.conditions.executable),
        cwd: {within: {root: 'project'}},
        arguments: {kind: 'options', prefix: ['turbo', 'run', ...Array(tasks).fill({regex: taskName})],
          flags, values, operands: false, require_all},
      },
      requirements: {environment: {unset_or_empty: reviewedEnvironment}},
      on_unmet: {decision: 'ask', message: `Turborepo previews need these unset or empty: ${reviewedEnvironment.join(', ')}.`},
      decision: {...metadata.decision},
      reason: reasons[form],
    });
  }
  return pack;
}

export async function nodeTurboPreviewInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of inventory.commands.filter(command =>
    command.rule_ids.includes('ecosystem-manager-turbo-metadata-version'))) command.rule_ids.push(...ruleIds);
  return inventory;
}

const guide = `# Node permissions ${version}

Loose and Recommended allow Turborepo task previews run through Yarn or pnpm
from inside the project. Strict asks, as it does for \`turbo --version\`, because
the package manager loads project configuration first.

- \`yarn turbo run TASK... --graph\` prints the task graph as DOT on stdout.
  \`--graph=FILE\` writes a file and keeps review.
- \`yarn turbo run TASK... --dry\`, \`--dry=text\` or \`--dry=json\` describes the
  tasks without running them. It also needs a \`--cache\` value that gives the
  Remote Cache no access, such as \`--cache=local:r,remote:\`. The Turborepo
  docs don't say whether a dry run checks the Remote Cache.

Task names come right after \`run\`, up to ${maxTasks} of them, followed only by
the preview flag, \`--filter\`/\`-F\` and \`--cache\`. Git filters such as
\`[HEAD^1]\`, \`--affected\`, other flags and words after the flags keep review,
and so does a set ${reviewedEnvironment.map(name => `\`${name}\``).join(', ')}.
Turborepo's own telemetry and update notice behave as they do for the
\`turbo --version\` allowance.

Other decisions follow [0.6.8](../0.6.8/README.md).

Generate with \`node scripts/build-node-turbo-preview.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/node-turbo-preview.test.mjs\`.
`;

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await nodeTurboPreviewPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await nodeTurboPreviewInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(nodeTurboPreviewCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}
