// Python 0.3.0: allow Python project tools by default, ask for named risks, and
// let settings decide about packages.
//
// 0.2.0 asked for nearly every command, `pytest` and `uv sync` included. The
// interpreter is the exception: it runs whatever code it is given, so only
// scripts in approved folders and named modules are trusted, and inline code,
// standard input and other modules still ask. Shield checks a program started
// through a shell separately, so those rules need `trust_execution`.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, executableOf, option, outsideValue, regex, rule, starts, wordCheck, writable}
  from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('python', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('python', version);
export const settings = pickSettings('package_additions', 'tool_installs', 'package_execution', 'package_publishing');
export const addedCapabilities = ['argument-path-file-kind-v1', 'argument-path-indices-v1', 'trust-execution-v1'];

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
// The review that covers every form of each tool in 0.2.0.
const catchAll = {pip: 'pip-review', pytest: 'pytest-review'};
const tools = ['pip', 'pytest', 'hatch', 'ty', 'pre-commit', 'uv', 'uvx', 'pipx', 'poetry', 'pipenv', 'virtualenv', 'ruff',
  'pyright', 'basedpyright', 'mypy', 'dmypy', 'tox', 'nox', 'coverage', 'bandit', 'pip-audit'];
// Black and the interpreter keep their reviews; watchfiles runs any command.
const kept = ['python-execution', 'black-unclassified', 'black-review-inputs', 'watchfiles-unclassified', 'ruff-review-482', 'ruff-review-483'];
export const removedRules = old.rules.filter(({id, decision}) => decision === 'ask' && !kept.includes(id)).map(({id}) => id);
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];

/** The published executables and the project's virtual environment. */
const withVenv = executable => ({one_of: [...executable.one_of,
  ...executable.one_of.filter(name => !name.includes('/')).flatMap(name => ['.venv/bin/', './.venv/bin/', 'venv/bin/'].map(folder => folder + name))]});
const exec = name => withVenv(executableOf(old.rules, catchAll[name] ?? `${name}-unclassified`));

// ruff --config 'cache-dir="/x"' and ty --config 'environment.python="/x"'.
const nestedOutsideValue = regex(String.raw`(?s).*=["']?(?:/|~|\.\.(?:/|$)).*`);
const any = regex('(?s).*');
const word = regex('(?s)[^-].*');
// A subcommand can follow one global option, with or without a value.
const leads = [['', []], ['-after-flag', [regex('(?s)-.*')]], ['-after-option', [regex('(?s)-.*'), any]]];
const shells = ['bash', 'sh', 'zsh', 'fish', 'sudo', 'ssh', 'curl', 'wget', '-c', '-'];
const url = regex(String.raw`(?s)(?:.*@ ?)?(?:(?:git|hg|svn|bzr)\+|https?://).*`);
const sources = option('--index-url', '--extra-index-url', '--index', '--default-index', '--find-links', '--trusted-host',
  '--allow-insecure-host', '--publish-url', '--repository-url');
// Shield refuses a rule holding text that looks like `token=VALUE`.
const credentials = [regex("(?s)--(?:token|password|username|auth|user)(?:=.*)?")];

// A setting covers installing a named package, not what the project declares:
// an option, a requirements or project file, or the project itself.
const packageWord = {not: regex(String.raw`(?s)-.*|.*\.(?:txt|in|toml|lock)|\.(?:\[[\w,.-]+\])?`)};
// Publishing, unless it is only a check.
const publishing = prefix => ({kind: 'options', prefix, flags: ['--dry-run'], values: [], operands: true, unknown_options: 'skip', forbid: ['--dry-run']});
const scan = anyOf => prefix => contains(anyOf, prefix);

