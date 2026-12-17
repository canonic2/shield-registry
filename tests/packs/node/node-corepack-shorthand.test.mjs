// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { nodeEngineCasesPath } from '../../../src/packs/node/engine-cases.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { candidate, nodeCorepackShorthandPack, previous, shorthandRule } from '../../../src/packs/node/build-corepack-shorthand.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeCorepackShorthandCases } from '../../../src/packs/node/corepack-shorthand-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (file, root = candidate) => readFile(new URL(file, root));
const json = async (file, root) => JSON.parse(await read(file, root));

test('Node Corepack shorthand release reproduces and preserves existing rules and fixtures', async () => {
  const old = await json('pack.yml', previous);
  const pack = await json('pack.yml');
  assert.deepEqual(pack, await nodeCorepackShorthandPack());
  assert.deepEqual({ ...pack, version: old.version, rules: pack.rules.slice(0, -1) }, old);
  const inventory = await json('commands.json', previous);
  inventory.commands.find(command => command.name === 'corepack').rule_ids.push(shorthandRule);
  assert.deepEqual(await json('commands.json'), inventory);
  const retained = await caseFileNames(previous);
  const added = `cases-${retained.length + 1}.json`;
  assert.deepEqual(await caseFileNames(candidate), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(await read(name), await read(name, previous), name);
  assert.deepEqual(await json(added), nodeCorepackShorthandCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, nodeCorepackShorthandCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = await json('../../../release.json', import.meta.url);
  assert.ok(manifest.packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

function evaluate(root, cases, options = {}) {
  const { baseline, cwd } = options;
  const args = ['__internal', 'test-pack', '--pack', new URL('pack.yml', root).pathname, '--cases', nodeEngineCasesPath(cases)];
  if (baseline) args.push('--with-pack', new URL(`../../../packs/canonic/baseline/${baseline}/pack.yml`, import.meta.url).pathname);
  const result = spawnSync(process.env.SHIELD_BINARY, args, { cwd, encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  return { result, report };
}

test('Shield preserves inherited Node decisions with the new route', { skip: !process.env.SHIELD_BINARY }, async () => {
  for (const name of await caseFileNames(candidate)) {
    const { result, report } = evaluate(candidate, new URL(name, candidate).pathname);
    assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  }
});

test('Shield allows pinned pnpm shorthand alongside Baseline and preserves other Corepack forms',
  { skip: !process.env.SHIELD_BINARY }, async t => {
    const project = await mkdtemp(join(tmpdir(), 'shield-corepack-shorthand-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    await writeFile(join(project, 'package.json'), JSON.stringify({
      packageManager: 'pnpm@10.21.0', scripts: { 'check:example': 'node --test' },
    }));
    const cases = join(project, 'cases.json');
    await writeFile(cases, JSON.stringify(nodeCorepackShorthandCases));
    const unchanged = ['add sample', 'install', 'publish', 'config get registry', 'node -e test', 'clean',
      'ci', 'get registry', 'install-completion', 'ln sample', 'pm clean', 'with 11 install', 'shim add sample',
      '--silent check:example', '--dir /tmp check:example',
      '-- check:example', '--version', ''];
    const comparison = join(project, 'unchanged.json');
    await writeFile(comparison, JSON.stringify({ schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile =>
      [...unchanged.map(args => ['corepack', 'pnpm', ...args.split(' ').filter(Boolean)]),
        ['corepack', 'pnpm', '', 'check:example'], ['corepack', 'yarn', 'check:example'], ['corepack', 'pnpm@10.21.0', 'check:example']]
        .map((argv, index) => ({ name: `unchanged-${profile}-${index}`, profile, argv, expected: 'deny' }))) }));
    for (const baseline of ['0.21.5', '0.21.9']) {
      const options = { baseline, cwd: project };
      const { result, report } = evaluate(candidate, cases, options);
      assert.equal(result.status, 0, `${baseline}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
      const before = evaluate(previous, comparison, options).report.cases;
      const after = evaluate(candidate, comparison, options).report.cases;
      assert.ok(before.length > 0);
      const decisions = rows => rows.map(({ name, actual }) => ({ name, actual }));
      assert.deepEqual(decisions(after), decisions(before));
    }
  });
