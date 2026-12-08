import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { schema } from '../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../src/validation/schema-validation.mjs';

const location = {
  path: {
    within: { root: 'write' },
    exclude: [{ root: 'project', path: '.git' }],
    match: { regex: 'target/debug/runner' },
  },
  marker: { file: 'Cargo.toml', levels_above: 3 },
};
const pack = {
  schema_version: 1, kind: 'pack', id: 'example/location', version: '1.0.0',
  description: 'Check resolved executable locations', license: 'MIT', maintainers: ['Example'],
  engines: { shield: '>=0.73.0' },
  capabilities: ['structured-rules-v1', 'argument-rules-v1', 'executable-location-v1',
    'location-v1', 'access-paths-v1', 'regex-v1', 'requirements-v1'],
  rules: [{
    id: 'inspect-output', decision: 'ask',
    conditions: { domain: 'argv', executable: './target/debug/runner', arguments: { kind: 'any' } },
    requirements: { executable_location: location }, on_unmet: { decision: 'deny' },
  }],
};

const cases = [
  ['requirement with a marker', true],
  ['condition without a marker', true, (p, rule, loc) => {
    delete loc.marker;
    rule.conditions.executable_location = loc;
    delete rule.requirements;
    delete rule.on_unmet;
    rule.decision = 'deny';
    p.capabilities = p.capabilities.filter(name => name !== 'requirements-v1');
  }],
  ['scalar Allow', false, (_, rule) => { rule.decision = 'allow'; }],
  ['profile Allow', false, (_, rule) => { rule.decision = { loose: 'allow', recommended: 'ask', strict: 'deny' }; }],
  ['unmet Allow', false, (_, rule) => { rule.on_unmet.decision = 'allow'; }],
  ['absolute root', false, (_, _rule, loc) => { loc.path.within = { root: 'absolute', path: '/opt' }; }],
  ['root with subpath', false, (_, _rule, loc) => { loc.path.within.path = 'target'; }],
  ['too many exclusions', false, (_, _rule, loc) => { loc.path.exclude = Array(257).fill(loc.path.exclude[0]); }],
  ...['../Cargo.toml', 'foo\\bar', 'a:b', '..', 'a.', 'a ', 'a\u0085', 'a'.repeat(4097)].map((file, index) =>
    [`invalid marker name ${index + 1}`, false, (_, _rule, loc) => { loc.marker.file = file; }]),
  ...[0, 17].map(levels => [`marker depth ${levels}`, false, (_, _rule, loc) => { loc.marker.levels_above = levels; }]),
  ...['executable-location-v1', 'location-v1', 'access-paths-v1', 'regex-v1'].map(capability =>
    [`missing ${capability}`, false, p => { p.capabilities = p.capabilities.filter(name => name !== capability); }]),
  ['precondition alternative', false, (p, rule) => {
    p.capabilities.push('preconditions-v1');
    p.preconditions = [{
      id: 'inspect-runner', conditions: rule.conditions,
      requires_any: [rule.requirements], on_unmet: rule.on_unmet,
    }];
  }],
];

function fixture(change) {
  const input = structuredClone(pack);
  const [rule] = input.rules;
  change?.(input, rule, rule.requirements.executable_location);
  return input;
}

test('published schema admits executable location only in non-Allow argv rules', () => {
  const published = JSON.parse(readFileSync(new URL('../../schemas/policy.schema.json', import.meta.url)));
  assert.deepEqual(published, schema);
  const validate = schemaValidator(published);
  for (const [name, expected, change] of cases) {
    assert.equal(validate(fixture(change)), expected, `${name}: ${JSON.stringify(validate.errors)}`);
  }
});

test('Shield admission agrees on executable location fixtures', { skip: !process.env.SHIELD_BINARY }, t => {
  const dir = mkdtempSync(join(tmpdir(), 'shield-executable-location-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'pack.json');
  for (const [name, expected, change] of cases) {
    writeFileSync(path, JSON.stringify(fixture(change)));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path],
      { encoding: 'utf8', timeout: 30_000 });
    assert.ifError(result.error);
    assert.equal(result.status, expected ? 0 : 2, `${name}: ${result.stdout}${result.stderr}`);
  }
});
