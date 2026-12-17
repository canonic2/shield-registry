// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {acceptingRules, candidate, casesFile, gitFileSelectorsPack, noIndexMessage, previous, removedRules, version} from '../../../src/packs/git/build-git-file-selectors.mjs';
import {gitFileProjectCases, gitFileSelectorCases, missingGateDirectory, withMissingGateDirectory} from '../../../src/packs/git/git-file-selector-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));
const registry = fileURLToPath(new URL('../../..', import.meta.url));

test('Git file selections replace only the Git-file review rules', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await gitFileSelectorsPack());
  const old = json('pack.yml', previous);
  const accepted = new Set(acceptingRules);
  assert.deepEqual(old.rules.filter(rule => !pack.rules.some(kept => kept.id === rule.id)).map(rule => rule.id),
    removedRules);
  for (const rule of pack.rules) {
    const original = structuredClone(old.rules.find(entry => entry.id === rule.id));
    if (accepted.has(rule.id)) original.requirements.argument_paths.options['--git-dir'].accept = 'verified_main_checkout';
    assert.deepEqual(rule, original, rule.id);
  }
  // No-index gates gain one recursive branch per file branch and a new message.
  const preconditions = pack.preconditions.map((gate, index) => {
    const before = old.preconditions[index];
    if (!/^no-index-stat-files-\d+$/.test(gate.id)) return gate;
    const added = gate.requires_any.slice(before.requires_any.length);
    assert.deepEqual(gate.requires_any.slice(0, before.requires_any.length), before.requires_any, gate.id);
    assert.deepEqual(added.map(branch => branch.argument_paths.operands.recursive), [true, true], gate.id);
    assert.deepEqual(added.map(branch => branch.argument_paths.grammar), before.requires_any.slice(0, 2)
      .map(branch => branch.argument_paths.grammar), gate.id);
    assert.ok(added.every(branch => !('kind' in branch.argument_paths.operands)), gate.id);
    assert.equal(gate.on_unmet.message, noIndexMessage);
    return before;
  });
  assert.equal(pack.preconditions.filter(gate => /^no-index-stat-files-\d+$/.test(gate.id)).length, 15);
  assert.deepEqual({...pack, version: old.version, rules: old.rules, engines: old.engines,
    capabilities: old.capabilities, preconditions}, old);
  assert.equal(pack.engines.shield, '>=0.83.0, <1.0.0');
  assert.ok(pack.capabilities.includes('argument-path-git-file-v1'));
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/git/${version}/pack.yml`).length, 1);
});

test('retained Git fixtures change only the missing Gate directory cases', async () => {
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const changed = new Set();
  for (const name of retained) {
    const before = json(name, previous);
    const after = json(name);
    assert.deepEqual(after, withMissingGateDirectory(structuredClone(before)), name);
    before.cases.forEach((entry, index) => {
      if (entry.expected === after.cases[index].expected) return;
      assert.deepEqual([entry.expected, after.cases[index].expected, entry.profile === 'strict'], ['allow', 'ask', false], entry.name);
      changed.add(entry.name.replace(/-(loose|recommended)$/, ''));
    });
  }
  assert.deepEqual([...changed].sort(), [...missingGateDirectory].sort());
  assert.deepEqual(json(await casesFile()), {schema_version: 1, cases: gitFileSelectorCases()});
});

// The failures of one fixture file, or the whole report when Shield refused it.
function failures(cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  if (!report.cases) return [`${cases}: ${JSON.stringify(report)}${result.stderr}`];
  return report.cases.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
}

test('Shield decides every retained and new Git case', {skip: !process.env.SHIELD_BINARY}, async () => {
  const failed = (await caseFileNames(candidate)).reverse().flatMap(name => failures(path(name), registry));
  assert.deepEqual(failed, []);
});

const git = (cwd, ...args) => {
  const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args],
    {cwd, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
};

test('Shield follows worktree Git files in a Gate-like checkout', {skip: !process.env.SHIELD_BINARY}, t => {
  const fixture = realpathSync(mkdtempSync(join(tmpdir(), 'shield-git-file-')));
  t.after(() => rmSync(fixture, {recursive: true, force: true}));
  const project = join(fixture, 'project');
  const outside = join(fixture, 'outside');
  for (const [root, name] of [[project, 'repo'], [outside, 'repo']]) {
    mkdirSync(join(root, name), {recursive: true});
    git(join(root, name), 'init', '-q');
    git(join(root, name), 'commit', '-q', '--allow-empty', '-m', 'Initial commit');
  }
  mkdirSync(join(project, '.gate', 'repos'), {recursive: true});
  git(join(project, 'repo'), 'worktree', 'add', '-q', '--detach', join(project, '.gate', 'worktrees-public', 'wt'));
  symlinkSync('../worktrees-public/wt', join(project, '.gate', 'repos', 'public'));
  git(join(outside, 'repo'), 'worktree', 'add', '-q', '--detach', join(project, 'external'));
  mkdirSync(join(project, 'forged'));
  writeFileSync(join(project, 'forged', '.git'), `gitdir: ${join(project, 'repo', '.git', 'worktrees', 'wt')}\n`);
  mkdirSync(join(project, 'stray'));
  writeFileSync(join(project, 'stray', '.git'), `gitdir: ${join(outside, 'repo', '.git')}\n`);
  for (const name of ['old', 'new']) {
    mkdirSync(join(project, name));
    writeFileSync(join(project, name, 'app.js'), `export const name = '${name}';\n`);
  }
  writeFileSync(join(project, '.env'), 'TOKEN=placeholder\n');
  mkdirSync(join(project, '.shield'));
  writeFileSync(join(project, '.shield', 'config.yml'), 'packs: []\n');
  mkdirSync(join(project, 'linked'));
  symlinkSync(outside, join(project, 'linked', 'outside'));
  const cases = join(fixture, 'cases.json');
  writeFileSync(cases, JSON.stringify({schema_version: 1, cases: gitFileProjectCases(project)}));
  assert.deepEqual(failures(cases, project), []);
});
