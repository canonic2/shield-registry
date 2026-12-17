import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';

const selection = {absolute: true, accept: 'verified_main_checkout', path: {within: {root: 'read'}}};
const capabilities = ['structured-rules-v1', 'location-v1', 'access-paths-v1', 'field-paths-v1', 'requirements-v1',
  'field-path-main-checkout-v1'];
const pack = (field_paths, caps = capabilities) => ({
  schema_version: 2, kind: 'pack', id: 'example/main-checkout', version: '1.0.0',
  description: 'Inspect a verified main checkout', license: 'MIT', maintainers: ['Example'],
  engines: {shield: '>=0.76.0'}, capabilities: caps,
  rules: [{id: 'status', decision: 'allow', conditions: {domain: 'mcp', server: 'gate', tool: 'status'},
    requirements: {field_paths}, on_unmet: {decision: 'ask'}}],
});
const {accept, ...ordinary} = selection;
const without = name => capabilities.filter(value => value !== name);
const guarded = {...pack({'/project': ordinary}, [...capabilities, 'preconditions-v1']), preconditions: [{
  id: 'project', conditions: {domain: 'mcp', server: 'gate', tool: 'status'},
  requires_any: [{field_paths: {'/project': selection}}], on_unmet: {decision: 'ask'},
}]};
const cases = [
  ['project field', pack({'/project': selection}), true],
  ['ordinary field', pack({'/project': ordinary}, without('field-path-main-checkout-v1')), true],
  ['missing capability', pack({'/project': selection}, without('field-path-main-checkout-v1')), false],
  ['unused capability', pack({'/project': ordinary}), false],
  ['another field', pack({'/path': selection}), false],
  ['another value', pack({'/project': {...selection, accept: 'any_checkout'}}), false],
  ['recursive selection', pack({'/project': {...selection, recursive: true}}), false],
  ['array selection', pack({'/project': {...selection, each: ''}}, [...capabilities, 'field-path-arrays-v1']), false],
  ['precondition', guarded, true],
  ['precondition without capability', {...guarded, capabilities: guarded.capabilities.filter(value => value !== 'field-path-main-checkout-v1')}, false],
];

test('Published schema limits the main checkout option to the project field', () => {
  const published = JSON.parse(readFileSync(new URL('../../schemas/policy.schema.json', import.meta.url)));
  assert.deepEqual(published, schema);
  const validate = schemaValidator(published);
  for (const [name, document, expected] of cases)
    assert.equal(validate(document), expected, `${name}: ${JSON.stringify(validate.errors)}`);
});

test('Shield admission agrees with the main checkout schema', {skip: !process.env.SHIELD_BINARY}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'shield-main-checkout-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const path = join(dir, 'pack.json');
  for (const [name, document, expected] of cases) {
    writeFileSync(path, JSON.stringify(document));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path], {encoding: 'utf8', timeout: 30_000});
    assert.ifError(result.error);
    assert.equal(result.status, expected ? 0 : 2, `${name}: ${result.stdout}${result.stderr}`);
  }
});
