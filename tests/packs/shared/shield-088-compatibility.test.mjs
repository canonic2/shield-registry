import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import * as docker from '../../../src/packs/docker/trust-execution-cases.mjs';
import * as supabase from '../../../src/packs/supabase/without-db-verification-cases.mjs';
import * as dockerGuide from '../../../src/packs/docker/build-complete-guide.mjs';
import * as supabaseGuide from '../../../src/packs/supabase/build-complete-guide.mjs';
import {packDirectory} from '../../../src/packs/shared/build-selector-compaction.mjs';
import {serializeCases, serializePack} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {publishedFixtures} from '../../../test-support/published-baseline-fixtures.mjs';
import {supports088} from '../../../test-support/shield-088.mjs';

// Docker 0.3.1 and Supabase 0.2.1 are published and their sources withdrawn,
// so they are checked as released. Their successors change only the guide.
const root = fileURLToPath(new URL('../../../', import.meta.url));
const releases = {docker: [packDirectory('docker', '0.3.1'), docker], supabase: [packDirectory('supabase', '0.2.1'), supabase]};
const successors = {docker: dockerGuide, supabase: supabaseGuide};
const json = async (name, directory) => JSON.parse(await readFile(new URL(name, directory)));

for (const [name, builder] of Object.entries(successors)) {
  test(`${name} ${builder.version} reproduces its artifacts and changes only its version and guide`, async () => {
    const {pack, cases, guide} = await builder.release();
    assert.equal(await readFile(new URL('pack.yml', builder.directory), 'utf8'), serializePack(pack));
    assert.equal(await readFile(new URL('README.md', builder.directory), 'utf8'), guide);
    assert.deepEqual(await caseFileNames(builder.directory), cases.map(([file]) => file));
    for (const file of [...cases.map(([file]) => file), 'commands.json', 'LICENSE'])
      assert.equal(await readFile(new URL(file, builder.directory), 'utf8'), await readFile(new URL(file, builder.previous), 'utf8'), file);
    assert.deepEqual({...pack, version: undefined}, {...await json('pack.yml', builder.previous), version: undefined});
    // The guide stands alone: it links to no earlier release.
    assert.doesNotMatch(guide, /\]\(\.\.\//);
    assert.doesNotMatch(guide, /\b(?:Loose|Strict)\b|supabase_test_db|test_db_container=/);
  });
}

for (const [name, [directory, cases]] of Object.entries(releases)) {
  test(`${name} 0.88 release uses only general Shield capabilities`, async () => {
    const pack = await json('pack.yml', directory);
    assert.equal(pack.engines.shield, '>=0.88.0, <1.0.0');
    const files = await caseFileNames(directory);
    assert.equal(await readFile(new URL(files.at(-1), directory), 'utf8'), serializeCases(cases.compatibilityCases()));
    if (name === 'docker') {
      assert.ok(!pack.capabilities.includes('docker-context-exec-trust-v1'));
      assert.ok(pack.capabilities.includes('trust-execution-v1'));
      assert.deepEqual(pack.rules.filter(rule => rule.trust_execution).map(rule => rule.id).sort(),
        pack.rules.filter(rule => rule.id.endsWith('-trusted-context')).map(rule => rule.id).sort());
      assert.equal(pack.rules.filter(rule => rule.trust_execution).length, 2);
      const rows = (await Promise.all(files.map(file => json(file, directory)))).flatMap(document => document.cases)
        .filter(row => docker.trustedCaseNames.includes(row.name));
      assert.equal(rows.length, docker.trustedCaseNames.length);
      for (const row of rows) assert.equal(row.expected, 'allow', row.name);
    } else {
      assert.ok(!pack.capabilities.includes('supabase-test-db-v1'));
      assert.ok(!Object.hasOwn(pack.settings, 'test_db_container'));
      assert.equal(pack.rules.find(rule => rule.id === 'test-db-local').decision, 'ask');
      assert.ok(!JSON.stringify(pack).includes('supabase_test_db'));
    }
  });
  test(`${name} release passes all its fixtures`, {skip: !process.env.SHIELD_BINARY}, async t => {
    if (!supports088(process.env.SHIELD_BINARY)) return t.skip('Requires Shield 0.88.0');
    const files = (await caseFileNames(directory)).map(file => publishedFixtures(t, fileURLToPath(new URL(file, directory))));
    runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), files, {cwd: root});
  });
}

test('Explicit child Ask and Deny survive Docker execution trust', {skip: !process.env.SHIELD_BINARY}, async t => {
  if (!supports088(process.env.SHIELD_BINARY)) return t.skip('Requires Shield 0.88.0');
  const [directory] = releases.docker;
  const temporary = await mkdtemp(join(tmpdir(), 'docker-child-policy-'));
  try {
    const companion = {...await json('pack.yml', directory), id: 'acme/children', version: '1.0.0',
      capabilities: ['argument-rules-v1', 'structured-rules-v1'], rules: ['ask', 'deny'].map(decision => ({id: decision, decision,
        reason: 'Explicit child restriction.', conditions: {domain: 'argv', executable: `acme-${decision}`,
          arguments: {kind: 'any'}}}))};
    delete companion.settings;
    delete companion.codex_executable_prefixes;
    const pack = join(temporary, 'pack.yml');
    const cases = join(temporary, 'cases.json');
    await writeFile(pack, serializePack(companion));
    await writeFile(cases, serializeCases({schema_version: 2, cases: ['ask', 'deny'].map(expected => ({
      name: `explicit-child-${expected}`, expected,
      settings: {docker_contexts: ['desktop-linux'], docker_trusted_exec_contexts: ['desktop-linux']},
      input: {kind: 'shell', dialect: 'bash', dialect_version: null,
        source: `docker --context desktop-linux exec app acme-${expected}`, original_input: {}},
    }))}));
    runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [cases],
      {cwd: root, withPacks: [pack]});
  } finally { await rm(temporary, {recursive: true, force: true}); }
});
