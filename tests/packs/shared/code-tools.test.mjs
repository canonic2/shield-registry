// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {codeToolPack, inventories} from '../../../src/packs/shared/build-code-tools.mjs';
import {destinationOf} from '../../../src/packs/shared/tool-pack.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

for (const inventory of inventories) {
  const directory = destinationOf(codeToolPack(inventory));
  const read = name => JSON.parse(readFileSync(new URL(name, directory)));
  test(`${inventory.name} artifacts and native permissions reproduce`, () => {
    const pack = read('pack.yml');
    assert.deepEqual(pack, codeToolPack(inventory));
    const validate = schemaValidator(schema);
    assert.equal(validate(pack), true, JSON.stringify(validate.errors));
    for (const tool of inventory.tools) assert.equal(pack.mcp_integrations[inventory.name].permissions[tool], 'allow');
    assert.deepEqual(read('commands.json').commands.map(command => command.name), inventory.commands);
  });
  test(`${inventory.name} allows CLI and aliased MCP operations in all profiles`,
    {skip: !process.env.SHIELD_BINARY}, () => {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack',
        fileURLToPath(new URL('pack.yml', directory)), '--cases', fileURLToPath(new URL('cases.json', directory))],
      {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
      assert.equal(report.cases.length, read('cases.json').cases.length);
    });
}
