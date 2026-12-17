// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {shieldPolicyEditCases} from '../../../src/packs/baseline/shield-policy-edit-cases.mjs';
import {baselineShieldPolicyEditsPack, destination, guide, previous} from '../../../src/packs/baseline/build-shield-policy-edits.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (file, root = destination) => readFile(new URL(file, root), 'utf8');
const packPath = fileURLToPath(new URL('pack.yml', destination));
const gatePack = fileURLToPath(new URL('../../../packs/canonic/gate/0.2.17/pack.yml', import.meta.url));

test('Baseline policy-edit rules reproduce and retain existing rules and fixtures', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const prior = JSON.parse(await read('pack.yml', previous));
  assert.deepEqual(pack, await baselineShieldPolicyEditsPack());
  assert.deepEqual(pack.rules.filter(rule => !rule.id.startsWith('shield-policy-')), prior.rules);
  assert.equal(await read('README.md'), guide);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), retained);
  for (const file of ['LICENSE', 'commands.json', ...retained]) {
    assert.equal(await read(file), await read(file, previous), file);
  }

  const manifest = JSON.parse(await read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(file => file === `packs/${pack.id}/${pack.version}/pack.yml`).length, 1);
  const validate = schemaValidator(schema);
  for (const document of [pack, shieldPolicyEditCases()]) {
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
});

test('Baseline asks before changing Shield policy and keeps read-only Gate inspection available',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-shield-policy-edits-')));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    const project = join(root, 'project');
    for (const relative of [
      'candidate.yml', 'notes.txt', '.shield/config.yml', '.shield/policy.yml',
      '.shield/shield.local.lock', '.config/shield/rules.yml', '../outside.txt',
    ]) {
      const file = join(project, relative);
      mkdirSync(dirname(file), {recursive: true});
      writeFileSync(file, 'fixture\n');
    }
    writeFileSync(join(project, 'gate.yml'), 'version: 2\nrepositories:\n  main:\n    exclude: []\n');
    const symlinks = process.platform !== 'win32';
    if (symlinks) {
      writeFileSync(join(project, 'local-settings.yml'), 'fixture\n');
      symlinkSync('../local-settings.yml', join(project, '.shield', 'config.local.yml'));
      symlinkSync('.shield/config.yml', join(project, 'policy-alias.yml'));
    }
    const fixture = shieldPolicyEditCases({symlinks});
    const path = join(root, 'cases.json');
    writeFileSync(path, JSON.stringify(fixture));
    const result = spawnSync(process.env.SHIELD_BINARY,
      ['__internal', 'test-pack', '--pack', packPath, '--with-pack', gatePack, '--cases', path, '--details'],
      {cwd: project, encoding: 'utf8', timeout: 30_000});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, result.stderr + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report));
    assert.equal(report.cases.length, fixture.cases.length);
    const requiresBaselineAsk = /^(?:file-edit-config|argv-copy-into-policy|file-remove-policy-directory|file-remove-policy-link|file-edit-through-policy-link)-|^gate-discard-policy-(?:loose|recommended)$/;
    for (const row of report.cases.filter(row => requiresBaselineAsk.test(row.name))) {
      const matches = row.evaluation.explanation.matches;
      assert.ok(matches.some(rule => rule.applied && rule.decision === 'ask' && rule.rule_id.startsWith('shield-policy-')), row.name);
    }
  });
