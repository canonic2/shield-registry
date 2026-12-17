// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { nodeEngineCasesPath } from '../../../src/packs/node/engine-cases.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { candidate, casesFile, cwdRuleIds, directoryNames, nodeCommitlintCwdInventory, nodeCommitlintCwdPack, previous,
  version } from '../../../src/packs/node/build-commitlint-cwd.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeCommitlintCwdCases } from '../../../src/packs/node/commitlint-cwd-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));
const profiles = ['loose', 'recommended', 'strict'];

test('Node Commitlint cwd adds the folder rules and keeps the rest of 0.6.9', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await nodeCommitlintCwdPack());
  const old = json('pack.yml', previous);
  const affected = /^ecosystem-(direct|manager)-commitlint-(effects|project-0)$/;
  const unchanged = rules => rules.filter(rule => !affected.test(rule.id) && !cwdRuleIds.includes(rule.id));
  assert.deepEqual({...pack, version: old.version, rules: unchanged(pack.rules)}, {...old, rules: unchanged(old.rules)});
  assert.deepEqual(pack.rules.filter(rule => cwdRuleIds.includes(rule.id)).map(rule => rule.id).sort(), [...cwdRuleIds].sort());
  for (const form of ['direct', 'manager']) {
    const project = pack.rules.find(rule => rule.id === `ecosystem-${form}-commitlint-project-0`);
    assert.deepEqual(project.conditions.arguments.forbid, directoryNames);
    const effects = pack.rules.find(rule => rule.id === `ecosystem-${form}-commitlint-effects`);
    const oldEffects = old.rules.find(rule => rule.id === `ecosystem-${form}-commitlint-effects`);
    // The risk tokens are unchanged; only the two folder exceptions are added.
    assert.deepEqual(effects.conditions.arguments.any_of, oldEffects.conditions.arguments.any_of);
    assert.deepEqual(effects.conditions.arguments.except_options.slice(0, -2), oldEffects.conditions.arguments.except_options);
  }
  for (const rule of pack.rules.filter(rule => cwdRuleIds.includes(rule.id))) {
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'}, rule.id);
    assert.equal(rule.conditions.arguments.operands, false, rule.id);
    assert.equal(rule.on_unmet.decision, 'ask', rule.id);
    assert.ok(rule.on_unmet.message.length <= 512, rule.id);
  }
  assert.deepEqual(json('commands.json'), await nodeCommitlintCwdInventory());
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), nodeCommitlintCwdCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, nodeCommitlintCwdCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function evaluate(pack, cases, cwd, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', nodeEngineCasesPath(cases), ...extra],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  return report;
}

function layout(t) {
  const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'shield-commitlint-cwd-')));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const project = join(temporary, 'project');
  const example = join(project, 'packages', 'example');
  const scratch = join(project, 'scratch');
  mkdirSync(example, {recursive: true});
  mkdirSync(scratch);
  mkdirSync(join(project, '.git'));
  const files = {
    project, example, temporary,
    config: join(project, 'commitlint.config.mjs'),
    message: join(scratch, 'commit-msg.txt'),
    outsideConfig: join(temporary, 'commitlint.config.mjs'),
    protectedMessage: join(project, '.git', 'COMMIT_EDITMSG'),
    outsideFolder: join(temporary, 'other'),
    link: join(project, 'linked'),
  };
  mkdirSync(files.outsideFolder);
  for (const file of [files.config, files.outsideConfig]) writeFileSync(file, 'export default {};\n');
  for (const file of [files.message, files.protectedMessage]) writeFileSync(file, 'fix: lint a message\n');
  symlinkSync(files.outsideFolder, files.link);
  return files;
}

test('Shield decides Commitlint folders in a real project and retains earlier Node decisions',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const f = layout(t);
    const routine = ['allow', 'allow', 'ask'];
    const rows = [
      ['config', ['yarn', 'commitlint', '--cwd', 'packages/example', '--config', f.config, '--print-config'], routine],
      ['history', ['yarn', 'commitlint', '--cwd', 'packages/example', '--from', 'HEAD~3', '--to', 'HEAD'], routine],
      ['short-edit', ['pnpm', 'commitlint', '-d', 'packages/example', '--edit', f.message], routine],
      ['absolute-folder', ['commitlint', `--cwd=${f.example}`, '--last', '--quiet'], routine],
      ['short-options', ['commitlint', '-d', 'packages/example', '-g', f.config, '-e', f.message, '--strict'], routine],
      // The project root contains protected paths such as .git and .shield, so
      // the folder overlaps them; without --cwd the general project rule applies.
      ['project-root', ['commitlint', '--cwd', '.', '-g', f.config, '-e', f.message, '--strict']],
      ['relative-config', ['yarn', 'commitlint', '--cwd', 'packages/example', '--config', '../../commitlint.config.mjs',
        '--print-config']],
      ['linked-outside-folder', ['commitlint', '--cwd', 'linked', '--from', 'HEAD~1']],
      ['outside-folder', ['commitlint', '--cwd', f.outsideFolder, '--from', 'HEAD~1']],
      ['protected-folder', ['commitlint', '--cwd', '.git', '--from', 'HEAD~1']],
      ['outside-config', ['yarn', 'commitlint', '--cwd', 'packages/example', '--config', f.outsideConfig]],
      ['protected-message', ['commitlint', '--cwd', 'packages/example', '--edit', f.protectedMessage]],
      ['folder-message', ['commitlint', '--cwd', 'packages/example', '--edit', f.example]],
      ['last-with-value', ['commitlint', '--cwd', 'packages/example', '--last', '1']],
    ];
    const cases = rows.flatMap(([name, argv, decisions = ['ask', 'ask', 'ask']]) => profiles.map((profile, index) => ({
      name: `${name}-${profile}`, profile, argv, expected: decisions[index]})));
    const source = join(f.temporary, 'cases.json');
    writeFileSync(source, JSON.stringify({schema_version: 1, cases}));
    const baseline = path('../../../packs/canonic/baseline/0.21.11/pack.yml', import.meta.url);
    for (const extra of [['--details'], ['--with-pack', baseline]]) {
      const report = evaluate(path('pack.yml'), source, f.project, extra);
      assert.equal(report.cases.length, cases.length);
      if (extra[0] !== '--details') continue;
      for (const row of report.cases.filter(row => row.expected === 'allow')) {
        const matches = (row.evaluation.explanation ?? row.evaluation).matches;
        assert.ok(matches.some(match => match.applied && cwdRuleIds.includes(match.rule_id)), row.name);
      }
    }
  });

test('Shield decides the static Commitlint folder fixtures and the retained fixtures', {skip: !process.env.SHIELD_BINARY},
  async () => {
    const root = new URL('../../..', import.meta.url).pathname;
    for (const name of await caseFileNames(candidate)) evaluate(path('pack.yml'), path(name), root);
  });

test('The previous release asked for an in-project Commitlint folder', {skip: !process.env.SHIELD_BINARY}, t => {
  const f = layout(t);
  const source = join(f.temporary, 'reported.json');
  writeFileSync(source, JSON.stringify({schema_version: 1, cases: [{name: 'history', profile: 'recommended', expected: 'ask',
    argv: ['yarn', 'commitlint', '--cwd', 'packages/example', '--from', 'HEAD~3', '--to', 'HEAD']}]}));
  const [row] = evaluate(path('pack.yml', previous), source, f.project, ['--details']).cases;
  const matches = (row.evaluation.explanation ?? row.evaluation).matches;
  assert.ok(matches.some(match => match.applied && match.rule_id === 'ecosystem-manager-commitlint-effects'));
});
