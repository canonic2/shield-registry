// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {baselineShieldCommands, baselineShieldPack, baselineShieldReleaseCases, destination, guide, previous} from '../../../src/packs/baseline/build-shield.mjs';
import {shieldCodexApplyArguments, shieldPatchPrepareToolCase, shieldRecurringProposal, shieldRequestApproval, shieldRestoreToolCase, shieldSessionModeToolCases, shieldSupersedingProposal, shieldToolCases} from '../../../src/packs/baseline/shield-cases.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';

const read = (name, root = destination) => JSON.parse(readFileSync(new URL(name, root)));

test('Baseline preserves the authenticated published release and its companion files', async () => {
  const publicDirectory = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const releases = catalog.releases ?? catalog.packs;
  assert.ok(releases.some(row => row.id === 'canonic/baseline' && row.version === '0.18.0'));
  for (const [version, source] of [['0.18.0', previous], ['0.19.0', destination]]) {
    const entry = releases.find(row => row.id === 'canonic/baseline' && row.version === version);
    if (!entry) continue;
    const published = new URL('.', new URL(entry.path, publicDirectory));
    for (const file of ['pack.yml', 'commands.json', 'cases.json', 'README.md', 'LICENSE'])
      assert.deepEqual(readFileSync(new URL(file, source)), readFileSync(new URL(file, published)),
        `Published Baseline ${version} ${file} requires a successor version`);
  }
});

test('Baseline Shield sources reproduce the pending release and retain the published policy and fixtures', async () => {
  const pack = read('pack.yml');
  const cases = read('cases.json');
  const commands = read('commands.json');
  assert.deepEqual(pack, await baselineShieldPack());
  assert.deepEqual(cases, await baselineShieldReleaseCases());
  assert.deepEqual(commands, await baselineShieldCommands());
  assert.equal(readFileSync(new URL('README.md', destination), 'utf8'), guide());
  assert.deepEqual(readFileSync(new URL('LICENSE', destination)), readFileSync(new URL('LICENSE', previous)));

  const validate = schemaValidator(schema);
  for (const document of [pack, cases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const prior = read('pack.yml', previous);
  assert.deepEqual(pack.engines, prior.engines);
  assert.deepEqual(pack.capabilities, prior.capabilities);
  assert.deepEqual(pack.rules.filter(rule => !rule.id.startsWith('shield-')), prior.rules);
  assert.deepEqual(Object.fromEntries(Object.entries(pack.mcp_integrations)
    .filter(([name]) => !name.startsWith('shield-'))), prior.mcp_integrations);
  const earlierCases = read('cases.json', previous).cases;
  assert.deepEqual(cases.cases.slice(0, earlierCases.length), earlierCases);
  assert.deepEqual(commands.commands.filter(row => row.name !== 'shield'), read('commands.json', previous).commands);
  assert.deepEqual(commands.commands.find(row => row.name === 'shield')?.rule_ids, ['shield-version', 'shield-help']);

  const manifest = read('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/baseline/0.19.0/pack.yml').length, 1);
  assert.deepEqual(manifest.commands['canonic/baseline'], ['shield']);
});

test('Production Shield admits the complete Baseline and decides CLI and MCP boundaries in all profiles',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack',
      fileURLToPath(new URL('pack.yml', destination)), '--cases', baselinePreviewCasesPath(t, new URL('cases.json', destination))],
    {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, read('cases.json').cases.length);
    t.diagnostic(`Verified ${report.cases.length} Baseline decisions.`);
  });

