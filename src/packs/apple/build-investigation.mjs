import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {completeExecutablePrefixes} from '../shared/executable-prefix-coverage.mjs';
import {executableForms} from '../shared/tool-pack.mjs';
import {investigationCases, retainedDecision} from './investigation-cases.mjs';

export const version = '0.1.2';
export const previous = packDirectory('apple', '0.1.1');
export const candidate = packDirectory('apple', version);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));
const routine = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const review = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const protectedPaths = ['.git', '.shield', '.ssh', '.aws', '.codex', '.claude', '.env', '.mcp.json'];
const approved = root => ({within: {root}, exclude: protectedPaths.map(path => ({root: 'project', path}))});
const word = {regex: '[A-Za-z0-9_][A-Za-z0-9_.:-]*'};
const operands = (min, max, match = word) => ({match, min, max});
const options = (prefix, flags = [], values = [], operands = false) => ({kind: 'options', prefix, flags, values, operands});
const udid = [{name: '-u', match: word}, {name: '--udid', match: word}];
const simLeading = {flags: [], values: ['--set', '--profiles'], interleaved: true};
const deviceFlags = ['-v', '--verbose', '-q', '--quiet'];
const deviceValues = ['-t', '--timeout', '-j', '--json-output', '-l', '--log-output'];
const deviceLeading = {flags: deviceFlags, values: deviceValues, interleaved: true};
const deviceOutput = {'-j': 'write', '--json-output': 'write', '-l': 'write', '--log-output': 'write'};

function additions() {
  const rules = [];
  function add(name, id, grammar, paths = {}, operandRoot, wrap = true) {
    const row = {id: `${name}-investigate-${id}`, conditions: {domain: 'argv',
      executable: {one_of: [...executableForms(name),
        `/Applications/Xcode.app/Contents/Developer/usr/bin/${name}`,
        `/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/${name}`]},
      arguments: grammar, cwd: approved('read')}, decision: routine,
      reason: 'Run a bounded development or investigation operation; check every explicit host path.'};
    if (operandRoot || Object.keys(paths).length) {
      row.requirements = {argument_paths: {grammar,
        ...(operandRoot ? {operands: {path: approved(operandRoot), recursive: true}} : {}),
        options: Object.fromEntries(Object.entries(paths).map(([flag, root]) => [flag, {path: approved(root)}]))}};
      row.on_unmet = {decision: 'ask', message: 'Use approved host paths outside credentials, policy and agent state, or request review.'};
    }
    rules.push(row);
    if (wrap) {
      const wrapped = structuredClone(row);
      wrapped.id = `xcrun-${row.id}`;
      wrapped.conditions.executable = {one_of: executableForms('xcrun')};
      const route = grammar => ({...grammar, prefix: [name, ...grammar.prefix],
        leading: {flags: ['-r', '--run', ...(grammar.leading?.flags ?? [])],
          values: grammar.leading?.values ?? [], interleaved: true}});
      wrapped.conditions.arguments = route(grammar);
      if (wrapped.requirements) wrapped.requirements.argument_paths.grammar = route(grammar);
      rules.push(wrapped);
    }
  }
  add('idevicesyslog', 'stream', options([], ['-n', '--network', '-x', '--exit', '-d', '--debug',
    '--no-colors', '--colors', '--syslog-relay', '-q', '--quiet', '--quiet-list', '-k', '--kernel', '-K', '--no-kernel'],
  [...udid, '-m', '--match', '-M', '--unmatch', '-t', '--trigger', '-T', '--untrigger', '-p', '--process',
    '-e', '--exclude', '-o', '--output']), {'-o': 'write', '--output': 'write'}, undefined, false);
  add('idevicesyslog', 'processes', options(['pidlist'], ['-n', '--network'], udid), {}, undefined, false);
  add('idevice_id', 'list', options([], ['-l', '--list', '-n', '--network']), {}, undefined, false);
  add('idevicename', 'read', options([], ['-n', '--network', '-d', '--debug'], udid), {}, undefined, false);
  // --simple avoids ideviceinfo's automatic pairing behavior.
  add('ideviceinfo', 'read', {...options([], ['-s', '--simple', '-n', '--network', '-d', '--debug', '-x', '--xml'],
    [...udid, '-q', '--domain', '-k', '--key']), require_any: ['-s', '--simple']}, {}, undefined, false);

  for (const [operation, count] of [['boot', 1], ['bootstatus', 1], ['shutdown', 1], ['appinfo', 2],
    ['listapps', 1], ['get_app_container', 2], ['terminate', 2]]) {
    // Avoid the all-devices shutdown; individually selected simulators only.
    const match = operation === 'shutdown' ? {regex: 'booted|[A-Fa-f0-9-]{36}'} : word;
    add('simctl', operation, {...options([operation], operation === 'bootstatus' ? ['-b', '-c', '-d'] : [], [],
      operands(count, operation === 'get_app_container' ? 3 : count, match)), leading: simLeading},
    {'--set': 'write', '--profiles': 'read'});
  }
  // Launch args/env injection and arbitrary simulator subprocesses remain reviewed.
  add('simctl', 'launch', {...options(['launch'], ['--terminate-running-process'], [], operands(2, 2)), leading: simLeading},
    {'--set': 'write', '--profiles': 'read'});
  add('simctl', 'install', {...options(['install', word], [], [], operands(1, 1, {regex: '(?s)[^-].*'})), leading: simLeading},
    {'--set': 'write', '--profiles': 'read'}, 'read');
  add('simctl', 'screenshot', {...options(['io', word, 'screenshot'], ['--force'], ['--type', '--display', '--mask'],
    operands(1, 1, {regex: '(?s)[^-].*'})), leading: simLeading},
  {'--set': 'write', '--profiles': 'read'}, 'write');

  for (const operation of ['apps', 'ddiServices', 'details', 'displays', 'files', 'lockState', 'processes'])
    add('devicectl', operation, {...options(['device', 'info', operation], deviceFlags,
      [...deviceValues, '--device', '--domain-type', '--domain-identifier', '--subdirectory'], false),
    leading: deviceLeading}, deviceOutput);
  for (const item of ['devices', 'templates', 'instruments']) add('xctrace', item, options(['list', item]));
  for (const prefix of [['get', 'test-results', 'summary'], ['get', 'test-results', 'tests'],
    ['get', 'test-results', 'test-details'], ['get', 'test-results', 'activities'], ['metadata', 'get']])
    add('xcresulttool', prefix.join('-'), {...options(prefix, ['--compact'], ['--path', '--format', '--test-id']), require_any: ['--path']}, {'--path': 'read'});
  add('xccov', 'view', options(['view'], ['--report', '--archive', '--json', '--only-targets', '--file-list'],
    ['--files-for-target', '--functions-for-file'], operands(1, 1, {regex: '(?s)[^-].*'})), {}, 'read');
  add('codesign', 'display', {...options([], ['-d', '--display', '--verbose', '-v', '--deep', '--strict'],
    [{name: '--entitlements', match: {exact: '-'}}], operands(1, 1, {regex: '(?s)[^-].*'})), require_any: ['-d', '--display']}, {}, 'read');
  add('codesign', 'verify', {...options([], ['--verify', '--verbose', '-v', '--deep', '--strict'], [],
    operands(1, 1, {regex: '(?s)[^-].*'})), require_any: ['--verify']}, {}, 'read');
  add('dwarfdump', 'uuid', {...options([], ['--uuid'], [], operands(1, 64, {regex: '(?s)[^-].*'})), require_all: ['--uuid']}, {}, 'read');
  for (const operation of ['-L', '-l', '-h', '-hv'])
    add('otool', operation.slice(1), options([operation], [], [], operands(1, 64, {regex: '(?s)[^-].*'})), {}, 'read');
  for (const operation of ['-info', '-archs'])
    add('lipo', operation.slice(1), options([operation], [], [], operands(1, 1, {regex: '(?s)[^-].*'})), {}, 'read');
  for (const operation of ['list-keychains', 'default-keychain', 'login-keychain'])
    add('security', operation, options([operation], [], [{name: '-d', match: {one_of: ['user', 'system', 'common', 'dynamic']}}]));
  add('security', 'identities', options(['find-identity'], ['-v'], ['-p'],
    operands(0, 64, {regex: '(?s)[^-].*'})), {}, 'read');
  add('security', 'decode-profile', {...options(['cms'], ['-D'], ['-i'], false), require_all: ['-D', '-i']}, {'-i': 'read'});
  return rules;
}

