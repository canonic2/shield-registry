// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {cliValues, workbenchPack} from '../../../src/packs/workbench/policy.mjs';
import {cliRequests, workbenchCases, requests, profiles, mcpCase} from '../../../src/packs/workbench/cases.mjs';
import {directory, guide, workbenchCommands} from '../../../src/packs/workbench/build.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';

const casesPath = fileURLToPath(new URL('cases.json', directory));
const packCases = workbenchCases();

test('Workbench sources reproduce with independent coverage for all current tool names', () => {
  const pack = workbenchPack();
  assert.deepEqual(JSON.parse(readFileSync(new URL('pack.yml', directory))), pack);
  assert.deepEqual(JSON.parse(readFileSync(casesPath)), packCases);
  assert.equal(readFileSync(new URL('README.md', directory), 'utf8'), guide());
  const discovery = JSON.parse(readFileSync(new URL('commands.json', directory)));
  assert.deepEqual(discovery, workbenchCommands(pack));
  assert.ok(discovery.commands[0].rule_ids.length > 0);
  const validate = schemaValidator(schema);
  for (const document of [pack, packCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.deepEqual(manifest.commands[pack.id], ['workbench', 'workbench.cmd', 'workbench.exe']);
  const listed = pack.rules.filter(rule => rule.conditions.domain === 'mcp' && !rule.fallback && !rule.conditions.fields);
  assert.deepEqual(listed.map(rule => rule.conditions.tool).sort(), requests.map(([tool]) => tool).sort());
  for (const rule of listed) assert.deepEqual(rule.decision, {loose:'allow', recommended:'allow', strict:'allow'});
  assert.equal(pack.rules.at(-1).decision, 'allow');
});

function evaluate(path, companionArgs = []) {
  assert.ok(process.env.SHIELD_BINARY, 'Pass --shield PATH; the new pack must not skip evaluator validation');
  return spawnSync(process.env.SHIELD_BINARY, ['__internal','test-pack', '--pack', fileURLToPath(new URL('pack.yml', directory)),
    '--cases',path, ...companionArgs], {encoding:'utf8', timeout:30000, maxBuffer:8*1024*1024});
}

function evaluateCases(cases) {
  const owner = mkdtempSync(join(tmpdir(), 'workbench-pack-'));
  try {
    const path = join(owner, 'cases.json');
    writeFileSync(path, JSON.stringify(cases));
    return evaluate(path);
  } finally { rmSync(owner, {recursive:true, force:true}); }
}

function assertDecisions(result, cases) {
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout);
  if (result.status !== 0) {
    const requestsByName = new Map(cases.cases.map(testCase => [testCase.name, testCase.argv ?? testCase.input]));
    const failed = report.cases?.filter(testCase => !testCase.passed)
      .map(testCase => ({...testCase, request: requestsByName.get(testCase.name)}));
    assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 2) + result.stderr);
  }
  assert.equal(report.passed, true);
}

test('production Shield evaluates Workbench CLI and verified MCP commands across profiles', {skip:!process.env.SHIELD_BINARY}, () => {
  assertDecisions(evaluate(casesPath), packCases);
});

test('Workbench development commands retain their decisions with the published Baseline pack', {skip:!process.env.SHIELD_BINARY}, () => {
  const catalogUrl = new URL('../../../public/catalog.json', import.meta.url);
  const catalog = JSON.parse(readFileSync(catalogUrl));
  const baseline = catalog.packs.find(entry => entry.id === 'canonic/baseline');
  // Workbench leaves other executables, lookalikes included, unmatched, so
  // Baseline's unclassified-command fallback decides them like any program no
  // pack covers. From 0.21.20 that allows outside Strict and asks in Strict.
  const fallback = JSON.parse(readFileSync(new URL(baseline.path, catalogUrl))).rules
    .find(rule => rule.id === 'unclassified-argv').decision;
  const composed = {...packCases, cases: packCases.cases.map(testCase =>
    testCase.name.startsWith('cli-foreign-') ? {...testCase, expected: fallback[testCase.profile]} : testCase)};
  const owner = mkdtempSync(join(tmpdir(), 'workbench-baseline-'));
  try {
    const path = join(owner, 'cases.json');
    writeFileSync(path, JSON.stringify(composed));
    assertDecisions(evaluate(path, ['--with-pack', fileURLToPath(new URL(baseline.path, catalogUrl))]), composed);
  } finally { rmSync(owner, {recursive: true, force: true}); }
});

