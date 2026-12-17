// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { candidate, nodeCommitlintEditPack, previous } from '../../../src/packs/node/build-commitlint-edit.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeCommitlintEditCases } from '../../../src/packs/node/commitlint-edit-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

test('Node commitlint release reproduces and preserves unrelated policy and fixtures', async () => {
  const pack = await nodeCommitlintEditPack();
  assert.deepEqual(JSON.parse(await readFile(new URL('pack.yml', candidate))), pack);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const affected = /^ecosystem-(direct|manager)-commitlint-(effects|project-0)$/;
  assert.deepEqual(pack.rules.filter(rule => !affected.test(rule.id)), old.rules.filter(rule => !affected.test(rule.id)));
  const cases = await caseFileNames(previous);
  for (const name of ['LICENSE', 'commands.json', ...cases]) {
    assert.deepEqual(await readFile(new URL(name, candidate)), await readFile(new URL(name, previous)));
  }
  const added = JSON.parse(await readFile(new URL(`cases-${cases.length + 1}.json`, candidate)));
  assert.deepEqual(added.cases, nodeCommitlintEditCases);
  assert.equal(validate(added), true, JSON.stringify(validate.errors));
});

test('Shield checks absolute commitlint message files and keeps review for other inputs',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const temporary = await mkdtemp(join(tmpdir(), 'shield-commitlint-'));
    t.after(() => rm(temporary, {recursive: true, force: true}));
    const project = join(temporary, 'project');
    const scratch = join(project, 'scratch');
    const message = join(scratch, 'message.txt');
    const config = join(project, 'commitlint.config.cjs');
    const outside = join(temporary, 'outside.txt');
    const protectedFile = join(project, '.git', 'COMMIT_EDITMSG');
    const escape = join(project, 'escape.txt');
    await mkdir(scratch, {recursive: true});
    await mkdir(join(project, '.git'));
    for (const file of [message, outside, protectedFile]) await writeFile(file, 'fix: lint a message\n');
    await writeFile(config, 'module.exports = {};\n');
    await symlink(outside, escape);
    const rows = [
      [['yarn', 'commitlint', '--edit', message], ['allow', 'allow', 'ask']],
      [['pnpm', 'commitlint', '--quiet', `--edit=${message}`], ['allow', 'allow', 'ask']],
      [['commitlint', '-e', message], ['allow', 'allow', 'ask']],
      [['commitlint', '--config', config, '--edit', message], ['allow', 'allow', 'ask']],
      [['yarn', 'commitlint', '--edit', outside]],
      [['commitlint', '-e', escape]],
      [['commitlint', '--edit', protectedFile]],
      [['commitlint', '--edit', scratch]],
      [['commitlint', '--edit', join(scratch, 'missing.txt')]],
      [['commitlint', '--edit', message, '--env', 'OTHER_FILE']],
      [['commitlint', '--edit', message, '--options', 'options.cjs']],
      [['commitlint', '--edit', message, '--config', outside]],
      [['commitlint', '--edit', message, '-e', message]],
      [['commitlint', '--edit', message, '--edit', message]],
      [['commitlint', '-qe', message]],
      [['commitlint', `-e${outside}`]],
      [['commitlint', '--', '--edit', outside]],
    ];
    const cases = [...nodeCommitlintEditCases, ...rows.flatMap(([argv, expected = ['ask', 'ask', 'ask']], index) =>
      ['loose', 'recommended', 'strict'].map((profile, i) => ({name: `absolute-${index}-${profile}`, argv, profile, expected: expected[i]})))];
    const source = join(temporary, 'cases.json');
    await writeFile(source, JSON.stringify({schema_version: 1, cases}));
    const args = ['__internal', 'test-pack', '--pack', fileURLToPath(new URL('pack.yml', candidate)), '--cases', source, '--json'];
    for (const baseline of [null, '0.21.3', '0.21.9']) {
      const extra = baseline ? ['--with-pack', fileURLToPath(new URL(`../../../packs/canonic/baseline/${baseline}/pack.yml`, import.meta.url))] : [];
      const result = spawnSync(process.env.SHIELD_BINARY, [...args, ...extra], {cwd: project, encoding: 'utf8', timeout: 30_000});
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, `${baseline ?? 'standalone'}: ${result.stderr}${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}`);
      assert.equal(report.cases.length, cases.length);
    }
  });
