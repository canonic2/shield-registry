// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {auditCodexPrefixes} from '../../../scripts/audit-codex-prefixes.mjs';
import {cliPrefixesPack, releases} from '../../../src/packs/shared/build-cli-prefixes.mjs';
import {completeExecutablePrefixes, declaredExecutables} from '../../../src/packs/shared/executable-prefix-coverage.mjs';
import {packDirectory} from '../../../src/packs/shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {digest} from '../../../src/registry/registry-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';

const read = (root, name) => readFileSync(new URL(name, root));
const json = (root, name) => JSON.parse(read(root, name));
const root = new URL('../../../', import.meta.url);

test('extended prefix declarations require v2 and retain legacy compatibility', () => {
  const validate = schemaValidator(schema);
  const pack = (names, extended) => ({schema_version: 1, kind: 'pack', id: 'acme/tools', version: '1.0.0',
    description: 'Acme tools', license: 'MIT', maintainers: ['Acme'], engines: {shield: '*'},
    capabilities: ['structured-rules-v1', 'codex-executable-prefixes-v1', ...extended ? ['codex-executable-prefixes-v2'] : []],
    codex_executable_prefixes: names.map(name => [name]), rules: []});
  const names = count => Array.from({length: count}, (_, i) => `acme-${i}`);
  for (const [entries, extended, expected] of [
    [names(16), false, true], [names(17), false, false], [names(17), true, true],
    [names(256), true, true], [names(257), true, false], [names(1), true, false],
    [[':', '[', '工具'], true, true], [[':', '['], false, false],
    ...['.', '..', '.acme', '/bin/acme', '../acme', 'C:acme', 'bad name', 'a\\b'].map(name => [[name], true, false]),
  ]) assert.equal(validate(pack(entries, extended)), expected, JSON.stringify(entries));
});

test('every latest pack declares supported CLI prefixes, including launcher aliases', async () => {
  const rows = await auditCodexPrefixes();
  assert.equal(rows.length, 37);
  for (const row of rows) {
    assert.deepEqual(row.missing, [], row.id);
    assert.deepEqual(row.unsupported, [], row.id);
  }
  // Explicit regression expectations across tool families, independent of the
  // constructor's inventory traversal.
  for (const [name, expected] of Object.entries({
    baseline: ['tar', 'cat', 'rg', 'mkdir', 'gzip', 'mktemp', 'rustfmt', '[', ':'],
    node: ['node', 'npm', 'npx', 'pnpm', 'yarn', 'eslint', 'vitest', 'playwright'],
    python: ['python', 'python3', 'pip', 'uv', 'pytest', 'ruff'],
    docker: ['docker', 'docker-compose'], ssh: ['ssh', 'scp', 'rsync'],
    github: ['gh', 'actionlint'], hub: ['hub', 'hub.exe'],
    workbench: ['workbench', 'workbench.cmd', 'workbench.exe'],
    java: ['java', 'java.exe', 'mvn', 'mvn.cmd', 'gradlew'],
  })) {
    const row = rows.find(row => row.id === `canonic/${name}`);
    for (const command of expected) assert.ok(row.prefixes.includes(command), `${name}: ${command}`);
  }
  assert.deepEqual(rows.find(row => row.id === 'canonic/git').commands, ['git']);
});

test('inventory traversal excludes subcommands and does not invent aliases from fallbacks', () => {
  const pack = {rules: [
    {conditions: {domain: 'argv', executable: {one_of: ['acme', '/usr/bin/acme']}}},
    {fallback: true, conditions: {domain: 'argv', executable: {regex: '.+'}}},
  ]};
  const inventory = {commands: [{name: 'acme', rule_ids: ['cli']}, {name: 'status', category: 'subcommand'}]};
  assert.deepEqual(declaredExecutables(pack, inventory), ['acme']);
  pack.rules.push({conditions: {domain: 'argv', executable: {regex: 'acme(?:\\.(?:cmd|exe))?'}}});
  assert.deepEqual(declaredExecutables(pack, inventory), ['acme', 'acme.cmd', 'acme.exe']);
  const metadata = {id: 'acme/tool', engines: {shield: '>=0.82.0, <1.0.0'}, capabilities: [], ...pack};
  completeExecutablePrefixes(metadata, inventory);
  assert.equal(metadata.engines.shield, '>=0.82.0, <1.0.0');
  assert.deepEqual(metadata.codex_executable_prefixes, [['acme'], ['acme.cmd'], ['acme.exe']]);
  metadata.rules.push({conditions: {domain: 'argv', executable: 'bad name'}});
  assert.throws(() => completeExecutablePrefixes(metadata, inventory), /explicit prefix-format decision/);
});

