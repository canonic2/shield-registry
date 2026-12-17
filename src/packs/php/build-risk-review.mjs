// PHP 0.1.4: allow PHP tooling by default and ask only for known risks.
//
// Earlier versions reviewed every PHP, Composer, QA and Laravel command through
// a per-tool catch-all, so routine work such as `composer show` asked. A pack
// cannot list every option of every tool, so each catch-all now allows in Loose
// and Recommended and asks in Strict. Named rules ask for the effects a user can
// assess: credentials, user-wide state, new third-party code, inline code,
// code loaded through php.ini, a public server, production Laravel work and
// paths outside the project. Destructive Artisan commands keep their decision.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {changedDecision, families, riskReviewCases} from './risk-review-cases.mjs';

export const version = '0.1.4';
export const previous = packDirectory('php', '0.1.3');
export const candidate = packDirectory('php', version);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

const open = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const review = {loose: 'ask', recommended: 'ask', strict: 'deny'};
// Allow rules the catch-alls make redundant. `phpunit-outside-vendor` keeps its
// own copy of the conditions, so it still asks for a replaced runner.
export const removedRules = ['php-artisan-test', 'artisan-test', 'phpunit-focused-files'];

// PHPRC and PHP_INI_SCAN_DIR select php.ini files, which can preload code. The
// COMPOSER variables move the manifest, vendor or bin folders. An inline
// assignment of one, such as `PHPRC=… composer show`, asks. The rules don't
// check the inherited environment: Shield can't establish it for a pipeline
// stage, which would make `composer show | jq` ask.
export const codeVariables = [
  {name: 'PHPRC', reason: 'Selects a php.ini file, which can preload code.'},
  {name: 'PHP_INI_SCAN_DIR', reason: 'Selects folders of php.ini files, which can preload code.'},
  {name: 'COMPOSER', reason: 'Selects another composer.json, with its own scripts and plugins.'},
  {name: 'COMPOSER_VENDOR_DIR', reason: 'Moves the folder Composer installs packages into.'},
  {name: 'COMPOSER_BIN_DIR', reason: 'Moves the folder Composer links package binaries into.'},
];

const regex = pattern => ({regex: pattern});
// Every word that isn't an option is checked as a path against the approved
// read roots; a subcommand or package name resolves inside the project. Options
// are skipped with their attached values, so a detached value is checked too.
const wordGrammar = {kind: 'options', prefix: [], flags: [], values: [], operands: true, unknown_options: 'skip'};
const protectedPaths = ['.git', '.shield', '.ssh', '.aws', '.env', '.mcp.json', '.codex', '.claude'];
// An attached option value the word check skips, such as `--config=/x` or
// `-c/x`, asks when it is absolute, in the home folder or in a parent folder.
const outsidePath = regex(String.raw`(?s)(?:-[A-Za-z]|--?[^=]+=)(?:/|~|\.\.(?:/|$)).*`);
// Credential settings Composer stores in auth.json.
const credentialKey = regex(String.raw`(?s)(?:github-oauth|gitlab-oauth|gitlab-token|http-basic|bearer|bitbucket-oauth|forgejo-token|custom-headers)(?:\..*)?`);
// php.ini settings that load code or lift restrictions.
const codeSetting = regex(String.raw`(?s)(?:-d|--define=)?(?:auto_(?:prepend|append)_file|(?:zend_)?extension(?:_dir)?|include_path|opcache\.preload|disable_functions|open_basedir)=.*`);
const loopback = String.raw`(?:localhost|127\.[0-9.]+|\[::1\])(?::[0-9]+)?`;