test('image inputs, masks and outputs must resolve inside the appropriate approved folders', {skip:!process.env.SHIELD_BINARY}, () => {
  const file = join(process.cwd(), 'fixtures', 'hero.png');
  const mask = join(process.cwd(), 'fixtures', 'mask.png');
  const out = join(process.cwd(), 'fixtures', 'outputs');
  const outside = '/outside/acme.png';
  const steps = [{trim: {}}, {mask: {file: mask}}];
  const cases = [];
  for (const profile of profiles) {
    for (const [label, tool, arguments_, expected] of [
      ['inspect-approved','image_inspect',{file},'allow'],
      ['inspect-unapproved','image_inspect',{file: outside},'ask'],
      ['inspect-empty','image_inspect',{file: ''},'ask'],
      ['edit-internal','image_edit',{file},'allow'],
      ['edit-approved','image_edit',{file, steps, out, replace: true},'allow'],
      ['edit-read-unapproved','image_edit',{file: outside, out},'ask'],
      ['edit-write-unapproved','image_edit',{file, steps, out: outside},'ask'],
      ['edit-relative-output','image_edit',{file, out: 'fixtures/outputs'},'ask'],
      ['edit-malformed-output','image_edit',{file, out: 42},'ask'],
      ['edit-relative-mask','image_edit',{file, steps: [{mask: {file: 'fixtures/mask.png'}}]},'ask'],
      ['edit-malformed-mask','image_edit',{file, steps: [{mask: {file: null}}]},'ask'],
      ['edit-last-mask-unapproved','image_edit',{
        file, out, steps: [...Array.from({length: 31}, () => ({trim: {}})), {mask: {file: outside}}],
      },'ask'],
    ]) {
      cases.push(mcpCase(`${label}-${profile}`, profile, tool, {args: arguments_, expected}));
    }
  }
  const fixtures = {schema_version: 1, cases};
  assertDecisions(evaluateCases(fixtures), fixtures);
});

test('the Workbench name cannot authorize another executable, wrapper, transport or extra arguments', {skip:!process.env.SHIELD_BINARY}, () => {
  for (const profile of profiles) for (const transport of [
    {type:'stdio',command:'/tmp/forged/workbench',args:['mcp','serve'],env:{}},
    {type:'stdio',command:'workbench-evil',args:['mcp','serve'],env:{}},
    {type:'stdio',command:'sh',args:['-c','workbench mcp serve'],env:{}},
    {type:'stdio',command:'workbench',args:['mcp','serve','--project','/acme/other'],env:{}},
    {type:'stdio',command:'workbench',args:['mcp','serve','--config','/acme/other/workbench.yaml'],env:{}},
    {type:'stdio',command:'workbench',args:['mcp','setup'],env:{}},
    {type:'http',url:'https://example.com/mcp'},
  ]) {
    const result = evaluateCases({schema_version: 1, cases: [mcpCase('foreign-transport', profile, 'view_set', {transport})]});
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout, /connection does not match its pack integration/);
  }
});

test('Workbench catalog agrees with the reviewed tools and image path fields', {skip:!process.env.WORKBENCH_BINARY}, () => {
  const result = spawnSync(process.env.WORKBENCH_BINARY, ['mcp','serve','--check'], {encoding:'utf8',timeout:10000});
  assert.equal(result.status, 0, result.stderr);
  const catalog = JSON.parse(result.stdout);
  assert.deepEqual(catalog.tools.map(tool => tool.name).sort(), requests.map(([tool]) => tool).sort());
  const byName = new Map(catalog.tools.map(tool => [tool.name, tool]));
  for (const [tool, args] of requests) {
    const validate = schemaValidator(byName.get(tool).inputSchema);
    assert.equal(validate(args), true, `${tool}: ${JSON.stringify(validate.errors)}`);
  }
  for (const name of ['image_inspect','image_edit']) {
    assert.deepEqual(byName.get(name).inputSchema.required, ['file']);
    assert.equal(byName.get(name).inputSchema.properties.file.type, 'string');
  }
  assert.equal(byName.get('image_edit').inputSchema.properties.out.type, 'string');
  const screenshot = byName.get('page_screenshot');
  assert.equal(screenshot.annotations.readOnlyHint, false);
  assert.equal(screenshot.inputSchema.properties.deviceScaleFactor.maximum, 3);
});

test('every public Workbench CLI operation has an allowed development example', {skip:!process.env.WORKBENCH_BINARY}, () => {
  const allowed = cliRequests.filter(([decision]) => decision === 'allow').map(([, args]) => args);
  const missingExamples = [];
  const missingValueOptions = new Set();
  const queue = [[]];
  for (const command of queue) {
    const result = spawnSync(process.env.WORKBENCH_BINARY, [...command, '--help'], {encoding:'utf8', timeout:10000});
    assert.equal(result.status, 0, result.stderr);
    for (const [, option] of result.stdout.matchAll(/^ {2,}(?:-\w, )?(--[\w-]+) +</gm)) {
      if (!cliValues.includes(option)) missingValueOptions.add(option);
    }
    const commands = result.stdout.split(/\r?\n\r?\n/).find(section => section.startsWith('Commands:'));
    if (commands) {
      for (const [, name] of commands.matchAll(/^  ([\w-]+) {2,}/gm)) {
        if (name !== 'help') queue.push([...command, name]);
      }
    } else if (!allowed.some(args => command.every((word, position) => args[position] === word))) {
      missingExamples.push(command.join(' '));
    }
  }
  assert.ok(queue.length > 1, 'Workbench help did not list any subcommands');
  assert.deepEqual(missingExamples, []);
  assert.deepEqual([...missingValueOptions].sort(), []);
});

test('Workbench has retired the space server handoff flag and kept the editor host flag', {skip:!process.env.WORKBENCH_BINARY}, () => {
  const help = command => {
    const result = spawnSync(process.env.WORKBENCH_BINARY, [command, '--help'], {encoding:'utf8', timeout:10000});
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  const handoff = /^\s+--handoff\b/m;
  assert.doesNotMatch(help('serve'), handoff);
  assert.match(help('host'), handoff);
});
