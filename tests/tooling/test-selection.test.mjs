import assert from 'node:assert/strict';
import {copyFile, mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {checkPending} from '../../src/registry/registry-release.mjs';
import {scriptSources, selectTests} from '../../test-support/selection.mjs';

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

test('a pack release selects its own tests and those that check every pack', async () => {
  const files = await scriptSources(fileURLToPath(new URL('../../', import.meta.url)));
  const {full, reason, tests} = selectTests(files, ['packs/canonic/docker/99.0.0/pack.yml', 'release.json', 'README.md',
    'docs/maintaining.md', 'scripts/build-pack.mjs', '.shield/config.yml', 'AGENTS.md']);
  assert.equal(full, false, reason);
  for (const name of ['tests/packs/docker/', 'tests/packs/shared/format-2.test.mjs', 'tests/packs/shared/setting-defaults.test.mjs',
    'tests/packs/shared/cli-prefix-coverage.test.mjs', 'tests/registry/policy-schema.test.mjs'])
    assert.ok(tests.some(test => test.startsWith(name)), name);
  assert.ok(!tests.some(test => test.startsWith('tests/packs/rust/')), tests.join('\n'));
});

// Every pack release changes scripts/build-pack.mjs, which names the builders.
test('a changed maintenance command selects the tests that import or name it', () => {
  const withScripts = new Map([...sources,
    ['scripts/release.mjs', "import '../src/packs/shared/value.mjs';\n"],
    ['tests/registry/release.test.mjs', "import '../../scripts/release.mjs';\n"],
    ['tests/packs/recipes.test.mjs', "read('scripts/build-pack.mjs');\n"]]);
  assert.deepEqual(selectTests(withScripts, ['scripts/build-pack.mjs']), {full: false, tests: ['tests/packs/recipes.test.mjs']});
  assert.deepEqual(selectTests(withScripts, ['scripts/release.mjs']), {full: false, tests: ['tests/registry/release.test.mjs']});
  assert.deepEqual(selectTests(withScripts, ['scripts/unknown.mjs']), {full: true, reason: 'no test covers scripts/unknown.mjs'});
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

test('changes to files no test reads select no tests', () => {
  assert.deepEqual(selectTests(sources, ['release.json', 'docs/maintaining.md', 'public/catalog.json']),
    {full: false, tests: []});
  // Guidance, and this checkout's own Shield and Hub settings.
  assert.deepEqual(selectTests(sources, ['.shield/config.yml', '.shield/rules.yml', '.shield/shield.lock', '.hub/config.yml', 'hub.yml',
    '.hub-agents/skills/publish-packs/SKILL.md', 'AGENTS.md', 'CLAUDE.md', 'CONTRIBUTING.md', '.env.example']), {full: false, tests: []});
  for (const path of ['.github/workflows/publish.yml', 'keys/main.pub', '.gitattributes', 'nested/AGENTS.md'])
    assert.deepEqual(selectTests(sources, [path]), {full: true, reason: `${path} changed`});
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
