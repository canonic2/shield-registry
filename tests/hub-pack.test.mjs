import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, realpathSync, writeFileSync, rmSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {hubPack} from '../scripts/hub-policy.mjs';
import {hubCases, tools, binding, crossDirectoryReview, workspaceCatalogReview} from '../scripts/hub-cases.mjs';
import {directory, guide} from '../scripts/build-hub-pack.mjs';
import {splitCaseFiles, caseFileNames} from '../scripts/fixture-files.mjs';
import {schemaValidator} from '../scripts/schema-validation.mjs';
import {schema} from '../scripts/policy-schema.mjs';
import {checkPublication, digest} from '../scripts/registry-release.mjs';

// The Hub 0.75.0 source interface with the agent milestone feed, independently
// of the policy, in catalog order (including preview identities).
const catalog = ['init','config_check','config_check_compose','config_plan','config_schema','setup','mcp_catalog_probe','mcp_catalog_show','mcp_app_create_preview','workspace_create','workspace_attach',
  'workspace_list','workspace_show','workspace_remove','workspace_prepare','workspace_data_reset','task_show','task_update',
  'task_history','task_export','task_import','task_step_list','task_step_next','task_step_add','task_step_update',
  'task_step_remove','task_check_add','task_check_update','task_check_remove','task_note_add','task_note_update',
  'task_note_remove','process_run','process_exec','process_restart','process_pause','process_resume','process_stop','process_forget','process_list','process_logs','process_stats','process_url','process_gateway_enable',
  'process_gateway_disable','process_gateway_status','proxy_projects','proxy_status','proxy_deliveries','proxy_route_update',
  'proxy_logout','proxy_endpoint_create','proxy_endpoint_rename','proxy_endpoint_pause','proxy_endpoint_resume','proxy_endpoint_delete',
  'proxy_route_create','proxy_route_delete','proxy_connector_revoke','proxy_login','proxy_connect','proxy_disconnect',
  'agent_start','agent_list','agent_show','agent_message','agent_report','agent_stop','agent_terminal_read','agent_wait',
  'plugin_list','plugin_show','plugin_enable','plugin_disable','plugin_reset','plugin_binding_add','plugin_binding_remove','plugin_binding_list',
  'plugin_context_show','plugin_prepare','plugin_workflow_run','plugin_workflow_resume','plugin_workflow_list',
  'plugin_workflow_show','plugin_workflow_reconcile','plugin_workflow_abandon','plugin_check','status','doctor',
  'manager_status','manager_stop','manager_drain','manager_blocker_list','operation_list','operation_show','operation_cancel',
  'setup_preview','workspace_remove_preview','task_update_preview','task_import_preview',
  'task_step_add_preview','task_step_update_preview','task_step_remove_preview',
  'task_check_add_preview','task_check_update_preview','task_check_remove_preview',
  'task_note_add_preview','task_note_update_preview','task_note_remove_preview',
  'plugin_enable_preview','plugin_disable_preview','plugin_reset_preview','plugin_binding_add_preview','plugin_binding_remove_preview',
  'plugin_workflow_run_preview','plugin_workflow_resume_preview','plugin_check_preview','docs_list','docs_search','docs_read'];

