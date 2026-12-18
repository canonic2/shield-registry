import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import * as docker from '../../../src/packs/docker/build-trust-execution.mjs';
import * as supabase from '../../../src/packs/supabase/build-without-db-verification.mjs';
import {serializeCases, serializePack} from '../../../src/packs/shared/pack-format-2.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {supports088} from '../../../test-support/shield-088.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
for (const [name, builder] of Object.entries({docker, supabase})) {
  test(`${name} 0.88 successor reproduces its artifacts and preserves inherited restrictions`, async () => {
    const {pack, cases, guide} = await builder.release();
    assert.equal(await readFile(new URL('pack.yml', builder.directory), 'utf8'), serializePack(pack));
    assert.equal(await readFile(new URL('README.md', builder.directory), 'utf8'), guide);
    for (const [file, document] of cases)
      assert.equal(await readFile(new URL(file, builder.directory), 'utf8'), serializeCases(document));
    const before = JSON.parse(await readFile(new URL('pack.yml', builder.previous)));
    if (name === 'docker') {
      assert.ok(!pack.capabilities.includes('docker-context-exec-trust-v1'));
      assert.ok(pack.capabilities.includes('trust-execution-v1'));
      for (const rule of pack.rules.filter(rule => rule.trust_execution)) {
        const old = before.rules.find(row => row.id === rule.id);
        assert.deepEqual(rule, {...old, trust_execution: true});
      }
      assert.equal(pack.rules.filter(rule => rule.trust_execution).length, 2);
    } else {
      assert.ok(!pack.capabilities.includes('supabase-test-db-v1'));
      assert.ok(!Object.hasOwn(pack.settings, 'test_db_container'));
      assert.equal(pack.rules.find(rule => rule.id === 'test-db-local').decision, 'ask');
      assert.ok(!JSON.stringify(pack).includes('supabase_test_db'));
    }
  });
  test(`${name} successor passes all independent and inherited fixtures`, {skip: !process.env.SHIELD_BINARY}, async t => {
    if (!supports088(process.env.SHIELD_BINARY)) return t.skip('Requires Shield 0.88.0');
    const {cases} = await builder.release();
    runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', builder.directory)),
      cases.map(([file]) => fileURLToPath(new URL(file, builder.directory))), {cwd: root});
  });
}

test('Explicit child Ask and Deny survive Docker execution trust', {skip: !process.env.SHIELD_BINARY}, async t => {
  if (!supports088(process.env.SHIELD_BINARY)) return t.skip('Requires Shield 0.88.0');
  const temporary = await mkdtemp(join(tmpdir(), 'docker-child-policy-'));
  try {
    const companion = {...(await docker.release()).pack, id: 'acme/children', version: '1.0.0',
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
    runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', docker.directory)), [cases],
      {cwd: root, withPacks: [pack]});
  } finally { await rm(temporary, {recursive: true, force: true}); }
});
