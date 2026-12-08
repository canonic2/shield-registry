import assert from 'node:assert/strict';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {checkPending} from '../scripts/registry-release.mjs';
import {selectTests} from '../scripts/test-selection.mjs';

const sources = new Map([
  ['scripts/shared.mjs', 'export const value = 1;\n'],
  ['scripts/build-acme.mjs', "import {value} from './shared.mjs';\nconst destination = new URL('../packs/canonic/acme/0.2.0/', import.meta.url);\n"],
  ['scripts/build-other.mjs', "export const names = ['other'];\n"],
  ['tests/helpers/acme.mjs', "import '../../scripts/build-acme.mjs';\n"],
  ['tests/acme.test.mjs', "import './helpers/acme.mjs';\n"],
  ['tests/other.test.mjs', "import '../scripts/build-other.mjs';\n"],
  ['tests/lazy.test.mjs', "const {names} = await import('../scripts/build-other.mjs');\n"],
  ['tests/native/other.test.mjs', "import '../../scripts/build-other.mjs';\n"],
]);

test('a changed script selects the tests that import it directly or through other scripts', () => {
  assert.deepEqual(selectTests(sources, ['scripts/shared.mjs']), {full: false, tests: ['tests/acme.test.mjs']});
  assert.deepEqual(selectTests(sources, ['scripts/build-other.mjs']),
    {full: false, tests: ['tests/lazy.test.mjs', 'tests/other.test.mjs']});
  assert.deepEqual(selectTests(sources, ['tests/other.test.mjs']), {full: false, tests: ['tests/other.test.mjs']});
  assert.deepEqual(selectTests(sources, ['tests/helpers/acme.mjs']), {full: false, tests: ['tests/acme.test.mjs']});
});

test('a changed pack selects the tests whose scripts name it', () => {
  assert.deepEqual(selectTests(sources, ['packs/canonic/acme/0.2.0/pack.yml', 'release.json', 'README.md']),
    {full: false, tests: ['tests/acme.test.mjs']});
  assert.deepEqual(selectTests(sources, ['packs/canonic/other/0.1.0/cases.json']),
    {full: false, tests: ['tests/lazy.test.mjs', 'tests/other.test.mjs']});
});

test('shared inputs and uncovered changes run every test', () => {
  assert.equal(selectTests(sources, ['schemas/policy.schema.json']).full, true);
  assert.equal(selectTests(sources, ['package-lock.json']).full, true);
  assert.deepEqual(selectTests(sources, ['packs/canonic/unknown/0.1.0/pack.yml']),
    {full: true, reason: 'no test covers packs/canonic/unknown/0.1.0/pack.yml'});
  assert.deepEqual(selectTests(sources, ['scripts/unused.mjs']), {full: true, reason: 'no test covers scripts/unused.mjs'});
  assert.deepEqual(selectTests(sources, ['scripts/test-support/pack-fixture.py']),
    {full: true, reason: 'no test covers scripts/test-support/pack-fixture.py'});
});

test('release-only changes select no tests', () => {
  assert.deepEqual(selectTests(sources, ['release.json', 'docs/maintaining.md', 'public/catalog.json']),
    {full: false, tests: []});
});

test('a changed executable selects the tests that read its variable', () => {
  const withHub = new Map([...sources, ['tests/hub.test.mjs', "const hub = process.env.HUB_BINARY;\n"]]);
  assert.deepEqual(selectTests(withHub, ['release.json'], ['HUB_BINARY']), {full: false, tests: ['tests/hub.test.mjs']});
  assert.deepEqual(selectTests(withHub, ['release.json']), {full: false, tests: []});
});

test('pending packs fail on a missing companion file before Shield runs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'shield-pending-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await mkdir(join(root, 'schemas'));
  await copyFile(new URL('../schemas/policy.schema.json', import.meta.url), join(root, 'schemas/policy.schema.json'));
  const folder = join(root, 'packs/canonic/acme/0.1.0');
  await mkdir(folder, {recursive: true});
  const pack = {id: 'canonic/acme', version: '0.1.0', license: 'MIT', capabilities: ['argument-rules-v1']};
  await writeFile(join(folder, 'pack.yml'), JSON.stringify(pack));
  for (const name of ['cases.json', 'README.md', 'LICENSE']) await writeFile(join(folder, name), '{}');
  await assert.rejects(checkPending(root, '/nonexistent/shield', ['packs/canonic/acme/0.1.0/pack.yml']),
    /packs\/canonic\/acme\/0\.1\.0\/pack\.yml: commands\.json/);
});
