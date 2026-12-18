import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {changedExpectations, destination, format2Release, releases, source} from '../../../src/packs/shared/build-format-2.mjs';
import {format2CaseFiles, format2Cases, format2Pack, serializeCases, serializePack, SHIELD_RANGE} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {supports088} from '../../../test-support/shield-088.mjs';

const root = new URL('../../../', import.meta.url);
const read = (name, directory) => readFileSync(new URL(name, directory), 'utf8');
const json = (name, directory) => JSON.parse(read(name, directory));
const manifest = json('release.json', root);
const profiles = ['loose', 'recommended', 'strict'];

// Independent of the converter: the Recommended value of a format 1 decision.
const recommendedOf = decision => typeof decision === 'string' ? decision : decision.recommended;
// A format 2 document's text with settings named as format 1 variables, and
// every decision blanked, so the rest can be compared with the source.
const blank = document => JSON.stringify(document, (key, value) => {
  if (key === 'decision') return 'decided';
  if (key === 'permissions' && value && typeof value === 'object') return 'decided';
  return value;
}).replaceAll('"setting":', '"var":').replace('"settings":', '"variables":');

test('Every pack in the manifest has a latest release in pack format 2', () => {
  const latest = new Map();
  for (const path of manifest.packs) {
    const [, , name, version] = path.split('/');
    const known = latest.get(name);
    if (!known || version.localeCompare(known, undefined, {numeric: true}) > 0) latest.set(name, version);
  }
  for (const [name, version] of latest) {
    const pack = json(`packs/canonic/${name}/${version}/pack.yml`, root);
    assert.equal(pack.schema_version, 2, `${name} ${version}`);
    assert.equal(pack.engines.shield, ['docker', 'supabase'].includes(name) ? '>=0.88.0, <1.0.0' : SHIELD_RANGE, `${name} ${version}`);
    for (const file of readdirSync(new URL(`packs/canonic/${name}/${version}/`, root)).filter(file => file.startsWith('cases')))
      assert.equal(json(file, new URL(`packs/canonic/${name}/${version}/`, root)).schema_version, 2, `${name} ${version} ${file}`);
  }
  assert.equal(latest.size, 37);
});

for (const [name, [from, version]] of Object.entries(releases)) {
  test(`${name} ${version} converts ${from} to format 2 with its Recommended decisions`, async () => {
    const directory = destination(name);
    const release = await format2Release(name);
    const names = release.cases.map(([file]) => file);
    assert.deepEqual(readdirSync(directory).sort(), ['LICENSE', 'README.md', 'commands.json', 'pack.yml', ...names].sort());
    assert.deepEqual(await caseFileNames(directory), names);
    assert.equal(read('pack.yml', directory), serializePack(release.pack));
    for (const [file, document] of release.cases) assert.equal(read(file, directory), serializeCases(document), file);
    assert.equal(read('README.md', directory), release.guide);
    for (const file of ['LICENSE', 'commands.json']) assert.equal(read(file, directory), read(file, source(name)), file);
    assert.equal(manifest.packs.filter(path => path === `packs/canonic/${name}/${version}/pack.yml`).length, 1);
    // These packs have a later candidate with its own recipe.
    if (!['ansible', 'docker', 'supabase'].includes(name))
      assert.match(read('scripts/build-pack.mjs', root), new RegExp(`\\b'?${name}'?: \\[format2, '${name}'\\]`));

    // The pack: one decision per rule, the Recommended one, and nothing else changed.
    const pack = json('pack.yml', directory);
    const old = json('pack.yml', source(name));
    assert.equal(pack.schema_version, 2);
    assert.equal(pack.version, version);
    assert.deepEqual(pack.rules.map(rule => rule.id), old.rules.map(rule => rule.id));
    pack.rules.forEach((rule, index) => {
      assert.equal(rule.decision, recommendedOf(old.rules[index].decision), rule.id);
      if (rule.on_unmet) assert.equal(rule.on_unmet.decision, recommendedOf(old.rules[index].on_unmet.decision), rule.id);
    });
    (pack.preconditions ?? []).forEach((gate, index) =>
      assert.equal(gate.on_unmet.decision, recommendedOf(old.preconditions[index].on_unmet.decision), gate.id));
    for (const [server, integration] of Object.entries(pack.mcp_integrations ?? {})) {
      const before = old.mcp_integrations[server].permissions;
      for (const [tool, decision] of Object.entries(integration.permissions ?? {}))
        assert.equal(decision, recommendedOf(before[tool] ?? before.recommended[tool]), `${server} ${tool}`);
    }
    const capabilities = pack.capabilities.map(capability => capability.replace(/^setting(s?)-/, (_, s) => `variable${s}-`));
    assert.equal(blank({...pack, version: old.version, engines: old.engines, schema_version: 1, capabilities}), blank(old));

    // The fixtures: every Recommended case in order, with settings for variables.
    const before = (await caseFileNames(source(name))).flatMap(file => json(file, source(name)).cases)
      .filter(row => row.profile === 'recommended');
    const after = names.flatMap(file => json(file, directory).cases);
    assert.equal(after.length, before.length);
    const changed = changedExpectations[name] ?? {};
    after.forEach((row, index) => {
      const {profile, variables, ...rest} = before[index];
      assert.deepEqual(row, {...rest, ...(variables ? {settings: variables} : {}),
        ...(Object.hasOwn(changed, row.name) ? {expected: changed[row.name]} : {})}, row.name);
    });
    for (const file of names) assert.ok(json(file, directory).cases.every(row => !Object.hasOwn(row, 'profile')));

    const validate = schemaValidator(schema);
    for (const document of [pack, ...names.map(file => json(file, directory))])
      assert.equal(validate(document), true, JSON.stringify(validate.errors));
  });
}

