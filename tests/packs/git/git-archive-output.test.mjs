// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {archiveOutputRevision, gateRebaseRevision, gitArchiveOutputFixtureCases,
  gitArchiveOutputPack} from '../../../src/packs/git/build-allow-by-default.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {digest} from '../../../src/registry/registry-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(archiveOutputRevision);
const previous = directory(gateRebaseRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));

test('Git archive output changes only the archive rule and its fixtures', async () => {
  const pack = read(current, 'pack.yml');
  assert.deepEqual(pack, await gitArchiveOutputPack());
  assert.deepEqual(read(current, 'cases.json'), {schema_version: 1, cases: gitArchiveOutputFixtureCases()});
  const old = read(previous, 'pack.yml');
  assert.deepEqual(pack.rules, old.rules.filter(rule => rule.id !== 'archive-output'));
  assert.deepEqual(pack.preconditions.slice(0, old.preconditions.length), old.preconditions);
  assert.ok(pack.preconditions.slice(old.preconditions.length).every(row => row.id.startsWith('archive-output-scope-')));
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  assert.deepEqual(pack.directory_options, [...old.directory_options,
    {executable: 'git', option: '--git-dir', paths: 'selector'},
    {executable: 'git', option: '--work-tree', paths: 'unchanged'}]);
  const validate = schemaValidator(schema);
  for (const document of [pack, read(current, 'cases.json')])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${archiveOutputRevision}/pack.yml`).length, 1);
});

test('Git preserves the authenticated previous release', async () => {
  const published = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(pack => pack.id === 'canonic/git' && pack.version === gateRebaseRevision);
  assert.ok(entry, `authenticated Git ${gateRebaseRevision} release`);
  assert.equal(digest(readFileSync(new URL('pack.yml', previous))), entry.sha256);
});

function checkCases(cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', new URL('pack.yml', current).pathname, '--cases', cases], {
    cwd, encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024,
  });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
}

test('Production Shield decides archive output and the retained cases across profiles',
  {skip: !process.env.SHIELD_BINARY}, () => checkCases(new URL('cases.json', current).pathname));

test('A relative archive destination resolves from the -C folder',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-git-archive-'));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    mkdirSync(join(project, 'meta', 'acme'), {recursive: true});
    const commands = [
      ['directory-inside', 'git -C meta/acme archive -o ../acme.tar HEAD', 'allow'],
      ['directory-escape', 'git -C meta/acme archive -o ../../../acme.tar HEAD', 'ask'],
    ];
    const cases = commands.map(([name, source, expected]) => ({name, profile: 'recommended', expected,
      input: {kind: 'shell', dialect: 'posix', dialect_version: null, original_input: {}, source}}));
    const file = join(project, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
    checkCases(file, project);
  });

test('A repository selector inside the working folder takes the plain command decision',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-git-selector-'));
    const elsewhere = mkdtempSync(join(tmpdir(), 'shield-git-elsewhere-'));
    t.after(() => {
      rmSync(project, {recursive: true, force: true});
      rmSync(elsewhere, {recursive: true, force: true});
    });
    mkdirSync(join(project, 'meta', 'acme', '.git'), {recursive: true});
    mkdirSync(join(project, 'linked'));
    writeFileSync(join(project, 'linked', '.git'), `gitdir: ${join(elsewhere, '.git')}\n`);
    const selected = '--git-dir=meta/acme/.git --work-tree=.';
    const commands = [
      ['selector-archive', `git ${selected} archive -o acme.tar HEAD`, ['allow', 'allow', 'ask']],
      ['selector-status', 'git --git-dir=meta/acme/.git status --short', ['allow', 'allow', 'allow']],
      ['selector-separate', 'git --git-dir meta/acme/.git --work-tree . diff --stat', ['allow', 'allow', 'allow']],
      // The plain command's own review still applies.
      ['selector-reset', `git ${selected} reset --hard`, ['ask', 'ask', 'deny']],
      ['selector-gitfile', 'git --git-dir=linked/.git status', null],
      ['selector-missing', 'git --git-dir=missing/.git status', null],
      ['selector-outside', `git --git-dir=${join(elsewhere, '.git')} status`, null],
      ['selector-other-tree', 'git --git-dir=meta/acme/.git --work-tree=meta/acme status', null],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) => commands
      .filter(([, , decisions]) => decisions)
      .map(([name, source, decisions]) => ({name: `${name}-${profile}`, profile, expected: decisions[index],
        input: {kind: 'shell', dialect: 'posix', dialect_version: null, original_input: {}, source}})));
    const file = join(project, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
    checkCases(file, project);
    // Unverified selectors keep the command as written, so they never take
    // the plain command's Allow.
    for (const [name, source] of commands.filter(([, , decisions]) => !decisions)) {
      const refused = {schema_version: 1, cases: [{name, profile: 'loose', expected: 'allow',
        input: {kind: 'shell', dialect: 'posix', dialect_version: null, original_input: {}, source}}]};
      writeFileSync(file, JSON.stringify(refused));
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
        '--pack', new URL('pack.yml', current).pathname, '--cases', file], {cwd: project, encoding: 'utf8', timeout: 60_000});
      assert.notEqual(result.status, 0, `${name} must not be allowed: ${result.stdout}`);
    }
  });
