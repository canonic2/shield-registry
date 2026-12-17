// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {gateRebaseRevision, gitGateRebaseFixtureCases, gitGateRebasePack,
  treeRepositoryPathRevision} from '../../../src/packs/git/build-allow-by-default.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {digest} from '../../../src/registry/registry-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(gateRebaseRevision);
const previous = directory(treeRepositoryPathRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));

test('Git Gate rebase exports the literal Codex prefix only in allowing profiles', async () => {
  const pack = read(current, 'pack.yml');
  const cases = read(current, 'cases.json');
  const old = read(previous, 'pack.yml');
  assert.deepEqual(pack, await gitGateRebasePack());
  assert.deepEqual(cases, {schema_version: 1, cases: gitGateRebaseFixtureCases()});
  assert.deepEqual(pack.rules.slice(0, -1), old.rules);
  const previousCases = read(previous, 'cases.json').cases;
  assert.deepEqual(cases.cases.slice(0, previousCases.length), previousCases);
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  const rule = pack.rules.at(-1);
  assert.deepEqual(rule.agents.codex.prefixes, [['git', '-C', '.gate/repos/public', 'rebase', '--onto']]);
  assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'});
  const validate = schemaValidator(schema);
  for (const document of [pack, cases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${gateRebaseRevision}/pack.yml`).length, 1);
});

test('Git preserves the authenticated previous release and its companion files', async () => {
  const published = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(pack => pack.id === 'canonic/git' && pack.version === treeRepositoryPathRevision);
  assert.ok(entry, `authenticated Git ${treeRepositoryPathRevision} release`);
  assert.equal(digest(readFileSync(new URL('pack.yml', previous))), entry.sha256);
  for (const name of ['pack.yml', 'cases.json', 'commands.json', 'README.md', 'LICENSE'])
    assert.deepEqual(readFileSync(new URL(name, previous)),
      readFileSync(new URL(`packs/canonic/git/${treeRepositoryPathRevision}/${name}`, published)), name);
});

function checkCases(cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', new URL('pack.yml', current).pathname, '--cases', cases], {
    cwd, encoding: 'utf8', timeout: 30_000, maxBuffer: 16 * 1024 * 1024,
  });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
}

test('Production Shield decides the Gate rebase and retained cases across profiles',
  {skip: !process.env.SHIELD_BINARY}, () => checkCases(new URL('cases.json', current).pathname));

test('Production Shield checks the Gate repository path and cwd in shell requests',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const fixture = mkdtempSync(join(tmpdir(), 'shield-git-gate-rebase-'));
    t.after(() => rmSync(fixture, {recursive: true, force: true}));
    const file = join(fixture, 'cases.json');
    const outside = join(fixture, 'external-repository');
    mkdirSync(outside);
    for (const [name, expected] of [['inside', 'allow'], ['outside', 'ask'], ['protected', 'ask']]) {
      const project = join(fixture, name);
      const repos = join(project, '.gate', 'repos');
      mkdirSync(repos, {recursive: true});
      if (name === 'inside') {
        mkdirSync(join(repos, 'public'));
      } else {
        const target = name === 'protected' ? join(project, '.shield') : outside;
        if (name === 'protected') mkdirSync(target);
        symlinkSync(target, join(repos, 'public'), 'junction');
      }
      const source = 'git -C .gate/repos/public rebase --onto main old-base topic';
      const input = {kind: 'shell', dialect: 'posix', dialect_version: null, original_input: {}, source};
      const cases = [{name, profile: 'recommended', expected, input}];
      if (name === 'inside') {
        cases.push({name: 'different-cwd', profile: 'recommended', expected: 'ask',
          input: {...input, source: `cd .gate && ${source}`}});
      }
      writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
      checkCases(file, project);
    }
  });
