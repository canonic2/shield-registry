// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, guide, previous, version, workbenchToolPermissionsPack} from '../../../src/packs/workbench/build-tool-permissions.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {mcpCase, profiles} from '../../../src/packs/workbench/cases.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const capability = 'mcp-tool-permissions-v1';

const workbenchTools = ['annotation_list', 'config_show', 'docs_list', 'docs_read', 'docs_search',
  'image_edit', 'image_inspect', 'image_list', 'page_check', 'page_compare', 'page_console', 'page_inspect',
  'page_interact', 'page_list', 'page_resolve', 'page_screenshot', 'page_sheet', 'page_snapshot', 'page_start', 'page_stop',
  'view_set', 'view_show'];

test('the candidate allows every Workbench tool in the agent-neutral form and keeps everything else', async () => {
  const pack = json('pack.yml');
  const expected = json('pack.yml', previous);
  expected.version = version;
  expected.engines.shield = '>=0.81.0, <1.0.0';
  expected.capabilities = expected.capabilities.filter(name => name !== 'claude-mcp-permissions-v1');
  expected.capabilities.push(capability);
  expected.capabilities.sort();
  delete expected.mcp_integrations.workbench.agents;
  expected.mcp_integrations.workbench.permissions = Object.fromEntries(workbenchTools.map(tool => [tool, 'allow']));
  assert.deepEqual(pack, expected);
  assert.deepEqual(pack, await workbenchToolPermissionsPack());
  assert.equal(read('README.md').toString(), guide);
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), fixtures);
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    assert.deepEqual(read(file), read(file, previous), file);
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/workbench/${version}/pack.yml`).length, 1);
});

test('the source schema requires exact neutral MCP tools, the matching capability and one form per integration', () => {
  const validate = schemaValidator(schema);
  const pack = json('pack.yml');
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const missing = structuredClone(pack);
  missing.capabilities = missing.capabilities.filter(name => name !== capability);
  assert.equal(validate(missing), false);
  const both = structuredClone(pack);
  both.capabilities = [...both.capabilities, 'claude-mcp-permissions-v1'].sort();
  both.mcp_integrations.workbench.agents = {claude: {permissions: {image_edit: 'allow'}}};
  assert.equal(validate(both), false);
  for (const permissions of [{}, {'image_*': 'allow'}, {mcp__workbench__image_edit: 'allow'}, {image_edit: 'prompt'}]) {
    const invalid = structuredClone(pack);
    invalid.mcp_integrations.workbench.permissions = permissions;
    assert.equal(validate(invalid), false, JSON.stringify(permissions));
  }
  assert.equal(validate(json('pack.yml', previous)), true, 'the published Claude-only form stays valid');
});

test('Shield admits the candidate and applies the existing path policy to Claude and Codex image calls',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const pack = fileURLToPath(new URL('pack.yml', directory));
    const shield = (command, extra = []) => {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', command, '--pack', pack, ...extra],
        {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stdout + result.stderr);
    };
    shield('validate');
    for (const file of await caseFileNames(directory))
      shield('test-pack', ['--cases', fileURLToPath(new URL(file, directory))]);

    const file = join(process.cwd(), 'fixtures', 'hero.png');
    const out = join(process.cwd(), 'fixtures', 'outputs');
    const mask = join(process.cwd(), 'fixtures', 'mask.png');
    const outside = '/outside/acme.png';
    const cases = profiles.flatMap(profile => [
      ['approved', {file, out, steps: [{mask: {file: mask}}]}, 'allow'],
      ['source-outside', {file: outside, out}, 'ask'],
      ['mask-outside', {file, out, steps: [{mask: {file: outside}}]}, 'ask'],
      ['output-outside', {file, out: outside}, 'ask'],
      ['relative-output', {file, out: 'fixtures/outputs'}, 'ask'],
      ['page-resolve', {target: {page: 'design/home.html'}}, 'allow', 'page_resolve'],
    ].map(([name, args, expected, tool = 'image_edit']) => {
      const fixture = mcpCase(`${name}-${profile}`, profile, tool, {args, expected});
      fixture.mcp.workbench.agents = {claude: 'workbench', codex: 'workbench'};
      return fixture;
    }));
    const temporary = mkdtempSync(join(tmpdir(), 'workbench-tool-permissions-'));
    t.after(() => rmSync(temporary, {recursive: true, force: true}));
    const path = join(temporary, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    shield('test-pack', ['--cases', path]);
  });
