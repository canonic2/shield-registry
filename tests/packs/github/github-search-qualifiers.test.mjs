// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, destination, githubSearchQualifierPack, previous, searchTerms, version }
  from '../../../src/packs/github/build-search-qualifiers.mjs';
import { searchWords } from '../../../src/packs/github/build-search-words.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubSearchQualifierCases } from '../../../src/packs/github/search-qualifier-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const scope = pack => pack.preconditions.find(entry => entry.id === 'cli-scope');

test('GitHub search qualifiers change only the list search values and the scope guidance', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubSearchQualifierPack());
  const old = json('pack.yml', previous);
  const restored = structuredClone(pack);
  restored.version = old.version;
  scope(restored).on_unmet = scope(old).on_unmet;
  let replaced = 0;
  for (const branch of scope(restored).requires_any)
    for (const option of branch.arguments?.values ?? [])
      if (option.match?.regex === searchTerms) { option.match = {regex: searchWords}; replaced++; }
  assert.equal(replaced, 2);
  assert.deepEqual(restored, old);
  assert.match(scope(pack).on_unmet.message, /filters like label: or in:body, not repo:, org:, user:, owner:/);
  assert.ok(scope(pack).on_unmet.message.length <= 512);
  // The pattern itself, independently of Shield: full matches only.
  const terms = new RegExp(`^(?:${searchTerms})$`, 'u');
  for (const value of ['label:P0,P1', '327 in:body', 'Hub in:title', '-label:wontfix x', 'in:title,body',
    'created:>=2026-01-01', 'author:@me', 'required check could not be completed', 'no:project'])
    assert.ok(terms.test(value), value);
  for (const value of ['repo:acme/other', 'org:acme', 'user:x', 'owner:x', '-repo:x', 'Label:bug', 'REPO:x',
    'language:rust', 'in:readme', 'is:public', 'label:repo:x', 'label:', 'label:"a b"', 'label:a or label:b',
    'label:a OR label:b', '(label:a)', 'in:title,readme'])
    assert.ok(!terms.test(value), value);
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), githubSearchQualifierCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubSearchQualifierCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function run(pack, cases) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {status: result.status, report: JSON.parse(result.stdout || '{}'), stderr: result.stderr};
}

test('Shield decides search qualifiers and retains earlier GitHub decisions', {skip: !process.env.SHIELD_BINARY},
  async () => {
    for (const name of await caseFileNames(destination)) {
      const {status, report, stderr} = run(path('pack.yml'), path(name));
      assert.equal(status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${stderr}`);
      assert.equal(report.cases.length, json(name).cases.length);
    }
  });

test('The reported searches were refused by the previous release', {skip: !process.env.SHIELD_BINARY}, t => {
  const project = mkdtempSync(join(tmpdir(), 'shield-github-search-qualifiers-'));
  t.after(() => rmSync(project, {recursive: true, force: true}));
  const reported = ['labels', 'body', 'title'].map(name =>
    ({...githubSearchQualifierCases.cases.find(row => row.name === `search-qualifiers-${name}-recommended`), expected: 'deny'}));
  const file = join(project, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases: reported}));
  const {status, report, stderr} = run(path('pack.yml', previous), file);
  assert.equal(status, 0, JSON.stringify(report) + stderr);
});