export async function phpRiskReviewPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.capabilities = [...new Set([...pack.capabilities, 'code-variables-v1', 'unknown-options-v1'])];
  pack.code_variables = codeVariables;
  pack.rules = pack.rules.filter(rule => !removedRules.includes(rule.id));
  const executables = {};
  for (const rule of pack.rules) if (rule.id.endsWith('-review') && rule.conditions.arguments.kind === 'any') {
    const name = rule.id.slice(0, -'-review'.length);
    executables[name] = rule.conditions.executable;
    Object.assign(rule, {decision: open, fallback: true,
      reason: 'Run PHP tooling. Rules for known risks, such as inline code, credentials and outside paths, ask first.'});
    // Sail's arguments name paths inside its container.
    if (name !== 'sail') Object.assign(rule, {requirements: {argument_paths: {grammar: wordGrammar,
      operands: {path: {within: {root: 'read'}, exclude: protectedPaths.map(path => ({root: 'project', path}))}}}},
    on_unmet: {decision: 'ask', message: 'Name files inside the approved folders, away from protected settings.'}});
  }
  const add = (name, id, args, reason) => pack.rules.push({id: `${name}-${id}`, decision: review, reason,
    conditions: {domain: 'argv', executable: structuredClone(executables[name]), arguments: args}});
  // A `prefix` Ask loses to a catch-all that checks paths in Shield 0.87;
  // the equivalent sequence doesn't.
  const prefix = values => ({kind: 'sequence', prefix: values, rest: {kind: 'any'}});
  const tokens = (anyOf, values = []) => ({kind: 'risk_tokens', prefix: values, any_of: anyOf});

  add('composer', 'global', prefix(['global']), 'Review a change to user-wide Composer packages or configuration.');
  add('composer', 'self-update', prefix([{one_of: ['self-update', 'selfupdate']}]), 'Review replacing the Composer program.');
  add('composer', 'exec', prefix(['exec']), 'Review running a program through Composer, which can be any program on PATH.');
  add('composer', 'add-package', prefix([{one_of: ['require', 'create-project']}]),
    'Review adding third-party code, whose plugins and scripts run with your permissions.');
  add('composer', 'credentials', tokens(['--global', '-g', '--auth', '-a', credentialKey], ['config']),
    'Review a change to Composer credentials or user-wide configuration.');
  add('composer', 'working-dir', tokens(['--working-dir', regex('(?s)--working-dir=.*'), regex('(?s)-[^-]*d.*')]),
    'Review Composer working on another folder.');

  add('php', 'inline-code', tokens(['-r', '--run', '-B', '--process-begin', '-R', '--process-code', '-F', '--process-file',
    '-E', '--process-end', regex('(?s)-[rBRFE].+'), regex('(?s)--(?:run|process-(?:begin|code|file|end))=.*')]),
  'Review PHP code given on the command line.');
  add('php', 'stdin-code', {kind: 'sequence', prefix: [], rest: {kind: 'each', min: 0, max: 16, match: {one_of:
    ['-n', '--no-php-ini', '-q', '--no-header', '-H', '--hide-args', '-e', '--profile-info', '-a', '--interactive', '-', '--']}}},
  'Review PHP code read from standard input or an interactive session.');
  add('php', 'load-code', tokens(['-c', '--php-ini', '-z', '--zend-extension', regex('(?s)-[cz].+'),
    regex('(?s)--(?:php-ini|zend-extension)=.*'), codeSetting]),
  'Review php.ini files, extensions and settings that load code.');
  add('php', 'public-server', {kind: 'options', prefix: [], flags: [], operands: true, unknown_options: 'skip',
    values: ['-S', '--server'].map(name => ({name, match: {not: regex(loopback)}})), require_any: ['-S', '--server']},
  'Review a PHP server reachable from other machines.');

  for (const name of ['php', 'artisan', 'sail']) {
    add(name, 'production', tokens(['--force', regex('(?s)--env=.*'), regex('(?i)prod(?:uction)?')]),
      'Review Laravel work forced past its production guard or aimed at another environment.');
    add(name, 'tinker', tokens(['tinker']), 'Review PHP code run through Laravel Tinker.');
  }
  add('sail', 'share', prefix(['share']), 'Review publishing the local application at a public URL.');

  for (const name of Object.keys(executables).filter(name => name !== 'sail'))
    add(name, 'outside-path', tokens([outsidePath]), 'Review an option value outside the project. Use a project-relative path.');
  return pack;
}

