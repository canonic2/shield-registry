// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {archiveOutputRevision, gitNoIndexStatPack, gitVersionControlFixtureCases, gitVersionControlPack,
  noIndexStatRevision, versionControlRevision} from '../../../src/packs/git/build-allow-by-default.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {digest} from '../../../src/registry/registry-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(versionControlRevision);
const previous = directory(archiveOutputRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));

test('Git version control changes only amend, push and their fixtures', async () => {
  const pack = read(current, 'pack.yml');
  assert.deepEqual(pack, await gitVersionControlPack());
  assert.deepEqual(read(current, 'cases.json'), {schema_version: 1, cases: gitVersionControlFixtureCases()});
  const old = read(previous, 'pack.yml');
  // remote-program gains the long-option abbreviations Git accepts.
  const changed = new Set(['review-commit-amend', 'forced-or-deleting-push', 'remote-program']);
  assert.equal(pack.rules.some(rule => rule.id === 'review-commit-amend'), false);
  assert.deepEqual(pack.rules.filter(rule => !changed.has(rule.id) && rule.id !== 'publish'),
    old.rules.filter(rule => !changed.has(rule.id)));
  assert.deepEqual(pack.preconditions.slice(0, old.preconditions.length), old.preconditions);
  assert.ok(pack.preconditions.slice(old.preconditions.length).every(row => row.id.startsWith('leased-push-branch-')));
  assert.equal(pack.command_sets['baseline-1'].push, undefined);
  assert.deepEqual(pack.command_sets.publish, {push: 'pub-push'});
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  const validate = schemaValidator(schema);
  for (const document of [pack, read(current, 'cases.json')])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${versionControlRevision}/pack.yml`).length, 1);
});

test('Git preserves the authenticated previous release', async () => {
  const published = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(pack => pack.id === 'canonic/git' && pack.version === archiveOutputRevision);
  assert.ok(entry, `authenticated Git ${archiveOutputRevision} release`);
  assert.equal(digest(readFileSync(new URL('pack.yml', previous))), entry.sha256);
});

test('Production Shield decides amend, push, leased rewrites and the retained cases across profiles',
  {skip: !process.env.SHIELD_BINARY}, () => {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', new URL('pack.yml', current).pathname, '--cases', new URL('cases.json', current).pathname], {
      encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024,
    });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
  });

test('Git checks the reported Gate commands and no-index comparisons',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const candidate = directory(noIndexStatRevision);
    const pack = read(candidate, 'pack.yml');
    assert.deepEqual(pack, await gitNoIndexStatPack());
    const validate = schemaValidator(schema);
    assert.equal(validate(pack), true, JSON.stringify(validate.errors));
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'git-reported-prompts-')));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    const cases = join(root, 'cases.json');
    const gate = ['--git-dir=.gate/repos/public/.git', '--work-tree=.'];
    const stat = ['diff', '--no-index', '--stat', '--no-ext-diff', '--no-textconv'];
    const folder = join(root, 'packs');
    mkdirSync(folder);
    for (const name of ['first.yml', 'second.yml']) writeFileSync(join(folder, name), name);
    const requests = [
      ['gate-log', [...gate, 'log', '-8', '--oneline'], 'allow'],
      ['gate-explicit-rebase', [...gate, 'rebase', 'origin/staging'], 'ask'],
      ['no-index-stat', ['diff', '--no-index', '--stat', 'first.yml', 'second.yml'], 'ask'],
      ['no-index-stat-chdir', ['-C', 'packs', 'diff', '--no-index', '--stat', 'first.yml', 'second.yml'], 'ask'],
      ['bounded-absolute-stat', [...stat, join(folder, 'first.yml'), join(folder, 'second.yml')], 'allow'],
      ['bounded-stat-chdir', ['-C', 'packs', ...stat, 'first.yml', 'second.yml'], 'allow'],
      ['bounded-stat-directory', [...stat, 'packs', 'packs/first.yml'], 'ask'],
      ['bounded-stat-outside', [...stat, '../first.yml', 'packs/second.yml'], 'ask'],
      ['bounded-stat-output', [...stat, '--output=report', 'packs/first.yml', 'packs/second.yml'], 'ask'],
      ['bounded-stat-external-diff', [...stat, '--ext-diff', 'packs/first.yml', 'packs/second.yml'], 'ask'],
    ];
    writeFileSync(cases, JSON.stringify({schema_version: 1, cases: [
      ...requests.map(([name, args, expected]) => ({
        name, profile: 'recommended', argv: ['git', ...args], expected,
      })),
      {name: 'bounded-stat-strict', profile: 'strict',
        argv: ['git', ...stat, 'packs/first.yml', 'packs/second.yml'], expected: 'ask'},
    ]}));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', new URL('pack.yml', candidate).pathname, '--cases', cases],
      {cwd: root, encoding: 'utf8', timeout: 60_000});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
  });
