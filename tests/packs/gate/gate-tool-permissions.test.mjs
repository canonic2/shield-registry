// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, gateToolPermissionsPack, guide, previous, version} from '../../../src/packs/gate/build-tool-permissions.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const capability = 'mcp-tool-permissions-v1';

// The Gate MCP tools the pack reviews, including the retained gate_docs_*
// aliases.
const tools = ['add', 'add_preview', 'apply', 'apply_preview', 'attach', 'branch_fast_forward',
  'branch_fast_forward_preview', 'branch_list', 'branch_remove', 'branch_remove_preview', 'check', 'commit',
  'commit_preview', 'diff', 'discard', 'discard_preview', 'docs_list', 'docs_read', 'docs_search', 'doctor', 'explain',
  'fetch', 'fetch_preview', 'gate_docs_list', 'gate_docs_read', 'gate_docs_search', 'init', 'merge', 'merge_preview',
  'migrate', 'migrate_preview', 'push', 'push_preview', 'rebase', 'rebase_preview', 'recover', 'remote_add',
  'remote_list', 'remote_remove', 'remote_remove_preview', 'remote_rename', 'remote_rename_preview', 'remote_set_url',
  'remote_set_url_preview', 'remote_show', 'rename', 'rename_preview', 'session_promote', 'session_remove',
  'session_remove_preview', 'session_resume', 'session_start', 'session_status', 'session_stop', 'setup',
  'setup_preview', 'status', 'switch', 'sync', 'sync_preview', 'worktree_add', 'worktree_list', 'worktree_remove',
  'worktree_remove_preview', 'worktree_repair', 'worktree_status'];
// Strict refuses every call to these; the other profiles ask.
const strictlyDenied = ['remote_remove', 'remote_rename', 'remote_set_url', 'session_remove'];

test('the candidate allows every Gate tool, denies strict-only refusals natively and keeps everything else', async () => {
  assert.equal(tools.length, 66);
  const pack = json('pack.yml');
  const expected = json('pack.yml', previous);
  expected.version = version;
  expected.engines.shield = '>=0.82.0, <1.0.0';
  expected.capabilities = [...expected.capabilities, capability].sort();
  expected.mcp_integrations.gate.permissions = Object.fromEntries(tools.map(tool =>
    [tool, strictlyDenied.includes(tool) ? {loose: 'allow', recommended: 'allow', strict: 'deny'} : 'allow']));
  assert.deepEqual(pack, expected);
  assert.deepEqual(pack, await gateToolPermissionsPack());
  assert.equal(read('README.md').toString(), guide);
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), fixtures);
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    assert.deepEqual(read(file), read(file, previous), file);
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/gate/${version}/pack.yml`).length, 1);
});

test('the native Deny matches tools whose every strict rule denies', () => {
  const pack = json('pack.yml');
  const mcp = pack.rules.filter(rule => rule.conditions?.domain === 'mcp');
  const strict = tool => mcp.filter(rule => {
    const selector = rule.conditions.tool;
    return selector === tool || selector.one_of?.includes(tool) || (selector.not && !selector.not.one_of.includes(tool));
  }).map(rule => rule.decision.strict);
  assert.deepEqual(tools.filter(tool => strict(tool).every(decision => decision === 'deny')), strictlyDenied);
});

test('the source schema admits more than 64 tool permissions', () => {
  const validate = schemaValidator(schema);
  const pack = json('pack.yml');
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const missing = structuredClone(pack);
  missing.capabilities = missing.capabilities.filter(name => name !== capability);
  assert.equal(validate(missing), false);
});

test('Shield admits the candidate and keeps its Asks and strict refusals',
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
    const connection = {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'},
      agents: {claude: 'gate', codex: 'gate'}, packs: {'canonic/gate': 'gate'}};
    const cases = [
      ['status', 'strict', 'status', {}, 'allow'],
      ['commit', 'recommended', 'commit', {}, 'allow'],
      ['amend', 'strict', 'commit', {amend: true}, 'ask'],
      ['discard', 'loose', 'discard', {}, 'ask'],
      ['discard', 'strict', 'discard', {dry_run: true}, 'allow'],
      ['remote', 'recommended', 'remote_remove', {}, 'ask'],
      ['remote', 'strict', 'remote_set_url', {}, 'deny'],
      ['session', 'strict', 'session_remove', {dry_run: true}, 'deny'],
    ].map(([name, profile, tool, args, expected]) => ({
      name: `${name}-${tool}-${profile}`, profile, expected, mcp: {gate: connection},
      input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}},
    }));
    const temporary = mkdtempSync(join(tmpdir(), 'gate-tool-permissions-'));
    t.after(() => rmSync(temporary, {recursive: true, force: true}));
    const path = join(temporary, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    shield('test-pack', ['--cases', path]);
  });