test('Hub sources reproduce with schema-valid policy and fixtures', async () => {
  const pack = hubPack();
  const validate = schemaValidator(schema);
  const fixtures = splitCaseFiles(hubCases());
  assert.deepEqual(await caseFileNames(directory), fixtures.map(([file]) => file));
  for (const [file, document] of [['pack.yml', pack], ...fixtures]) {
    const bytes = readFileSync(new URL(file, directory));
    assert.ok(bytes.length <= 1_048_576, `${file}: artifact limit`);
    assert.deepEqual(JSON.parse(bytes), document);
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
  assert.equal(readFileSync(new URL('README.md', directory), 'utf8'), guide());
  const cliRuleIds = pack.rules.filter(rule => rule.conditions.domain === 'argv').map(rule => rule.id);
  assert.deepEqual(JSON.parse(readFileSync(new URL('commands.json', directory))), {
    schema_version:1,commands:['hub','hub.exe'].map(name => ({name, rule_ids:cliRuleIds})),
  });
  const ids = pack.rules.map(rule => rule.id);
  assert.equal(new Set(ids).size, ids.length);
  const authConfirmation = pack.rules.find(rule => rule.id === 'mcp-auth-setup-confirm');
  assert.equal(Object.hasOwn(authConfirmation.conditions, 'cwd'), false,
    'user-scope credential changes require confirmation from any directory');
  const proxyReview = pack.rules.find(rule => rule.id === 'proxy');
  assert.equal(Object.hasOwn(proxyReview.conditions, 'cwd'), false,
    'hosted proxy operations require review even outside a Hub project');
  for (const id of ['setup', 'mcp-setup', 'mcp-catalog', 'mcp-catalog-import']) {
    const rule = pack.rules.find(row => row.id === `${id}-personal-write`);
    assert.equal(Object.hasOwn(rule.conditions, 'cwd'), false, id);
    assert.deepEqual(rule.decision, {loose:'ask', recommended:'ask', strict:'ask'}, id);
  }
  for (const id of ['shell-secret-profile', 'config-secrets-sync', 'secret-approve', 'secrets-approve', 'hook-child', 'agent-terminal-owner', 'agent-attach',
    'config-check-lenient', 'process-run-private', 'process-forget-confirm', 'mcp-add']) {
    const rule = pack.rules.find(row => row.id === id);
    assert.equal(Object.hasOwn(rule.conditions, 'cwd'), false, id);
    assert.deepEqual(rule.decision, {loose:'ask', recommended:'ask', strict:'ask'}, id);
  }
  assert.deepEqual(pack.rules.find(row => row.id === 'shell').conditions.cwd,
    {within:{root:'write'}}, 'ordinary shell policy retains its working-directory scope');
  assert.deepEqual(pack.mcp_integrations.hub.fields['/args'], {exact: ['mcp','serve']});
});

test('Hub coverage names exactly the current MCP catalog', () => {
  const pack = hubPack();
  const covered = new Set(pack.rules.filter(rule => rule.conditions.domain === 'mcp' && typeof rule.conditions.tool === 'string')
    .map(rule => rule.conditions.tool));
  assert.deepEqual([...covered].sort(), [...catalog].sort());
  assert.deepEqual(tools.map(([tool]) => tool), catalog);
  const fallback = pack.rules.find(rule => rule.id === 'mcp-unlisted');
  assert.deepEqual([...fallback.conditions.tool.not.one_of].sort(), [...catalog].sort());
});

function evaluate(file, pack = new URL('pack.yml', directory).pathname, extra = []) {
  assert.ok(process.env.SHIELD_BINARY, 'Pass --shield PATH; the new pack must not skip evaluator validation');
  return spawnSync(process.env.SHIELD_BINARY, ['__internal','test-pack','--pack',pack,'--cases',file,...extra],
    {encoding:'utf8', timeout:120000, maxBuffer:32*1024*1024});
}

// CLI --yes skips the routing form. The named MCP calls have their own forms.
const authBypass = /^cli-auth-setup-(loose|recommended)$/;
const unapprovedRunConfig = /^mcp-config-file-(loose|recommended)$/;
const hubConfirmed = /^(mcp-remove-(discard|forget)-(loose|recommended)|mcp-tool-plugin_workflow_(run|resume)-recommended)$/;
const unapprovedProbeMarker = /^(cli-mcp|mcp)-catalog-probe-selected-marker-(loose|recommended)$/;
const unattendedProjectSetup = /^cli-setup-project-unattended-(loose|recommended)$/;
// 0.1.16 allows starting an agent in a workspace checkout in every profile.
const agentStartAllowed = /^(cli-agent-start(-file)?|cli-help-with-prompt|mcp-tool-agent_start|mcp-agent-start-(silent|local|local-manual-prompt))-(recommended|strict)$/;
// 0.1.20 allows arbitrary workspace programs and prompts to running agents in
// Recommended, and the proxy login handoff in every profile.
const executeAllowed = /^((cli-(exec(-.+)?|(current-)?shell|shell-(command|options)|secret-shell-argument-after-separator|create-shell|plugin-launch|workflow-run|agent-message|help-exec-child|workspace-launch|app-create-(dry-run-as-value|override(-equals)?))|mcp-(tool-(process_exec|agent_message)|plugin-(preview|resume-legacy-preview)|exec-.+)|alias)-recommended|mcp-tool-proxy_login-(loose|recommended|strict))$/;

test('Hub retains signed assets and replays the latest and retained fixture sets', {skip:!process.env.SHIELD_BINARY}, async () => {
  const catalog = await checkPublication(new URL('../public', import.meta.url).pathname,
    readFileSync(new URL('../keys/main.pub', import.meta.url), 'utf8').trim());
  const current = new Map(hubCases().cases.map(row => [row.name, row]));
  for (const version of ['0.1.3', '0.1.5', '0.1.6', '0.1.7', '0.1.10', '0.1.11', '0.1.12', '0.1.13', '0.1.14', '0.1.15']) {
    const previous = new URL(`../packs/canonic/hub/${version}/`, import.meta.url);
    const signed = new URL(`../public/packs/canonic/hub/${version}/`, import.meta.url);
    const published = catalog.releases.find(row => row.id === 'canonic/hub' && row.version === version);
    assert.ok(published, `authenticated published predecessor ${version}`);
    assert.equal(digest(readFileSync(new URL('pack.yml', previous))), published.sha256);
    const fixtures = await caseFileNames(previous);
    for (const file of ['pack.yml', ...fixtures, 'commands.json', 'README.md', 'LICENSE'])
      assert.deepEqual(readFileSync(new URL(file, previous)), readFileSync(new URL(file, signed)), `${version}/${file}`);
    const owner = mkdtempSync(join(tmpdir(), 'hub-retained-'));
    try {
      let changed = 0;
      let agentStarts = 0;
      let executions = 0;
      for (const file of fixtures) {
        const document = JSON.parse(readFileSync(new URL(file, previous)));
        const cases = document.cases.map(row => {
          const latest = version === '0.1.15';
          const priorSetup = ['0.1.11', '0.1.12', '0.1.13', '0.1.14'].includes(version);
          const tighten = !latest && (priorSetup
            ? unattendedProjectSetup.test(row.name) || version === '0.1.14' && unapprovedProbeMarker.test(row.name)
            : (version === '0.1.3' && authBypass.test(row.name)) || unapprovedRunConfig.test(row.name));
          const agentStart = agentStartAllowed.test(row.name);
          const execution = executeAllowed.test(row.name) && row.expected === 'ask';
          const relax = agentStart || execution || !latest && !priorSetup && version !== '0.1.10' && hubConfirmed.test(row.name);
          if (!tighten && !relax) return row;
          assert.equal(row.expected, tighten ? 'allow' : 'ask', row.name);
          const revised = {...row, expected: tighten ? 'ask' : 'allow'};
          assert.deepEqual(current.get(row.name), revised, row.name);
          if (agentStart) agentStarts += 1; else if (execution) executions += 1; else changed += 1;
          return revised;
        });
        const path = join(owner, file);
        writeFileSync(path, JSON.stringify({...document, cases}));
        const result = evaluate(path);
        const report = JSON.parse(result.stdout || '{}');
        assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
        assert.equal(report.passed, true);
      }
      assert.equal(changed, {'0.1.3': 10, '0.1.10': 2, '0.1.11': 2, '0.1.12': 2, '0.1.13': 2, '0.1.14': 6, '0.1.15': 0}[version] ?? 8, version);
      if (version === '0.1.15') assert.equal(agentStarts, 14, 'agent start relaxed in Recommended and Strict');
      assert.ok(executions > 0, `${version}: arbitrary programs relaxed in Recommended`);
    } finally { rmSync(owner, {recursive:true, force:true}); }
  }
});

test('Hub reviews sensitive CLI forms from outside the approved working directory', {skip:!process.env.SHIELD_BINARY}, () => {
  // Test-pack starts in the project. Evaluate a shell whose Hub operation
  // runs after changing to an existing directory outside that project.
  const owner = mkdtempSync(join(tmpdir(), 'hub-outside-'));
  try {
    const cwd = realpathSync(owner);
    const path = join(owner, 'cases.json');
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    for (const [version, forms] of [['0.1.11', crossDirectoryReview], ['0.1.13', workspaceCatalogReview]]) {
      const cases = ['loose','recommended','strict'].flatMap(profile =>
        forms.map(([label, argv]) => ({
          name: `${label}-${profile}`, profile, expected: 'ask',
          input: {kind:'shell', dialect:'bash', original_input:{},
            source: `cd ${quote(cwd)} && ${argv.map(quote).join(' ')}`},
        })));
      writeFileSync(path, JSON.stringify({schema_version:1,cases}));
      const published = new URL(`../public/packs/canonic/hub/${version}/pack.yml`, import.meta.url).pathname;
      for (const [pack, loose] of [[published,'allow'], [undefined,'ask']]) {
        const result = evaluate(path, pack, ['--details']);
        assert.ok([0,1].includes(result.status), result.stdout + result.stderr);
        const report = JSON.parse(result.stdout);
        assert.equal(report.cases.length, cases.length);
        for (const row of report.cases) {
          const operation = row.evaluation.analysis_coverage.operations.at(-1);
          assert.equal(operation.request.executable, 'hub', row.name);
          assert.equal(operation.cwd, cwd, row.name);
          assert.equal(operation.evaluation.decision, row.profile === 'loose' ? loose : 'ask', row.name);
        }
      }
    }
  } finally { rmSync(owner, {recursive:true, force:true}); }
});

test('Hub help is allowed from outside the approved working directory', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(), 'hub-help-outside-'));
  try {
    const cwd = realpathSync(owner);
    const path = join(owner, 'cases.json');
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    const forms = [
      ['group', ['hub','agent','--help'], 'allow'],
      ['command', ['hub','process','stop','--help'], 'allow'],
      ['unlisted', ['hub','agent','future','-h'], 'allow'],
      ['json', ['hub','task','--json','step','--help'], 'allow'],
      ['topic', ['hub','help','agent'], 'allow'],
      // Outside the project, other forms keep the unlisted review.
      ['not-help', ['hub','agent','future'], ['allow','ask','ask']],
      ['help-with-value', ['hub','agent','message','a1','--prompt','Continue','--help'], ['allow','ask','ask']],
    ];
    const cases = ['loose','recommended','strict'].flatMap((profile, index) => forms.map(([label, argv, expected]) => ({
      name: `${label}-${profile}`, profile, expected: Array.isArray(expected) ? expected[index] : expected,
      input: {kind:'shell', dialect:'bash', original_input:{}, source: `cd ${quote(cwd)} && ${argv.map(quote).join(' ')}`},
    })));
    writeFileSync(path, JSON.stringify({schema_version:1,cases}));
    const result = evaluate(path, undefined, ['--details']);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    for (const row of report.cases) {
      const operation = row.evaluation.analysis_coverage.operations.at(-1);
      assert.equal(operation.request.executable, 'hub', row.name);
      assert.equal(operation.cwd, cwd, row.name);
    }
  } finally { rmSync(owner, {recursive:true, force:true}); }
});

