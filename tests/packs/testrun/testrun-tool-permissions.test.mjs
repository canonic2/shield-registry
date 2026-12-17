// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, guide, previous, testrunToolPermissionsPack, version} from '../../../src/packs/testrun/build-tool-permissions.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const capability = 'mcp-tool-permissions-v1';

// Testrun 0.22's MCP catalog, as its server lists it, and the docs aliases the
// pack still covers.
const current = ['act', 'app_install', 'app_list', 'app_uninstall', 'audio_probe', 'browser_cancel', 'browser_connect',
  'browser_disconnect', 'browser_doctor', 'browser_list', 'browser_send', 'browser_status', 'build_cancel', 'build_log',
  'build_start', 'build_status', 'cancel', 'clipboard_read', 'config_check', 'config_init', 'config_schema', 'config_show',
  'connect', 'control_acquire', 'control_release', 'control_status', 'developer_mode_reveal', 'developer_support_install',
  'diagnostics_analysis_cancel', 'diagnostics_analysis_status', 'diagnostics_analyze', 'diagnostics_capabilities',
  'diagnostics_close', 'diagnostics_compare', 'diagnostics_export', 'diagnostics_open', 'diagnostics_plan',
  'diagnostics_prepare', 'diagnostics_project', 'diagnostics_query', 'diagnostics_read', 'diagnostics_remove',
  'diagnostics_start', 'diagnostics_status', 'diagnostics_stop', 'disconnect', 'docs_list', 'docs_read', 'docs_search',
  'doctor', 'media_send', 'media_status', 'network_set', 'observe', 'preview_start', 'preview_status', 'preview_stop',
  'project_discover', 'project_init', 'project_init_preview', 'project_list', 'project_open', 'project_show',
  'project_start', 'project_status', 'recording_start', 'recording_status', 'recording_stop', 'snapshot_accept', 'status',
  'suite_run', 'target_list', 'ui_find', 'ui_read', 'ui_snapshot', 'volume_get', 'volume_set', 'wait'];
const retained = ['testrun_docs_list', 'testrun_docs_read', 'testrun_docs_search'];

test('the candidate allows every Testrun tool in the agent-neutral form and keeps everything else', async () => {
  assert.equal(current.length, 78);
  const pack = json('pack.yml');
  const expected = json('pack.yml', previous);
  expected.version = version;
  expected.engines.shield = '>=0.82.0, <1.0.0';
  expected.capabilities = [...expected.capabilities, capability].sort();
  expected.mcp_integrations.testrun.permissions =
    Object.fromEntries([...current, ...retained].sort().map(tool => [tool, 'allow']));
  assert.deepEqual(pack, expected);
  assert.deepEqual(pack, await testrunToolPermissionsPack());
  assert.equal(read('README.md').toString(), guide);
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), fixtures);
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    assert.deepEqual(read(file), read(file, previous), file);
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/testrun/${version}/pack.yml`).length, 1);
});

test('the source schema admits more than 64 tool permissions', () => {
  const validate = schemaValidator(schema);
  const pack = json('pack.yml');
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const missing = structuredClone(pack);
  missing.capabilities = missing.capabilities.filter(name => name !== capability);
  assert.equal(validate(missing), false);
});

test('Shield admits the candidate and still asks before program targets, suites and snapshots',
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

    // The connection names both agents, so the declarations reach Claude Code
    // and Codex, and the calls keep Shield's own decisions.
    const connection = {transport: {type: 'defaults', pack: 'canonic/testrun', integration: 'testrun'},
      agents: {claude: 'testrun', codex: 'testrun'}, packs: {'canonic/testrun': 'testrun'}};
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => [
      ['docs', 'docs_list', {}, 'allow'],
      ['observe', 'observe', {targetId: 'chromium-1'}, 'allow'],
      ['suite', 'suite_run', {}, 'ask'],
      ['snapshots', 'snapshot_accept', {}, 'ask'],
      ['program', 'connect', {kind: 'command'}, 'ask'],
    ].map(([name, tool, args, expected]) => ({
      name: `${name}-${profile}`, profile, expected, mcp: {testrun: connection},
      input: {kind: 'mcp', server: 'testrun', tool, arguments: args, original_input: {}},
    })));
    const temporary = mkdtempSync(join(tmpdir(), 'testrun-tool-permissions-'));
    t.after(() => rmSync(temporary, {recursive: true, force: true}));
    const path = join(temporary, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    shield('test-pack', ['--cases', path]);
  });