test('prefix-only candidates preserve all policy and companion bytes of their published bases', async () => {
  const manifest = json(root, 'release.json');
  const catalog = await publishedCatalog();
  const published = catalog.releases ?? catalog.packs;
  const validate = schemaValidator(schema);
  for (const [name, [previous, version]] of Object.entries(releases)) {
    const source = packDirectory(name, previous), directory = packDirectory(name, version);
    const before = json(source, 'pack.yml'), after = json(directory, 'pack.yml');
    assert.deepEqual(after, await cliPrefixesPack(name), name);
    const policy = ({version, engines, capabilities, codex_executable_prefixes, ...rest}) => rest;
    assert.deepEqual(policy(after), policy(before), name);
    const extended = after.codex_executable_prefixes.length > 16
      || after.codex_executable_prefixes.some(([name]) => !/^(?:[A-Za-z0-9][A-Za-z0-9_.-]*|~\/.*)$/.test(name));
    assert.deepEqual(after.capabilities, [...new Set([...before.capabilities, 'codex-executable-prefixes-v1',
      ...extended ? ['codex-executable-prefixes-v2'] : []])].sort(), name);
    const minimum = after.engines.shield.match(/^>=0\.(\d+)/);
    // Shield 0.84.0 shipped without v2 and rejects packs that declare it.
    assert.ok(minimum && Number(minimum[1]) >= (extended ? 85 : 79), name);
    assert.equal(validate(after), true, `${name}: ${JSON.stringify(validate.errors)}`);
    // The base stays in the signed history before and after this version ships.
    const base = published.find(pack => pack.id === before.id && pack.version === previous);
    assert.ok(base, `${name} ${previous} must remain in the authenticated catalog history`);
    assert.equal(digest(read(source, 'pack.yml')), base.sha256, name);
    assert.equal(manifest.packs.filter(path => path === `packs/canonic/${name}/${version}/pack.yml`).length, 1, name);
    assert.deepEqual(await caseFileNames(directory), await caseFileNames(source), name);
    for (const file of readdirSync(source).filter(file => !['README.md', 'pack.yml'].includes(file)))
      assert.deepEqual(read(directory, file), read(source, file), `${name}/${file}`);
  }
});

function shield(args) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...args],
    {encoding: 'utf8', timeout: 300_000, maxBuffer: 32 * 1024 * 1024});
  assert.ifError(result.error);
  assert.equal(result.status, 0, `${args.join(' ')}: ${result.stdout}${result.stderr}`);
}

test('Shield admits every latest pack with its executable prefixes', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const row of await auditCodexPrefixes()) shield(['validate', '--pack', fileURLToPath(new URL(row.path, root))]);
});

test('prefix successors retain independently authored Allow, Ask and Deny fixture decisions', {skip: !process.env.SHIELD_BINARY}, async t => {
  const temporary = mkdtempSync(join(tmpdir(), 'shield-cli-prefixes-'));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  for (const [name, [previous, version]] of Object.entries(releases)) {
    const source = packDirectory(name, previous), selected = new Map();
    for (const file of await caseFileNames(source)) for (const row of json(source, file).cases) {
      const argv = row.argv || row.input?.kind === 'argv';
      const key = `${row.profile}:${row.expected}`;
      if (argv && !selected.has(key)) selected.set(key, row);
    }
    assert.ok(selected.size, `${name}: no independent CLI fixtures`);
    const cases = join(temporary, `${name}.json`);
    writeFileSync(cases, JSON.stringify({schema_version: 1, cases: [...selected.values()]}));
    shield(['test-pack', '--pack', fileURLToPath(new URL('pack.yml', packDirectory(name, version))), '--cases', cases]);
  }
});
