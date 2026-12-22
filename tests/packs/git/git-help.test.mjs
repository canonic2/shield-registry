import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, directory, groups, guide, helpPack, helpRules, previous, shortHelp, version}
  from '../../../src/packs/git/build-help.mjs';
import {helpCases} from '../../../src/packs/git/help-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const root = new URL('../../../', import.meta.url);
const read = (name, base = directory) => readFileSync(new URL(name, base));
const json = (name, base) => JSON.parse(read(name, base));

test('the candidate only adds help rules to 0.14.0 and narrows reflog-destruction', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await helpPack());
  const old = json('pack.yml', previous);
  const changed = old.rules.find(rule => rule.id === 'reflog-destruction');
  changed.conditions.arguments = {kind: 'prefix', values: ['reflog', {one_of: ['delete', 'drop', 'expire']}]};
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, old.rules.length)}, old);
  assert.deepEqual(pack.rules.slice(old.rules.length), helpRules);
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, pack.rules.length);

  assert.equal(read('README.md').toString(), guide());
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  assert.deepEqual(files.slice(0, -1).map(([, document]) => document), await caseDocuments(previous));
  assert.deepEqual(files.at(-1)[1], helpCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('release.json', root);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/git/${version}/pack.yml`).length, 1);
});

// The rules rest on Git printing usage and stopping, so ask the installed Git.
test('installed Git prints help for the allowed forms and changes nothing', t => {
  const repo = mkdtempSync(join(tmpdir(), 'git-help-'));
  t.after(() => rmSync(repo, {recursive: true, force: true}));
  const env = {PATH: process.env.PATH, HOME: repo, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_PAGER: 'cat', LC_ALL: 'C', GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.invalid'};
  const git = (...args) => spawnSync('git', args, {cwd: repo, env, input: '', encoding: 'utf8', timeout: 10_000});
  assert.equal(git('init', '--quiet').status, 0);
  writeFileSync(join(repo, 'tracked'), 'one\n');
  assert.equal(git('add', 'tracked').status, 0);
  assert.equal(git('commit', '--quiet', '-m', 'one').status, 0);
  writeFileSync(join(repo, 'untracked'), 'two\n');
  const state = () => readdirSync(repo, {recursive: true}).sort()
    .map(name => { try { return [name, readFileSync(join(repo, name), 'hex')]; } catch { return [name]; } });
  const before = state();

  const subcommands = {bundle: ['create', 'unbundle'], 'commit-graph': ['write'], config: ['list', 'set', 'unset', 'edit'],
    hook: ['run'], maintenance: ['run', 'start', 'register'], 'multi-pack-index': ['write', 'expire', 'repack'],
    notes: ['add', 'remove', 'prune'], reflog: ['show', 'list', 'exists', 'expire', 'delete'], refs: ['migrate', 'verify'],
    remote: ['add', 'remove', 'prune', 'set-url'], rerere: ['clear', 'gc'], 'sparse-checkout': ['set', 'disable'],
    stash: ['push', 'pop', 'drop', 'clear'], submodule: ['deinit', 'update', 'foreach'], worktree: ['add', 'remove', 'prune']};
  assert.deepEqual(Object.keys(subcommands).sort(), [...groups].sort());
  const forms = [...shortHelp.map(command => [command, '-h']),
    ...Object.entries(subcommands).flatMap(([group, names]) => names.flatMap(name => [[group, name, '--help'], [group, name, '-h']]))];
  const unknown = [];
  for (const args of forms) {
    const result = git(...args);
    assert.equal(result.error, undefined, args.join(' '));
    const output = result.stdout + result.stderr;
    // An older Git may lack a command; it must still change nothing.
    if (!/usage: /i.test(output)) unknown.push(`${args.join(' ')}: ${output.trim().split('\n')[0]}`);
  }
  assert.deepEqual(unknown, []);
  assert.deepEqual(state(), before);
});

// Local releases supply Shield. CI runs the checks above.
test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = (await caseFileNames(directory)).map(file => fileURLToPath(new URL(file, directory)));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), files,
    {cwd: fileURLToPath(root)});
  assert.equal(count, files.reduce((total, file) => total + JSON.parse(readFileSync(file)).cases.length, 0));
});
