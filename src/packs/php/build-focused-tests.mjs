// PHP 0.1.2: test commands that only had the pack's fallback review.
//
// - `php artisan test` had no regular rule, so Baseline's fallback denied it.
//   It now gets the review that PHPUnit, Pest and ParaTest get (issue #87).
// - A PHPUnit run of named project test files through Composer's runner is
//   routine verification, so Loose and Recommended allow it (issue #86).
//   A runner path that resolves to a program outside `vendor/` asks instead.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {focusedTestCases} from './focused-test-cases.mjs';

export const version = '0.1.2';
export const previous = packDirectory('php', '0.1.1');
export const candidate = packDirectory('php', version);
export const addedRules = ['php-artisan-test', 'artisan-test', 'phpunit-focused-files', 'phpunit-outside-vendor'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// PHPUnit accepts unique prefixes of its options, so an option outside this list,
// such as `--boot`, can stand for one that loads code or writes a file. Those
// keep the execution review.
const issues = ['deprecation', 'notice', 'warning', 'risky', 'skipped', 'incomplete'];
const grammar = {kind: 'options', prefix: [],
  flags: ['--no-coverage', '--no-configuration', '--no-extensions', '--no-logging', '--do-not-cache-result', '--process-isolation',
    '--no-output', '--no-progress', '--no-results', '--testdox', '--teamcity', '--debug', '--with-telemetry', '--reverse-list',
    '--list-tests', '--list-suites', '--resolve-dependencies', '--ignore-dependencies', '--random-order', '--reverse-order',
    '--stop-on-defect', '--stop-on-error', '--stop-on-failure', ...issues.map(name => `--stop-on-${name}`),
    ...issues.map(name => `--fail-on-${name}`), '--fail-on-empty-test-suite', '--fail-on-all-issues', '--do-not-fail-on-empty-test-suite',
    ...['incomplete', 'skipped', 'deprecations', 'notices', 'warnings', 'errors', 'all-issues'].map(name => `--display-${name}`)],
  values: ['--filter', '--exclude-filter', '--testsuite', '--exclude-testsuite', '--group', '--exclude-group', '--covers', '--uses',
    '--order-by', '--random-order-seed', '--columns'],
  optional_values: ['--colors'],
  operands: {match: {regex: String.raw`[^-\x00\r\n][^\x00\r\n]*\.php`}, min: 1, max: 64}};

export async function phpFocusedTestsPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.engines.shield = '>=0.73.0, <1.0.0';
  pack.capabilities = [...new Set([...pack.capabilities, 'argument-path-file-kind-v1', 'environment-unset-or-empty-v1',
    'executable-location-v1', 'access-paths-v1', 'negated-selectors-v1'])];
  const find = id => pack.rules.find(rule => rule.id === id);
  const runner = find('phpunit-review');
  const lint = find('php-isolated-lint-n');
  const review = (id, source, values) => ({id, conditions: {domain: 'argv', executable: find(source).conditions.executable,
    arguments: {kind: 'prefix', values}}, decision: runner.decision,
  reason: 'Review execution of Laravel tests, the booted application, service providers and project dependencies.'});
  pack.rules.push(
    review('php-artisan-test', 'php-review', [{one_of: ['artisan', './artisan']}, 'test']),
    review('artisan-test', 'artisan-review', ['test']),
    {id: 'phpunit-focused-files', decision: {loose: 'allow', recommended: 'allow', strict: 'deny'},
      reason: 'Run the named project test files with the project’s Composer PHPUnit.',
      conditions: {domain: 'argv', executable: {one_of: ['vendor/bin/phpunit', './vendor/bin/phpunit']},
        cwd: {within: {root: 'project'}}, arguments: grammar,
        // Both variables select php.ini files, which can preload code.
        environment: {unset_or_empty: ['PHPRC', 'PHP_INI_SCAN_DIR']},
        argument_paths: {grammar, operands: {kind: 'file', path: {within: {root: 'project'},
          exclude: lint.requirements.argument_paths.operands.path.exclude}}}}});
  // Shield accepts a resolved executable location only in rules that never
  // allow. Composer installs resolve inside a vendor folder, through its proxy
  // script or a link, so only a runner replaced by another program asks. The
  // same conditions plus the location outrank the allowance.
  const focused = find('phpunit-focused-files');
  pack.rules.push({...structuredClone(focused), id: 'phpunit-outside-vendor', decision: runner.decision,
    reason: 'Review a PHPUnit path that resolves to a program outside the vendor folder.',
    conditions: {...structuredClone(focused.conditions), executable_location: {path: {within: {root: 'read'},
      match: {not: {regex: '(?s)(?:.*/)?vendor/.*'}}}}}});
  return pack;
}

export async function phpFocusedTestsInventory() {
  const inventory = await read('commands.json');
  const add = (name, id) => inventory.commands.find(command => command.name === name).rule_ids.push(id);
  add('php', 'php-artisan-test');
  add('artisan', 'artisan-test');
  add('phpunit', 'phpunit-focused-files');
  add('phpunit', 'phpunit-outside-vendor');
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# PHP, Composer and Laravel permissions ${version}

Requires Shield \`>=0.73.0, <1.0.0\`.

## Focused PHPUnit runs

Loose and Recommended allow the project's Composer PHPUnit to run named test
files. Strict denies it.

\`\`\`sh
vendor/bin/phpunit --no-coverage tests/ExampleTest.php
./vendor/bin/phpunit --filter testExample tests/ExampleTest.php
\`\`\`

Run it from a folder inside the project. Each operand must be an existing
\`.php\` file inside the project and outside protected paths such as \`.env\` and
\`.git\`. \`PHPRC\` and \`PHP_INI_SCAN_DIR\` must be unset or empty. Options that
select tests, order them, stop early or change console output are allowed.

The test files, the project's PHPUnit configuration and the bootstrap code it
names run with your permissions. Use Strict for a project whose code you don't
trust.

Composer's \`vendor/bin/phpunit\` is a script or a link inside \`vendor/\`, and both
forms run. If the path resolves to a program in an approved folder but outside
any \`vendor/\` folder, the run asks. Shield doesn't check who installed the
runner, and it doesn't detect a link to a program outside every approved folder.

Runs without a test file, folders, \`phpunit\` from \`PATH\`, and options that load
code or write files still ask, such as \`--bootstrap\`, \`--configuration\`,
\`--extension\`, \`-d\`, \`--coverage-html\` and \`--log-junit\`.

## Laravel tests

\`php artisan test\` and \`./artisan test\` ask in Loose and Recommended, with or
without a filter, alongside Baseline. Strict denies them. Commands that delete
data, such as \`php artisan migrate:fresh\`, keep their decision.

Other decisions follow [0.1.1](../0.1.1/README.md).

Generate with \`npm run build:pack -- php\`. Validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/php-focused-tests.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await phpFocusedTestsPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await phpFocusedTestsInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(focusedTestCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
