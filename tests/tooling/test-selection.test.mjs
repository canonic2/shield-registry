import assert from 'node:assert/strict';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {checkPending} from '../../src/registry/registry-release.mjs';
import {selectTests} from '../../test-support/selection.mjs';

const sources = new Map([
  ['src/packs/shared/value.mjs', 'export const value = 1;\n'],
  ['src/packs/acme/build.mjs', "import {value} from '../shared/value.mjs';\n"],
  ['src/packs/other/build.mjs', "export const names = ['other'];\n"],
  ['test-support/acme.mjs', "import '../src/packs/acme/build.mjs';\n"],
  ['tests/packs/acme/acme.test.mjs', "import '../../../test-support/acme.mjs';\n"],
  ['tests/packs/other.test.mjs', "import '../../src/packs/other/build.mjs';\n"],
  ['tests/registry/lazy.test.mjs', "const {names} = await import('../../src/packs/other/build.mjs');\n"],
  ['tests/tooling/spawn.test.mjs', "spawn(new URL('../../src/packs/other/build.mjs', import.meta.url));\n"],
  ['tests/native/other.test.mjs', "import '../../src/packs/other/build.mjs';\n"],
]);

const otherTests = {full: false, tests: ['tests/packs/other.test.mjs', 'tests/registry/lazy.test.mjs', 'tests/tooling/spawn.test.mjs']};

test('a changed source selects nested tests that import or run it, including through support code', () => {
  assert.deepEqual(selectTests(sources, ['src/packs/shared/value.mjs']), {full: false, tests: ['tests/packs/acme/acme.test.mjs']});
  assert.deepEqual(selectTests(sources, ['src/packs/other/build.mjs']), otherTests);
  assert.deepEqual(selectTests(sources, ['tests/packs/other.test.mjs']), {full: false, tests: ['tests/packs/other.test.mjs']});
});

test('a changed pack selects the tests whose scripts name it', () => {
  assert.deepEqual(selectTests(sources, ['packs/canonic/acme/0.2.0/pack.yml', 'release.json', 'README.md']),
    {full: false, tests: ['tests/packs/acme/acme.test.mjs']});
  assert.deepEqual(selectTests(sources, ['packs/canonic/other/0.1.0/cases.json']), otherTests);
});

test('shared inputs and uncovered changes run every test', () => {
  assert.equal(selectTests(sources, ['schemas/policy.schema.json']).full, true);
  assert.equal(selectTests(sources, ['package-lock.json']).full, true);
  assert.deepEqual(selectTests(sources, ['packs/canonic/unknown/0.1.0/pack.yml']),
    {full: true, reason: 'no test covers packs/canonic/unknown/0.1.0/pack.yml'});
  assert.deepEqual(selectTests(sources, ['src/unused.mjs']), {full: true, reason: 'no test covers src/unused.mjs'});
  for (const path of ['test-support/acme.mjs', 'test-support/python/pack-fixture.py', 'fixtures/supabase/read-only-postgres.sql'])
    assert.deepEqual(selectTests(sources, [path]), {full: true, reason: `${path} changed`});
});

test('release-only changes select no tests', () => {
  assert.deepEqual(selectTests(sources, ['release.json', 'docs/maintaining.md', 'public/catalog.json']),
    {full: false, tests: []});
});

test('a changed executable selects the tests that read its variable', () => {
  const withHub = new Map([...sources, ['tests/packs/hub.test.mjs', "const hub = process.env.HUB_BINARY;\n"]]);
  assert.deepEqual(selectTests(withHub, ['release.json'], ['HUB_BINARY']), {full: false, tests: ['tests/packs/hub.test.mjs']});
  assert.deepEqual(selectTests(withHub, ['release.json']), {full: false, tests: []});
});

test('pending packs fail on a missing companion file before Shield runs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'shield-pending-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await mkdir(join(root, 'schemas'));
  await copyFile(new URL('../../schemas/policy.schema.json', import.meta.url), join(root, 'schemas/policy.schema.json'));
  const folder = join(root, 'packs/canonic/acme/0.1.0');
  await mkdir(folder, {recursive: true});
  const pack = {id: 'canonic/acme', version: '0.1.0', license: 'MIT', capabilities: ['argument-rules-v1']};
  await writeFile(join(folder, 'pack.yml'), JSON.stringify(pack));
  for (const name of ['cases.json', 'README.md', 'LICENSE']) await writeFile(join(folder, name), '{}');
  await assert.rejects(checkPending(root, '/nonexistent/shield', ['packs/canonic/acme/0.1.0/pack.yml']),
    /packs\/canonic\/acme\/0\.1\.0\/pack\.yml: commands\.json/);
});