// [tool, name, words, form, detail]: one rule for each place the words can be.
const reviews = [
  ['uv', 'add', ['add'], words => starts(...words), {setting: 'package_additions', reason: 'Add packages to the project.'}],
  ['uv', 'pip-add', ['pip', 'install'], scan([packageWord]), {setting: 'package_additions', reason: 'Install packages.'}],
  ['poetry', 'add', ['add'], words => starts(...words), {setting: 'package_additions', reason: 'Add packages to the project.'}],
  ['pipenv', 'install-package', [{one_of: ['install', 'upgrade']}], scan([word]), {setting: 'package_additions', reason: 'Add packages to the project.'}],
  ['uv', 'tool-change', ['tool', {one_of: ['install', 'upgrade']}], words => starts(...words), {setting: 'tool_installs', reason: 'Install Python tools for this user account.'}],
  ['uv', 'python-change', ['python', {one_of: ['install', 'upgrade']}], words => starts(...words), {setting: 'tool_installs', reason: 'Install Python versions for this user account.'}],
  ['poetry', 'python-change', ['python', 'install'], words => starts(...words), {setting: 'tool_installs', reason: 'Install Python versions for this user account.'}],
  ['hatch', 'python-change', ['python', {one_of: ['install', 'update']}], words => starts(...words), {setting: 'tool_installs', reason: 'Install Python versions for this user account.'}],
  ['pipx', 'tool-change', [{one_of: ['install', 'install-all', 'inject', 'upgrade', 'upgrade-all', 'upgrade-shared', 'reinstall', 'reinstall-all', 'runpip']}],
    words => starts(...words), {setting: 'tool_installs', reason: 'Install Python tools for this user account.'}],
  ['uv', 'tool-execution', ['tool', 'run'], words => starts(...words), {setting: 'package_execution', reason: 'Download and run a package.'}],
  ['uv', 'run-with', ['run'], scan(option('--with', '--with-editable', '--with-requirements')), {setting: 'package_execution', reason: 'Download packages for this run.'}],
  ['pipx', 'execution', [{one_of: ['run', 'exec']}], words => starts(...words), {setting: 'package_execution', reason: 'Download and run a package.'}],
  ...['uv', 'poetry', 'hatch'].map(tool => [tool, 'publication', ['publish'], publishing,
    {setting: 'package_publishing', reason: 'Publish the package to a registry.'}]),

  ...['uv', 'poetry', 'hatch'].map(tool => [tool, 'publish-credentials', ['publish'], scan([...credentials, ...(tool === 'uv' ? [] : ['-u', '-p', '-a'])]),
    {reason: 'Pass registry credentials on the command line.'}]),
  ...['uv', 'poetry', 'pipenv', 'hatch'].map(tool => [tool, 'run-shell', ['run'], scan([...shells, url]),
    {reason: 'Run a shell, inline code or a remote script.'}]),
  ['hatch', 'env-run-shell', ['env', 'run'], scan([...shells, url]), {reason: 'Run a shell, inline code or a remote script.'}],
  ['tox', 'exec-shell', [{one_of: ['exec', 'e']}], scan([...shells, url]), {reason: 'Run a shell, inline code or a remote script.'}],
  ['uv', 'tool-run-shell', ['tool', 'run'], scan([url]), {reason: 'Run a package from a URL.'}],
  ['uv', 'add-url', ['add'], scan([url]), {reason: 'Install a package from a URL.'}],
  ['uv', 'pip-source', ['pip'], scan([url, '--system', '--break-system-packages']), {reason: 'Install from a URL or into the system Python.'}],
  ['uv', 'credentials', ['auth', {one_of: ['login', 'logout', 'token']}], words => starts(...words), {reason: 'Change or print stored registry credentials.'}],
  ['uv', 'self-change', ['self', 'update'], words => starts(...words), {reason: 'Replace the uv program.'}],
  ['uv', 'shell-change', [{one_of: ['tool', 'python']}, 'update-shell'], words => starts(...words), {reason: 'Change shell startup files.'}],
  ['poetry', 'add-url', ['add'], scan([url]), {reason: 'Install a package from a URL.'}],
  ['poetry', 'config-change', ['config', word], words => starts(...words), {reason: 'Change Poetry settings or credentials.'}],
  ['poetry', 'self-change', ['self', {one_of: ['add', 'install', 'lock', 'remove', 'sync', 'update']}], words => starts(...words), {reason: 'Change Poetry or its plugins.'}],
  ['poetry', 'source-change', ['source', {one_of: ['add', 'remove']}], words => starts(...words), {reason: 'Change where packages come from.'}],
  ['pipenv', 'install-source', ['install'], scan([url, '--system']), {reason: 'Install from a URL or into the system Python.'}],
  ['pipx', 'run-url', [{one_of: ['run', 'exec', 'install', 'inject']}], scan([url]), {reason: 'Use a package from a URL.'}],
  ['pipx', 'account-change', [{one_of: ['ensurepath', 'uninstall-all', 'reset']}], words => starts(...words), {reason: 'Change shell startup files or remove every installed tool.'}],
  ['hatch', 'config-change', ['config', {one_of: ['set', 'restore']}], words => starts(...words), {reason: 'Change Hatch settings for this user account.'}],
  ['hatch', 'self-change', ['self', {one_of: ['update', 'restore']}], words => starts(...words), {reason: 'Replace the Hatch program.'}],
  ['pre-commit', 'other-code', [{one_of: ['try-repo', 'hazmat']}], words => starts(...words), {reason: 'Run hooks from another repository, or any command.'}],
];

