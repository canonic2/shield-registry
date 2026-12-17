// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {packDirectory} from '../../../src/packs/shared/build-selector-compaction.mjs';

const declarations = {
  baseline: ['0.21.16', ['curl', 'env', 'shield'], '0.21.15'],
  aws: ['0.2.3', ['aws'], '0.2.2'],
  gate: ['0.2.20', ['gate'], '0.2.19'],
  rust: ['0.2.12', ['cargo', '~/.cargo/bin/cargo'], '0.2.11'],
  git: ['0.13.6', ['git'], '0.13.5'],
  github: ['0.11.25', ['gh'], '0.11.24'],
  hub: ['0.1.27', ['hub'], '0.1.26'],
  testrun: ['0.2.20', ['testrun']],
  workbench: ['0.4.2', ['workbench']],
  node: ['0.6.13', ['node', ...JSON.parse(await readFile(new URL('../../../packs/canonic/node/0.6.12/commands.json', import.meta.url)))
    .commands.map(command => command.name).filter(name => name !== 'node').sort()]],
};
const capability = 'codex-executable-prefixes-v1';
const homeCapability = 'codex-home-executable-prefixes-v1';
const json = async url => JSON.parse(await readFile(url));

test('each candidate declares the executable prefixes and keeps its command and MCP policy', async () => {
  const manifest = await json(new URL('../../../release.json', import.meta.url));
  const validate = schemaValidator(schema);

  for (const [name, [version, executables, previous]] of Object.entries(declarations)) {
    const directory = packDirectory(name, version);
    const packFile = new URL('pack.yml', directory);
    const pack = await json(packFile);
    assert.equal(validate(pack), true, name + ': ' + JSON.stringify(validate.errors));
    assert.deepEqual(pack.codex_executable_prefixes, executables.map(executable => [executable]), name);
    assert.equal(manifest.packs.filter(path => path === `packs/canonic/${name}/${version}/pack.yml`).length, 1, name);

    // A `~/` prefix needs Shield's home capability, which 0.81.0 introduced.
    const home = executables.some(executable => executable.startsWith('~/'));
    assert.equal(pack.capabilities.includes(homeCapability), home, name);
    if (home) assert.equal(pack.engines.shield, '>=0.81.0, <1.0.0', name);

    for (const invalid of [
      {...pack, capabilities: pack.capabilities.filter(item => item !== capability)},
      {...pack, codex_executable_prefixes: [['./acme']]},
      {...pack, codex_executable_prefixes: [['~/../acme']]},
      {...pack, codex_executable_prefixes: [['acme', '--version']]},
      ...home ? [{...pack, capabilities: pack.capabilities.filter(item => item !== homeCapability)}] : [],
    ]) assert.equal(validate(invalid), false, name);

    if (previous) {
      const source = packDirectory(name, previous);
      const oldPack = await json(new URL('pack.yml', source));
      assert.deepEqual(pack.rules, oldPack.rules, name);
      assert.deepEqual(pack.mcp_integrations, oldPack.mcp_integrations, name);
      assert.deepEqual(await caseFileNames(directory), await caseFileNames(source), name);
      for (const file of await caseFileNames(source)) {
        assert.deepEqual(await readFile(new URL(file, directory)), await readFile(new URL(file, source)), name);
      }
    }
  }
});

// Every local release passes --shield; CI runs without Shield.
test('production Shield admits each candidate with executable prefixes',
  {skip: !process.env.SHIELD_BINARY}, () => {
  for (const [name, [version]] of Object.entries(declarations)) {
    const packFile = new URL('pack.yml', packDirectory(name, version));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', packFile.pathname],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    assert.equal(result.status, 0, name + ': ' + result.stderr + result.stdout);
  }
});
