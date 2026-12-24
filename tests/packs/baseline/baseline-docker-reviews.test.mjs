import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, combinedCases, directory, dockerReviewsPack, guide, previous, ruleIds} from '../../../src/packs/baseline/build-docker-reviews.mjs';
import {directory as docker} from '../../../src/packs/docker/build-action-settings.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const skip = !process.env.SHIELD_BINARY;

test('the candidate only makes the Docker removal reviews fallbacks', async () => {
  const pack = await dockerReviewsPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(old.rules[index])).map(({id}) => id).sort(),
    [...ruleIds].sort());
  assert.deepEqual(pack.rules.map(({fallback, ...rule}) => rule), old.rules.map(({fallback, ...rule}) => rule));
  assert.deepEqual({...pack, version: null, rules: null}, {...old, version: null, rules: null});
});

test('Shield decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('the Docker pack decides removals when it is installed', {skip}, () => {
  const folder = mkdtempSync(join(tmpdir(), 'docker-reviews-'));
  try {
    const file = join(folder, 'cases.json');
    writeFileSync(file, JSON.stringify(combinedCases));
    const pack = base => fileURLToPath(new URL('pack.yml', base));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, pack(docker), [file],
      {cwd: fileURLToPath(new URL('../../../', import.meta.url)), withPacks: [pack(directory)]});
    assert.equal(count, combinedCases.cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
