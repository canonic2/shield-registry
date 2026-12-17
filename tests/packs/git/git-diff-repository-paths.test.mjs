// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {diffRepositoryPathRevision, gitDiffRepositoryPathFixtureCases, gitDiffRepositoryPathPack,
  noIndexStatRevision} from '../../../src/packs/git/build-allow-by-default.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {digest} from '../../../src/registry/registry-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {caseFileNames, splitCaseFiles} from '../../../src/validation/fixture-files.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(diffRepositoryPathRevision);
const previous = directory(noIndexStatRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));

test('Git diff repository paths add only the diff rules and their fixtures', async () => {
  const pack = read(current, 'pack.yml');
  assert.deepEqual(pack, await gitDiffRepositoryPathPack());
  const all = gitDiffRepositoryPathFixtureCases();
  const fixtures = splitCaseFiles({schema_version: 1, cases: all});
  assert.ok(fixtures.length > 1, 'fixtures exceed one document');
  assert.deepEqual(await caseFileNames(current), fixtures.map(([file]) => file));
  for (const [file, document] of fixtures)
    assert.equal(readFileSync(new URL(file, current), 'utf8'), JSON.stringify(document, null, 2) + '\n', file);
  const old = read(previous, 'pack.yml');
  assert.deepEqual(pack.rules.slice(0, -2), old.rules);
  assert.deepEqual(pack.rules.slice(-2).map(rule => rule.id), ['diff-repository-paths', 'diff-gitfile']);
  for (const key of ['invocations', 'preconditions', 'command_sets', 'directory_options', 'capabilities', 'engines'])
    assert.deepEqual(pack[key], old[key], key);
  const previousCases = read(previous, 'cases.json').cases;
  assert.deepEqual(all.slice(0, previousCases.length), previousCases);
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  const validate = schemaValidator(schema);
  for (const document of [pack, ...fixtures.map(([, document]) => document)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${diffRepositoryPathRevision}/pack.yml`).length, 1);
});

test('Git preserves the authenticated 0.13.1 release', async () => {
  const published = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(pack => pack.id === 'canonic/git' && pack.version === noIndexStatRevision);
  assert.ok(entry, `authenticated Git ${noIndexStatRevision} release`);
  assert.equal(digest(readFileSync(new URL('pack.yml', previous))), entry.sha256);
});

function checkCases(cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', new URL('pack.yml', current).pathname, '--cases', cases], {
    cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024,
  });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
}

test('Production Shield decides the Git diff repository path cases and the retained cases',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    for (const file of await caseFileNames(current))
      checkCases(new URL(file, current).pathname, new URL('../../..', import.meta.url).pathname);
  });

// The reported layout keeps a repository's Git directory in a subfolder of the
// project and names it from the project root.
test('Production Shield resolves the reported Git directory layouts for diff',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const fixture = realpathSync(mkdtempSync(join(tmpdir(), 'shield-git-diff-paths-')));
    t.after(() => rmSync(fixture, {recursive: true, force: true}));
    const project = join(fixture, 'project');
    const outside = join(fixture, 'outside');
    const nested = join(project, 'meta', 'acme', '.git');
    mkdirSync(nested, {recursive: true});
    mkdirSync(join(project, 'scripts'));
    mkdirSync(join(project, 'linked'));
    mkdirSync(join(project, 'escaping'));
    mkdirSync(outside);
    writeFileSync(join(project, 'linked', '.git'), `gitdir: ${nested}\n`);
    writeFileSync(join(project, 'escaping', '.git'), `gitdir: ${outside}\n`);
    const options = ['diff', '--no-ext-diff', '--no-textconv'];
    const cases = [
      ['nested-check', ['--git-dir=meta/acme/.git', '--work-tree=.', ...options, '--check'], 'allow'],
      ['nested-stat', ['--git-dir=meta/acme/.git', '--work-tree=.', ...options, '--stat'], 'allow'],
      ['absolute-nested', [`--git-dir=${nested}`, `--work-tree=${project}`, ...options, '--check'], 'allow'],
      ['chdir-nested', ['-C', 'scripts', '--git-dir=../meta/acme/.git', '--work-tree=..', ...options, '--stat'], 'allow'],
      ['gitfile-inside', ['--git-dir=linked/.git', '--work-tree=.', ...options, '--check'], 'ask'],
      ['gitfile-outside', ['--git-dir=escaping/.git', '--work-tree=.', ...options, '--check'], 'ask'],
      ['outside', [`--git-dir=${outside}`, '--work-tree=.', ...options, '--check'], 'ask'],
      // A nested Git folder inside the working folder is dropped as a selector
      // (0.12.5), so output takes the plain command's writable-scope check.
      ['nested-output-inside', ['--git-dir=meta/acme/.git', '--work-tree=.', 'diff', '--output=review.diff'], 'allow'],
      ['nested-output-outside', ['--git-dir=meta/acme/.git', '--work-tree=.', 'diff', '--output=../review.diff'], 'ask'],
      ['nested-external-diff', ['--git-dir=meta/acme/.git', '--work-tree=.', 'diff', '--ext-diff'], 'ask'],
    ].map(([name, args, expected]) => ({name, profile: 'recommended', argv: ['git', ...args], expected}));
    cases.push({name: 'nested-check-strict', profile: 'strict',
      argv: ['git', '--git-dir=meta/acme/.git', '--work-tree=.', ...options, '--check'], expected: 'ask'});
    const file = join(fixture, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
    checkCases(file, project);
  });