// pip, directly and as `python -m pip`.
const pipReviews = (id, executable, before) => leads.flatMap(([suffix, lead]) => {
  const at = (...words) => [...before, ...lead, ...words];
  return [
    rule(`${id}-install${suffix}`, executable, contains([packageWord], at('install')),
      {setting: 'package_additions', reason: 'Install packages.'}),
    rule(`${id}-install-source${suffix}`, executable, contains([url, '--break-system-packages', ...option('-i', '-f'), ...sources], at('install')),
      {reason: 'Install from another source or into the system Python.'}),
    rule(`${id}-config-change${suffix}`, executable, starts(...at('config', {one_of: ['set', 'unset', 'edit']})), {reason: 'Change pip settings.'}),
  ];
});

const modules = ['pytest', 'unittest', 'doctest', 'venv', 'json.tool', 'compileall', 'py_compile', 'mypy', 'ruff', 'black', 'isort',
  'flake8', 'pylint', 'ty', 'coverage', 'build', 'tox', 'nox', 'pyright', 'bandit', 'pre_commit', 'pip'];

function newRules() {
  const python = withVenv(executableOf(old.rules, 'python-execution'));
  const script = {kind: 'options', prefix: [], flags: [], values: [], parse: 'stop_at_operand', operands: {match: regex('(?s)[^-].*|-.+'), min: 1, max: 256}};
  const inProject = {within: {root: 'write'}};
  const module = rule('python-module', python, {kind: 'sequence', prefix: ['-m', {one_of: modules}], rest: {kind: 'each', min: 0, max: 256, match: any}},
    {decision: 'allow', trust_execution: true, reason: 'Run a known development module on project files.',
      ...wordCheck({prefix: ['-m', {one_of: modules}], words: writable})});
  module.conditions.cwd = inProject;
  const file = rule('python-script', python, script, {decision: 'allow', trust_execution: true,
    reason: 'Run an existing script in an approved write folder, including its imports and child processes.'});
  Object.assign(file.conditions, {cwd: inProject, argument_paths: {grammar: script, operand_indices: [0], operands: {kind: 'file', path: inProject}}});
  const help = {kind: 'options', prefix: [{one_of: ['--help', '-h', '--help-env', '--help-xoptions', '--help-all']}], flags: [], values: [], operands: false};
  return [file, module, rule('python-help', python, help, {decision: 'allow', reason: 'Show interpreter help.'}),
    ...pipReviews('python-pip', python, ['-m', 'pip']),
    ...pipReviews('pip', exec('pip'), []),
    ...tools.map(name => rule(`${name}-default`, exec(name), {kind: 'any'}, {decision: 'allow',
      reason: 'Run Python tooling in the project. Rules for known risks ask first.', ...wordCheck({words: writable})})),
    ...tools.map(name => rule(`${name}-outside-value`, exec(name), contains([outsideValue, nestedOutsideValue]),
      {reason: 'Review an option value outside the project. Use a project-relative path.'})),
    ...['uv', 'uvx', 'poetry', 'pipenv', 'pipx', 'pip-audit', 'hatch'].map(name => rule(`${name}-other-source`, exec(name), contains(sources),
      {reason: 'Use packages from another source.'})),
    rule('uvx-execution', exec('uvx'), contains([word]), {setting: 'package_execution', reason: 'Download and run a package.'}),
    rule('uvx-url', exec('uvx'), contains([url]), {reason: 'Run a package from a URL.'}),
    ...reviews.flatMap(([tool, name, words, form, detail]) => leads.map(([suffix, lead]) =>
      rule(`${tool}-${name}${suffix}`, exec(tool), form([...lead, ...words]), detail))),
  ];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  pack.settings = structuredClone(settings);
  pack.capabilities.push('settings-v1', ...addedCapabilities);
  pack.rules = [...pack.rules.filter(({id}) => !removedRules.includes(id)), ...structuredClone(built)];
  return pack;
}

