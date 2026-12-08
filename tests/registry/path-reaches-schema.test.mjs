import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';

const reaches = {root: 'project', path: 'policy/settings.yml'};
const targets = {action: 'remove', any: {reaches}};
const capabilities = ['structured-rules-v1', 'location-v1', 'path-reaches-v1'];
const pack = {
  schema_version: 1, kind: 'pack', id: 'example/reaches', version: '1.0.0',
  description: 'Inspect a named policy file before a change', license: 'MIT', maintainers: ['Example'],
  engines: {shield: '>=0.75.0'}, capabilities,
  rules: [{id: 'inspect-removal', decision: 'ask', conditions: {domain: 'file', action: 'remove', targets}}],
};

const guarded = {...pack, capabilities: [...capabilities, 'preconditions-v1'], preconditions: [{
  id: 'inspect-path', conditions: {domain: 'file', action: 'remove'},
  requires_any: [{targets}], on_unmet: {decision: 'ask'},
}]};
const external = {...pack, rules: [{id: 'inspect-write', decision: 'ask', conditions: {
  domain: 'file', action: 'write', destination: {reaches: {...reaches, root: 'write'}},
}}]};
const cases = [
  ['single project path', pack, true],
  ['missing capability', {...pack, capabilities: capabilities.slice(0, -1)}, false],
  ['conflicting selectors', {...pack, rules: [{...pack.rules[0], conditions: {
    domain: 'file', action: 'remove', targets: {action: 'remove', any: {reaches, within: {root: 'project'}}},
  }}]}, false],
  ['external root', {...external, capabilities: [...capabilities, 'access-paths-v1']}, true],
  ['missing external root capability', external, false],
  ['precondition', guarded, true],
  ['missing precondition capability', {...guarded, capabilities: ['structured-rules-v1', 'location-v1', 'preconditions-v1'],
    rules: []}, false],
];

test('Published schema requires the reach capability for a single path reference', () => {
  const published = JSON.parse(readFileSync(new URL('../../schemas/policy.schema.json', import.meta.url)));
  assert.deepEqual(published, schema);
  const validate = schemaValidator(published);
  for (const [name, document, expected] of cases) {
    assert.equal(validate(document), expected, `${name}: ${JSON.stringify(validate.errors)}`);
  }
});

test('Shield admission agrees with the reaches schema', {skip: !process.env.SHIELD_BINARY}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'shield-path-reaches-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const path = join(dir, 'pack.json');
  for (const [name, document, expected] of cases) {
    writeFileSync(path, JSON.stringify(document));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path],
      {encoding: 'utf8', timeout: 30_000});
    assert.ifError(result.error);
    assert.equal(result.status, expected ? 0 : 2, `${name}: ${result.stdout}${result.stderr}`);
  }
});