// New rules follow the retained ones, named `TOOL-EFFECT`.
export async function phpRiskReviewInventory() {
  const inventory = await read('commands.json');
  const pack = await phpRiskReviewPack();
  const added = pack.rules.slice((await read('pack.yml')).rules.length - removedRules.length).map(rule => rule.id);
  const names = inventory.commands.map(command => command.name).sort((a, b) => b.length - a.length);
  for (const command of inventory.commands) {
    command.rule_ids = command.rule_ids.filter(id => !removedRules.includes(id));
    command.rule_ids.push(...added.filter(id => names.find(name => id.startsWith(`${name}-`)) === command.name));
  }
  return inventory;
}

// Retained rows change by listed request; every other byte stays as published.
export async function retainedCases(name) {
  const source = await readFile(new URL(name, previous), 'utf8');
  const document = JSON.parse(source);
  const grouped = families(document.cases);
  let changed = false;
  for (const row of document.cases) {
    const decision = changedDecision(row, grouped.get(row.name.replace(/-(loose|recommended|strict)$/, '')));
    if (decision) [row.expected, changed] = [decision, true];
  }
  return changed ? JSON.stringify(document, null, 2) + '\n' : source;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# PHP, Composer and Laravel permissions ${version}

Requires Shield \`>=0.85.0, <1.0.0\`, as [0.1.3](../0.1.3/README.md).

## Allowed by default

Loose and Recommended allow PHP, Composer, the test and quality tools, Artisan,
the Laravel installer and Sail unless a rule below asks. Strict asks. For
example:

\`\`\`sh
composer show --locked --format=json | jq -r '.locked[].name'
composer update --with-all-dependencies symfony/http-kernel guzzlehttp/guzzle
composer audit --locked --format=summary
vendor/bin/phpunit --filter testExample
vendor/bin/phpstan analyse --memory-limit=1G src
php artisan migrate
php -d memory_limit=-1 script.php
\`\`\`

These run project code: Composer plugins and scripts, tests and their bootstrap,
quality tool configuration and the Laravel application. Use Strict for a project
whose code you don't trust.

## Asks

Loose and Recommended ask, and Strict denies, for:

- \`composer global\`, \`self-update\`, \`exec\`, \`require\` and \`create-project\`;
- \`composer config\` with \`--global\`, \`--auth\` or a credential key such as
  \`github-oauth.github.com\`, and \`--working-dir\` or \`-d\`;
- PHP code on the command line (\`php -r\`, \`-B\`, \`-R\`, \`-F\`, \`-E\`), from standard
  input (\`php\`, \`php -\`) or in an interactive session (\`php -a\`);
- \`-c\`, \`-z\` and \`-d\` settings that load code, such as \`auto_prepend_file\` and
  \`extension\`;
- \`php -S\` bound to an address other than loopback;
- Laravel work with \`--force\`, \`--env\` or a \`production\` argument, and \`tinker\`;
- \`sail share\`;
- a file outside the approved folders, or a protected one such as \`.env\`, named
  by any tool but Sail. Words are checked as paths, so absolute paths inside
  the project run. An attached option value such as \`--config=/x\` asks when it
  is absolute or starts with \`~\` or \`..\`; write \`--config x\` instead.

An inline \`PHPRC\`, \`PHP_INI_SCAN_DIR\`, \`COMPOSER\`, \`COMPOSER_VENDOR_DIR\` or
\`COMPOSER_BIN_DIR\` assignment asks. A value already in the environment isn't
checked. A PHPUnit path that resolves outside \`vendor/\` asks, and destructive
Artisan commands such as \`migrate:fresh\` keep their decision, as in 0.1.3.

Retained fixtures for commands that now run, such as bare \`composer show\` and
\`php artisan test\`, expect the new decision.

Sources: [PHP command line options](https://www.php.net/manual/en/features.commandline.options.php),
[Composer command-line interface](https://getcomposer.org/doc/03-cli.md) and
[Artisan](https://laravel.com/docs/artisan).

Generate with \`npm run build:pack -- php\`. Validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/php-risk-review.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const name of await caseFileNames(previous)) await writeFile(new URL(name, candidate), await retainedCases(name));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await phpRiskReviewPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await phpRiskReviewInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(riskReviewCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