test('Docker 0.3.0 changes only trusted exec, which Shield 0.87.0 recognizes in no format 2 release', () => {
  const rows = json('cases.json', destination('docker')).cases.filter(row => Object.hasOwn(changedExpectations.docker, row.name));
  assert.equal(rows.length, 4);
  for (const row of rows) {
    assert.ok(row.settings.docker_trusted_exec_contexts.length > 0, row.name);
    assert.equal(row.expected, 'ask', row.name);
  }
});

test('Shield admits every format 2 release and passes its fixtures', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of Object.keys(releases)) {
    // Removed capabilities cannot be admitted by 0.88; retain source checks above.
    if (['docker', 'supabase'].includes(name) && supports088(process.env.SHIELD_BINARY)) continue;
    const directory = destination(name);
    const files = (await caseFileNames(directory)).map(file => fileURLToPath(new URL(file, directory)));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), files,
      {cwd: fileURLToPath(root)});
    assert.equal(count, files.reduce((total, file) => total + JSON.parse(readFileSync(file)).cases.length, 0), name);
  }
});

test('The converter keeps Recommended decisions and settings, and is idempotent', () => {
  const source = {
    schema_version: 1, kind: 'pack', id: 'acme/tool', version: '1.0.0', description: 'Acme.', license: 'MIT',
    maintainers: ['Acme'], engines: {shield: '>=0.80.0, <1.0.0'},
    capabilities: ['structured-rules-v1', 'variables-v1', 'variable-list-branches-v1', 'preconditions-v1'],
    variables: {target: {type: 'string', description: 'A target.'}},
    dependencies: [{pack: 'acme/base', requirement: '^1.0.0', profiles: {loose: 'loose', recommended: 'recommended', strict: 'strict'}}],
    rules: [
      {id: 'a', decision: {loose: 'allow', recommended: 'ask', strict: 'deny'}, when: [{var: 'target', set: true}],
        conditions: {domain: 'argv', executable: {var: 'target'}}, requirements: {cwd: {within: {root: 'project'}}},
        on_unmet: {decision: {loose: 'ask', recommended: 'deny', strict: 'deny'}, message: 'Outside.'}},
      {id: 'b', decision: 'allow', conditions: {domain: 'argv', executable: 'acme', arguments: {kind: 'options',
        prefix: [], flags: ['--strict'], values: [{name: '--loose', match: {var: 'target', unset: 'any'}}], operands: true}}},
    ],
    preconditions: [{id: 'p', conditions: {domain: 'argv', executable: 'acme'}, requires_any: [{cwd: {within: {root: 'project'}}}],
      on_unmet: {decision: {loose: 'ask', recommended: 'ask', strict: 'deny'}}}],
    mcp_integrations: {acme: {transport: 'stdio', fields: {}, permissions: {read: 'allow',
      remove: {loose: 'allow', recommended: 'allow', strict: 'deny'}}}},
  };
  const pack = format2Pack(source, {version: '2.0.0'});
  assert.equal(pack.schema_version, 2);
  assert.equal(pack.version, '2.0.0');
  assert.equal(pack.engines.shield, SHIELD_RANGE);
  assert.deepEqual(Object.keys(pack).slice(0, 10), ['schema_version', 'kind', 'id', 'version', 'description', 'license',
    'maintainers', 'engines', 'capabilities', 'settings']);
  assert.deepEqual(pack.capabilities, ['structured-rules-v1', 'settings-v1', 'setting-list-branches-v1', 'preconditions-v1']);
  assert.deepEqual(pack.dependencies, [{pack: 'acme/base', requirement: '^1.0.0'}]);
  assert.equal(pack.rules[0].decision, 'ask');
  assert.equal(pack.rules[0].on_unmet.decision, 'deny');
  assert.deepEqual(pack.rules[0].when, [{setting: 'target', set: true}]);
  assert.deepEqual(pack.rules[0].conditions.executable, {setting: 'target'});
  assert.deepEqual(pack.rules[1].conditions.arguments.values[0].match, {setting: 'target', unset: 'any'});
  assert.deepEqual(pack.rules[1].conditions.arguments.flags, ['--strict']);
  assert.equal(pack.preconditions[0].on_unmet.decision, 'ask');
  assert.deepEqual(pack.mcp_integrations.acme.permissions, {read: 'allow', remove: 'allow'});
  assert.deepEqual(format2Pack(pack), pack);
  assert.equal(source.schema_version, 1, 'the source is not changed');

  const unmetAllow = structuredClone(source);
  unmetAllow.rules[0].on_unmet.decision.recommended = 'allow';
  assert.throws(() => format2Pack(unmetAllow), /unmet branch cannot allow/);
  const partial = structuredClone(source);
  partial.rules[0].decision = {loose: 'allow', strict: 'deny'};
  assert.throws(() => format2Pack(partial), /no Recommended value/);

  const cases = {schema_version: 1, cases: profiles.map(profile => ({name: `c-${profile}`, profile, argv: ['acme'],
    variables: {target: 'x'}, expected: 'allow'}))};
  const converted = format2Cases(cases);
  assert.deepEqual(converted, {schema_version: 2, cases: [{name: 'c-recommended', argv: ['acme'], settings: {target: 'x'}, expected: 'allow'}]});
  assert.deepEqual(format2Cases(converted), converted);
  assert.equal(format2Cases({schema_version: 1, cases: [cases.cases[0]]}), undefined);
  assert.deepEqual(format2CaseFiles([{schema_version: 1, cases: [cases.cases[0]]}, cases, cases]).map(([file]) => file),
    ['cases.json', 'cases-2.json']);
});