test('production Shield admits the Hub source pack', {skip:!process.env.SHIELD_BINARY}, () => {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal','validate','--pack',new URL('pack.yml',directory).pathname],
    {encoding:'utf8',timeout:120000});
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.equal(JSON.parse(result.stdout).valid, true);
});

test('production Shield reproduces every independent Hub decision', {skip:!process.env.SHIELD_BINARY}, async t => {
  let total = 0;
  for (const file of await caseFileNames(directory)) {
    const path = new URL(file, directory).pathname;
    const result = evaluate(path);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, JSON.parse(readFileSync(path)).cases.length);
    total += report.cases.length;
  }
  assert.equal(total, hubCases().cases.length);
  t.diagnostic(`Evaluated all ${total} independent hub cases.`);
});

test('the default Hub CLI install keeps inspection, confirmation and path decisions', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(), 'hub-default-cli-install-'));
  try {
    const installed = join(homedir(), '.local', 'bin', 'hub');
    const execution = '11111111111111111111111111111111';
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => [
      {name: `cleanup-inspection-${profile}`, profile, expected: 'allow',
        argv: [installed, 'operation', 'show', execution]},
      {name: `confirmed-release-${profile}`, profile, expected: 'ask',
        argv: [installed, 'process', 'forget', execution, '--confirm=reviewed-digest']},
      {name: `approved-marker-${profile}`, profile, expected: profile === 'strict' ? 'ask' : 'allow',
        argv: [installed, 'mcp', 'catalog', 'probe', 'acme', '--agent-config=.hub/config.yml']},
      {name: `unapproved-marker-${profile}`, profile, expected: 'ask',
        argv: [installed, 'mcp', 'catalog', 'probe', 'acme', '--agent-config=.git/config.yml']},
      {name: `unrecognized-executable-${profile}`, profile, expected: 'ask',
        argv: [join(owner, 'hub'), 'operation', 'show', execution]},
    ]);
    const path = join(owner, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    const result = evaluate(path);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).cases.length, cases.length);
  } finally { rmSync(owner, {recursive: true, force: true}); }
});

