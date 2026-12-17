// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';
import {cdRelease, destination, guide, previous, retained, version} from '../../../src/packs/baseline/build-cd.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const fixtureNames = ['cases.json', 'cases-2.json', 'cases-3.json', 'cases-4.json', 'cases-5.json'];

function assertDecisions(args, count, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', ...args],
    {cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
  assert.equal(report.cases.length, count);
}

test('Baseline cd candidate is reproducible, adds only cd and retains signed artifacts', async () => {
  const publicDirectory = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(row => row.id === 'canonic/baseline' && row.version === '0.21.4');
  assert.ok(entry, 'Missing published Baseline 0.21.4');
  const published = new URL('.', new URL(entry.path, publicDirectory));
  for (const name of ['pack.yml', 'README.md', 'commands.json', ...retained]) {
    assert.deepEqual(read(name, previous), read(name, published), name);
  }
  for (const name of retained) assert.deepEqual(read(name), read(name, previous), name);
  for (const [name, document] of Object.entries(await cdRelease())) assert.deepEqual(json(name), document, name);
  assert.equal(read('README.md').toString(), guide);
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter(rule => rule.id !== 'navigate-cd'), old.rules);
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, old);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtureNames]) assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

test('Production Shield admits Baseline 0.21.5 and checks all decision fixtures',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    for (const name of fixtureNames) {
      const cases = baselinePreviewCasesPath(t, fileURLToPath(new URL(name, destination)));
      assertDecisions(['--pack', pack, '--cases', cases], json(name).cases.length);
    }
  });

test('cd allows approved writable folders and asks for any other folder',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const cwd = mkdtempSync(join(tmpdir(), 'shield-baseline-cd-'));
    t.after(() => rmSync(cwd, {recursive: true, force: true}));
    mkdirSync(join(cwd, 'packages', 'acme'), {recursive: true});
    writeFileSync(join(cwd, 'README.md'), 'Acme\n');

    const all = decision => [decision, decision, decision];
    const commands = [
      ['into-package', 'cd packages/acme', all('allow')],
      ['into-package-absolute', `cd ${join(cwd, 'packages', 'acme')}`, all('allow')],
      ['into-project-root', `cd ${cwd}`, all('allow')],
      ['physical', 'cd -P packages', all('allow')],
      // `..` resolves lexically under -L and through links under -P, so the
      // path check does not place it.
      ['up-and-back', 'cd packages/acme/..', all('ask')],
      // Later commands would run from these folders.
      ['outside', 'cd ..', all('ask')],
      ['system', 'cd /etc', all('ask')],
      ['git-metadata', 'cd .git', all('ask')],
      ['home', 'cd', all('ask')],
      ['previous', 'cd -', all('ask')],
      ['two-folders', 'cd packages README.md', all('ask')],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
      commands.map(([name, source, decisions]) => ({name: `${name}-${profile}`, profile,
        expected: decisions[index], input: {kind: 'shell', source, dialect: 'bash', original_input: {}}})));
    const path = join(cwd, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    assertDecisions(['--pack', fileURLToPath(new URL('pack.yml', destination)), '--cases', path], cases.length, cwd);
  });