function readCatalog(project, agent) {
  const requests = [
    {id: 1, method: 'initialize', params: {protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: {name: 'Acme', version: '1'}}},
    {method: 'notifications/initialized'},
    {id: 2, method: 'tools/list'},
  ];
  const args = ['mcp', 'serve', '--project', '.'];
  if (agent) args.push('--agent', agent);
  const result = spawnSync(process.env.SHIELD_BINARY, args, {
    cwd: project, encoding: 'utf8', timeout: 10000, maxBuffer: 4 * 1024 * 1024,
    input: requests.map(request => JSON.stringify({jsonrpc: '2.0', ...request})).join('\n') + '\n',
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const replies = result.stdout.trim().split('\n').map(line => JSON.parse(line));
  const catalog = replies.find(reply => reply.id === 2)?.result?.tools;
  assert.ok(Array.isArray(catalog), JSON.stringify(replies));
  return new Map(catalog.map(tool => [tool.name, tool]));
}

test('Baseline classifies the installed Shield MCP catalog, including first-run compatibility',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-baseline-mcp-'));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    const tools = readCatalog(project);
    const version = spawnSync(process.env.SHIELD_BINARY, ['--version'], {encoding: 'utf8', timeout: 10000});
    assert.ifError(version.error);
    assert.equal(version.status, 0, version.stderr);
    const parsed = /^shield (\d+)\.(\d+)\.\d+\b/.exec(version.stdout);
    assert.ok(parsed, version.stdout);
    const hasRestore = Number(parsed[1]) > 0 || Number(parsed[2]) >= 56;
    if (Number(parsed[1]) > 0 || Number(parsed[2]) >= 63) {
      const proposal = tools.get('policy_propose');
      const validate = schemaValidator(proposal.inputSchema);
      const {command_checks} = shieldRecurringProposal;
      assert.equal(validate(shieldRecurringProposal), true, JSON.stringify(validate.errors));
      if (Number(parsed[1]) > 0 || Number(parsed[2]) >= 78) {
        assert.equal(validate(shieldSupersedingProposal), true, JSON.stringify(validate.errors));
        assert.equal(validate({...shieldSupersedingProposal, supersedes_proposal_id: 42}), false);
      }
      for (const checks of [[], [command_checks[0], command_checks[1]],
        Array.from({length: 34}, (_, index) => command_checks[index % command_checks.length]),
        [{...command_checks[0], expected: 'invalid'}, ...command_checks.slice(1)]]) {
        assert.equal(validate({...shieldRecurringProposal, command_checks: checks}), false, JSON.stringify(checks));
      }
    }
    if (Number(parsed[1]) > 0 || Number(parsed[2]) >= 61) {
      const {single, group} = shieldRequestApproval;
      for (const agent of ['claude', 'codex']) {
        const approval = readCatalog(project, agent).get('request_approve');
        assert.ok(approval, agent);
        assert.match(approval.description, /Supply exactly one/);
        assert.equal(approval.annotations.readOnlyHint, false);
        for (const keyword of ['oneOf', 'anyOf', 'allOf'])
          assert.equal(Object.hasOwn(approval.inputSchema, keyword), false, agent);
        const validate = schemaValidator(approval.inputSchema);
        for (const args of [single, group])
          assert.equal(validate(args), true, JSON.stringify({agent, args, errors: validate.errors}));
        for (const args of [{}, {...single, ...group}, {request_ids: []},
          {request_ids: [single.request_id, single.request_id]}, {request_ids: [123]},
          {request_ids: Array.from({length: 9}, (_, index) => `hook-request-acme-${index}`)}])
          assert.equal(validate(args), false, JSON.stringify({agent, args}));
      }
    }
    const hasSessionModes = Number(parsed[1]) > 0 || Number(parsed[2]) >= 69;
    // Baseline 0.21.17 classifies Shield 0.81.0's patch_prepare.
    const hasPatchPrepare = Number(parsed[1]) > 0 || Number(parsed[2]) >= 81;
    // Shield 0.88.0 removed protection_set with its protected-file setting.
    const hasProtection = Number(parsed[1]) === 0 && Number(parsed[2]) < 88;
    const currentTools = shieldToolCases.filter(([name]) => hasProtection || name !== 'protection_set');
    const interfaceCases = [...currentTools, ...(hasRestore ? [shieldRestoreToolCase] : []),
      ...(hasSessionModes ? shieldSessionModeToolCases : []), ...(hasPatchPrepare ? [shieldPatchPrepareToolCase] : [])];
    if (hasSessionModes) {
      const set = tools.get('session_mode_set');
      assert.deepEqual(set.inputSchema.required, ['mode']);
      assert.deepEqual(set.inputSchema.properties.mode.enum, ['default', 'deny-asks', 'allow-asks', 'allow-all']);
      assert.equal(set.annotations.readOnlyHint, false);
      assert.equal(tools.get('session_mode_show').annotations.readOnlyHint, true);
    }
    const fixtures = interfaceCases.map(([name]) => name).sort();
    assert.deepEqual([...tools.keys()].filter(name => name !== 'init').sort(),
      fixtures.filter(name => name !== 'init'));
    assert.ok(fixtures.includes('init'));
    assert.deepEqual(tools.get('init')?.inputSchema.required, ['agents']);
    const review = tools.get('policy_review');
    assert.deepEqual(review.inputSchema.required, ['proposal_id']);
    assert.deepEqual(review.inputSchema.properties.proposal_id, {type: 'string', minLength: 1, maxLength: 128});
    assert.equal(review.annotations.readOnlyHint, false);
    if (Number(parsed[1]) > 0 || Number(parsed[2]) >= 60) {
      const apply = tools.get('policy_apply');
      const validate = schemaValidator(apply.inputSchema);
      const retained = {proposal_id: 'proposal-a', candidate_digest: 'digest-a', changes: [],
        review: {packs: {}, comparison: {}}};
      assert.equal(apply.annotations.readOnlyHint, false);
      assert.equal(apply.annotations.destructiveHint, true);
      for (const args of [shieldCodexApplyArguments, retained])
        assert.equal(validate(args), true, JSON.stringify(validate.errors));
      for (const args of [{}, {...shieldCodexApplyArguments, reference: 'short'},
        {...shieldCodexApplyArguments, proposal_id: 'proposal-a'}])
        assert.equal(validate(args), false, JSON.stringify(args));
    }
    if (hasRestore) {
      const restore = tools.get('pack_restore');
      assert.deepEqual(restore.inputSchema,
        {type: 'object', properties: {}, required: [], additionalProperties: false});
      assert.equal(restore.annotations.readOnlyHint, false);
      assert.equal(restore.annotations.destructiveHint, false);
      assert.equal(restore.annotations.openWorldHint, true);
    }
    for (const name of ['pack_add', 'pack_configure', 'pack_remove', 'pack_update',
      'rule_add', 'rule_edit', 'rule_remove', 'registry_add'])
      assert.equal(tools.get(name).inputSchema.properties.review.type, 'boolean', name);
    const registry = tools.get('registry_add').inputSchema;
    assert.equal(registry.properties.review_ref.type, 'string');
    assert.deepEqual(registry.dependentRequired.discard, ['review_ref']);
    assert.deepEqual(tools.get('pack_remove').inputSchema.then.required, ['reference']);
    assert.equal(tools.get('setup').inputSchema.properties.agents.type, 'array');
    assert.equal(tools.get('mcp_setup').inputSchema.properties.repair.type, 'boolean');
    assert.equal(tools.get('mcp_setup_preview').annotations.readOnlyHint, true);
    assert.ok(tools.get('docs_read').inputSchema.required.includes('path'));
    if (Number(parsed[1]) > 0 || Number(parsed[2]) >= 59) {
      const docs = tools.get('docs_read');
      const validate = schemaValidator(docs.inputSchema);
      const path = 'getting-started.md';
      assert.equal(docs.annotations.readOnlyHint, true);
      assert.equal(validate({path, offset: 1, limit: 1}), true, JSON.stringify(validate.errors));
      for (const offset of [-1, 0.5, '1']) assert.equal(validate({path, offset}), false);
    }
    if (Number(parsed[1]) > 0 || Number(parsed[2]) >= 57) {
      const ruleList = tools.get('rule_list');
      assert.equal(ruleList.annotations.readOnlyHint, true);
      const validate = schemaValidator(ruleList.inputSchema);
      const pack_selector = 'pack:15b30c2d-114b-4088-8a21-189c07e49f51';
      for (const args of [
        {}, {pack_selector}, {section: 'shared'}, {section: 'shared', pack_selector},
        {section: 'invocations', pack_selector}, {section: 'command_sets', pack_selector},
        {rule_ref: {scope: 'custom', rule_id: 'acme-rule'}},
      ]) assert.equal(validate(args), true, JSON.stringify({args, errors: validate.errors}));
      for (const args of [
        {section: 'invocations'}, {section: 'command_sets'}, {pack_selector: 123},
        {rule_ref: {scope: 'custom', rule_id: 'acme-rule'}, pack_selector},
      ]) assert.equal(validate(args), false, JSON.stringify(args));
    }
  });