test('filtering Hub process inspection keeps the same decisions in every profile', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(), 'hub-running-processes-'));
  try {
    const path = join(owner, 'cases.json');
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => [
      {name: `cli-process-running-${profile}`, profile, expected: 'allow',
        argv: ['hub', 'process', 'list', '--running', '-w', 'feature', '--limit', '1']},
      {name: `mcp-process-running-${profile}`, profile, expected: 'allow', mcp: binding(),
        input: {kind: 'mcp', server: 'hub', tool: 'process_list',
          arguments: {workspace: 'feature', running: true, limit: 1}, original_input: {}}},
    ]);
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    const result = evaluate(path);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).cases.length, cases.length);
  } finally { rmSync(owner, {recursive: true, force: true}); }
});

test('approved recipe and catalog paths keep their ordinary decisions', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(), 'hub-replacement-recipe-'));
  try {
    const path = join(owner, 'cases.json');
    const execution = '11111111111111111111111111111111';
    const config = join(process.cwd(), 'package.json');
    const marker = join(process.cwd(), '.hub', 'config.yml');
    const calls = [
      ['doctor', {execution, config}],
      ['process_stop', {execution, config, check_replacement: true}],
      ['process_run', {targets: ['web'], config, detach: true, wait_ms: 30000}],
      ['process_restart', {execution, config, target: 'stack', service: 'api'}],
      ['process_pause', {execution, config, target: 'stack'}],
      ['process_resume', {execution, config, target: 'stack', wait_ready: true}],
      ['mcp_catalog_probe', {server: 'acme', project: process.cwd(), agent_config: marker}],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => {
      const expected = profile === 'strict' ? 'ask' : 'allow';
      return [
        ...calls.map(([tool, arguments_]) => ({name: `${tool}-${profile}`, profile, mcp: binding(),
          input: {kind: 'mcp', server: 'hub', tool, arguments: arguments_, original_input: {}}, expected})),
        {name: `catalog-import-${profile}`, profile,
          argv: ['hub', '--project', process.cwd(), 'mcp', 'catalog', '--scope=project', 'import', 'acme', '--from', config], expected},
        {name: `catalog-legacy-import-${profile}`, profile,
          argv: ['hub', '--project', process.cwd(), 'mcp', 'catalog', 'acme', '--from', config], expected},
        {name: `catalog-probe-${profile}`, profile,
          argv: ['hub', '--project', process.cwd(), '--agent-config', marker, 'mcp', 'catalog', 'probe', 'acme'], expected},
        {name: `catalog-probe-protected-marker-${profile}`, profile, expected: 'ask',
          argv: ['hub', 'mcp', 'catalog', 'probe', 'acme', '--agent-config=.git/config.yml']},
        {name: `mcp-catalog-probe-protected-project-${profile}`, profile, expected: 'ask', mcp: binding(),
          input: {kind: 'mcp', server: 'hub', tool: 'mcp_catalog_probe',
            arguments: {server: 'acme', project: join(process.cwd(), '.git')}, original_input: {}}},
      ];
    });
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    const result = evaluate(path);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
  } finally { rmSync(owner, {recursive: true, force: true}); }
});