/** The command index with the new rules in place of the removed ones. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const names = index.commands.map(({name}) => name).sort((a, b) => b.length - a.length);
  for (const command of index.commands) {
    command.rule_ids = command.rule_ids.filter(id => !removedRules.includes(id));
    const own = {python3: 'python', pip3: 'pip', coverage3: 'coverage'}[command.name] ?? command.name.replace('-langserver', '');
    command.rule_ids.push(...addedRules.filter(id => names.find(name => id.startsWith(`${name}-`)) === own));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const nowAllowed = askedExcept(await caseDocuments(previous), stillAsk);
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Python permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

Python's package managers, test runners, type checkers and linters run without
asking, unless a rule below asks. 0.2.0 asked for nearly all of them:

\`\`\`sh
python3 scripts/check.py --verbose
python3 -m pytest -q
uv sync && uv run pytest
pip install -r requirements.txt
mypy --strict src
\`\`\`

The tools also run from the project's \`.venv/bin\` or \`venv/bin\`. These run
project code: tests, plugins, build backends and hooks.

\`python\` runs scripts in the approved write folders, and these modules with
\`-m\`: ${modules.map(name => `\`${name}\``).join(', ')}.

## Settings

Each is \`allow\` by default; choose \`ask\` to review every request.

| Setting | Covers |
| --- | --- |
| \`package_additions\` | \`pip install PACKAGE\`, \`python -m pip install\`, \`uv add\`, \`uv pip install\`, \`poetry add\`, \`pipenv install PACKAGE\`, \`pipenv upgrade PACKAGE\` |
| \`tool_installs\` | \`uv tool install\`, \`pipx install\` and similar, and installing Python versions |
| \`package_execution\` | \`uvx\`, \`uv tool run\`, \`uv run --with\`, \`pipx run\` |
| \`package_publishing\` | \`uv publish\`, \`poetry publish\`, \`hatch publish\` |

The Go, Node, PHP and Rust packs use the same names. Installing from a
requirements file or a lockfile, \`pip install -e .\` and publishing with
\`--dry-run\` never ask because of a setting.

## Asks with any setting

- Python code on the command line (\`-c\`), from standard input or in an
  interactive session, interpreter options before a script, and other modules
  such as \`http.server\`;
- \`run\` with a shell, \`-c\`, \`curl\` or a URL, through uv, Poetry, Pipenv, Hatch
  or \`tox exec\`,
  and \`watchfiles\`, which runs any command;
- packages from a URL or another index, and \`--system\` or
  \`--break-system-packages\`;
- registry credentials, on the command line or stored;
- user-wide settings: \`pip config set\`, \`poetry config\`, \`poetry self\`,
  \`uv self update\`, \`pipx ensurepath\` and \`hatch config set\`;
- a file outside the approved folders, or a protected one such as \`.env\`. An
  attached value such as \`--config=/x\` asks when it is absolute or starts with
  \`~\` or \`..\`.

Black and Ruff keep their path rules from [0.2.0](../0.2.0/README.md).

Regenerate with \`npm run build:pack -- python\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/python/python-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
