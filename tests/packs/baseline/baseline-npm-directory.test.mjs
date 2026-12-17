// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { baselineNpmDirectoryPack, destination, guide, nodeDestination, nodeNpmDirectoryPack, nodePrevious, previous } from '../../../src/packs/baseline/build-npm-directory.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeEngineCasesPath } from '../../../src/packs/node/engine-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const read = (name, root = destination) => readFile(path(name, root));

test('npm directory releases reproduce and preserve their inherited rules and fixtures', async () => {
  const validate = schemaValidator(schema);
  const manifest = JSON.parse(await read('../../../release.json', import.meta.url));
  for (const [from, to, builder] of [[previous, destination, baselineNpmDirectoryPack], [nodePrevious, nodeDestination, nodeNpmDirectoryPack]]) {
    const pack = await builder();
    const source = await read('pack.yml', to);
    assert.ok(source.length <= 1_048_576, `${pack.id} must fit the registry pack limit`);
    assert.deepEqual(JSON.parse(source), pack);
    assert.equal(validate(pack), true, JSON.stringify(validate.errors));
    const old = JSON.parse(await read('pack.yml', from));
    assert.deepEqual({ ...pack, version: old.version, rules: pack.rules.slice(0, -2) }, old);
    const retained = await caseFileNames(from);
    assert.deepEqual(await caseFileNames(to), retained);
    for (const name of ['LICENSE', ...retained]) assert.deepEqual(await read(name, to), await read(name, from), name);
    const inventory = JSON.parse(await read('commands.json', from));
    inventory.commands.find(command => command.name === 'npm').rule_ids.push(...pack.rules.slice(-2).map(rule => rule.id));
    assert.deepEqual(JSON.parse(await read('commands.json', to)), inventory);
    assert.ok(manifest.packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
  }
  assert.equal((await read('README.md')).toString(), guide);
});

test('Claude decides npm directory options like cwd with and without Node installed',
  { skip: !process.env.SHIELD_BINARY || process.platform === 'win32', timeout: 120000 }, () => {
    const result = spawnSync('python3', ['-I', path('../../../test-support/python/baseline-npm-directory-native.py', import.meta.url),
      process.env.SHIELD_BINARY, path('pack.yml'), path('../../../packs/canonic/git/0.13.1/pack.yml', import.meta.url),
      path('pack.yml', nodeDestination)],
    { encoding: 'utf8', timeout: 115000, maxBuffer: 8 * 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(JSON.parse(result.stdout).length, 90);
  });

for (const [name, root] of [['Baseline', destination], ['Node', nodeDestination]]) {
  test(`${name} retains its fixture decisions`, { skip: !process.env.SHIELD_BINARY }, async () => {
    for (const file of await caseFileNames(root)) {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml', root),
        '--cases', nodeEngineCasesPath(path(file, root))], { encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, `${file}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
      assert.equal(report.cases.length, JSON.parse(await read(file, root)).cases.length);
    }
  });
}