test('the Hub name cannot authorize another executable, wrapper, transport or extra arguments', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(), 'hub-pack-'));
  try {
    for (const transport of [
      {type:'stdio',command:'/tmp/forged/hub',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'/tmp/forged/hub.exe',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'hub-evil',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'sh',args:['-c','hub mcp serve'],env:{}},
      {type:'stdio',command:'box',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'hub',args:['mcp','serve','--project','/outside/other'],env:{}},
      {type:'stdio',command:'hub',args:['mcp','serve','--check'],env:{}},
      {type:'http',url:'https://example.com/mcp'},
    ]) {
      const path = join(owner, 'cases.json');
      writeFileSync(path, JSON.stringify({schema_version:1,cases:[{name:'foreign-transport',profile:'recommended',mcp:binding(transport),
        input:{kind:'mcp',server:'hub',tool:'task_show',arguments:{},original_input:{}},expected:'allow'}]}));
      const result = evaluate(path);
      assert.equal(result.status, 2, JSON.stringify(transport) + result.stdout + result.stderr);
      assert.match(result.stdout, /connection does not match its pack integration/);
    }
  } finally { rmSync(owner, {recursive:true, force:true}); }
});

test('installed Hub catalog agrees with the reviewed inventory when available', t => {
  const result = spawnSync(process.env.HUB_BINARY || 'hub', ['mcp','serve','--check'], {encoding:'utf8',timeout:10000});
  if (result.error?.code === 'ENOENT' && !process.env.HUB_BINARY) {
    t.skip('Hub is not installed; set HUB_BINARY to validate an explicit build');
    return;
  }
  assert.equal(result.status, 0, result.stderr);
  // The pack allows the agent-run tool under its current name and the earlier
  // agent_run_relay, so a released Hub with either name agrees with it.
  const {tools} = JSON.parse(result.stdout);
  const currentCatalog = [...catalog];
  currentCatalog.splice(catalog.indexOf('agent_list') + 1, 0,
    tools.includes('agent_run_relay') ? 'agent_run_relay' : 'agent_run');
  assert.deepEqual(tools, currentCatalog);
});