export async function investigationPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  const added = additions();
  const names = [...new Set(added.filter(row => !row.id.startsWith('xcrun-')).map(row => row.conditions.executable.one_of[0]))];
  for (const name of names.filter(name => !pack.rules.some(row => row.conditions.executable.one_of?.includes(name))))
    added.push({id: `${name}-review`, conditions: {domain: 'argv', executable: {one_of: executableForms(name)}, arguments: {kind: 'any'}},
      decision: review, reason: 'Unlisted operations, writes, pairing and host configuration need review.'});
  pack.rules.push(...added);
  pack.capabilities = [...new Set([...pack.capabilities, 'regex-v1'])];
  completeExecutablePrefixes(pack, await investigationInventory(pack));
  return pack;
}

export async function investigationInventory(pack) {
  const inventory = await read('commands.json');
  for (const row of pack.rules) {
    const name = row.conditions.executable.one_of?.[0];
    if (!name) continue;
    let command = inventory.commands.find(row => row.name === name);
    if (!command) inventory.commands.push(command = {name, rule_ids: []});
    if (!command.rule_ids.includes(row.id)) command.rule_ids.push(row.id);
  }
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  const pack = await investigationPack();
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const name of await caseFileNames(previous)) {
    const document = await read(name);
    for (const row of document.cases) row.expected = retainedDecision(row.argv, row.profile, row.expected);
    await writeFile(new URL(name, candidate), JSON.stringify(document, null, 2) + '\n');
  }
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await investigationInventory(pack), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(investigationCases, null, 2) + '\n');
  await copyFile(new URL('./investigation-guide.md', import.meta.url), new URL('README.md', candidate));
}

if (isMain(import.meta.url)) await build();
