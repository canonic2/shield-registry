import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';

const capabilities = ['structured-rules-v1', 'argument-rules-v1', 'ignore-case-selectors-v1'];
const document = (match, extra = []) => ({
  schema_version: 2, kind: 'pack', id: 'example/names', version: '1.0.0', description: 'Compare a service name',
  license: 'MIT', maintainers: ['Example'], engines: {shield: '>=0.90.0'}, capabilities: [...capabilities, ...extra],
  rules: [{id: 'view', decision: 'allow', conditions: {domain: 'argv', executable: 'acme',
    arguments: {kind: 'sequence', prefix: ['view', match], rest: {kind: 'none'}}}}],
});
const withSetting = (match, ...extra) => ({...document(match, ['settings-v1', ...extra]),
  settings: {name: {type: 'string', description: 'The name', default: 'acme/web'}}});
const name = {setting: 'name'};
const literal = document({ignore_case: 'acme/web'});
const cases = [
  ['literal', literal, true],
  ['prefix', document({ignore_case: {prefix: 'acme/'}}), true],
  ['one of', document({ignore_case: {one_of: ['acme/web', 'acme/api']}}), true],
  ['negated', document({not: {ignore_case: 'acme/web'}}, ['negated-selectors-v1']), true],
  ['setting', withSetting({ignore_case: name}), true],
  ['joined parts', withSetting({ignore_case: {prefix: ['repos/', name, '/']}}, 'setting-prefixes-v1'), true],
  ['missing capability', {...literal, capabilities: capabilities.slice(0, -1)}, false],
  ['pattern inside', document({ignore_case: {regex: 'acme/.*'}}, ['regex-v1']), false],
  ['negation inside', document({ignore_case: {not: 'acme/web'}}, ['negated-selectors-v1']), false],
  ['nested', document({ignore_case: {ignore_case: 'acme/web'}}), false],
];

test('Published schema accepts literal selectors that ignore letter case', () => {
  const published = JSON.parse(readFileSync(new URL('../../schemas/policy.schema.json', import.meta.url)));
  assert.deepEqual(published, schema);
  const validate = schemaValidator(published);
  for (const [label, pack, expected] of cases) assert.equal(validate(pack), expected, `${label}: ${JSON.stringify(validate.errors)}`);
});

test('Shield admission agrees with the letter-case schema', {skip: !process.env.SHIELD_BINARY}, t => {
  const dir = mkdtempSync(join(tmpdir(), 'shield-ignore-case-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const path = join(dir, 'pack.json');
  for (const [label, pack, expected] of cases) {
    writeFileSync(path, JSON.stringify(pack));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path], {encoding: 'utf8', timeout: 30_000});
    assert.ifError(result.error);
    assert.equal(result.status, expected ? 0 : 2, `${label}: ${result.stdout}${result.stderr}`);
  }
});
