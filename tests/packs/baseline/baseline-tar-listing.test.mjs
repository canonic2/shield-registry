import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {casesFile, directory, listingRules, previous, tarListingPack, version, versionRule} from '../../../src/packs/baseline/build-tar-listing.mjs';
import {casesFor, projectRows, tarListingCases} from '../../../src/packs/baseline/tar-listing-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Baseline changes only the tar listing file check and adds the version rule', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await tarListingPack());
  const restored = structuredClone({...pack, version: old.version});
  for (const [id, option] of Object.entries(listingRules)) {
    const archive = restored.rules.find(rule => rule.id === id).conditions.argument_paths.options[option];
    assert.equal(archive.kind, undefined);
    assert.deepEqual(archive.path.within, {root: 'read'});
    archive.kind = 'file';
  }
  const [added] = restored.rules.splice(restored.rules.findIndex(rule => rule.id === versionRule), 1);
  assert.deepEqual(added.conditions.arguments, {kind: 'exact', values: ['--version']});
  assert.deepEqual(restored, old);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...retained, await casesFile()]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.equal(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), tarListingCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, tarListingCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

function run(cases, cwd, pack = path('pack.yml')) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
}

test('Shield lists approved archives alone and beside other commands', {skip: !process.env.SHIELD_BINARY}, t => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'shield-tar-listing-')));
  t.after(() => rmSync(parent, {recursive: true, force: true}));
  const root = join(parent, 'project');
  mkdirSync(join(root, '.ssh'), {recursive: true});
  for (const name of ['acme.tar.gz', '.ssh/acme.tar.gz']) writeFileSync(join(root, name), 'acme\n');
  // An absolute link to a system file, outside every approved folder.
  symlinkSync('/etc/hosts', join(root, 'linked.tar.gz'));
  const file = join(root, 'cases.json');
  const check = (document, pack) => {
    writeFileSync(file, JSON.stringify(document));
    run(file, root, pack);
  };
  check(tarListingCases);
  check(casesFor(projectRows, root));
  // 0.21.21 allowed the reported listing alone and asked in a pipeline.
  const reported = (name, expected) => tarListingCases.cases.filter(row => row.name.startsWith(`tar-listing-${name}-`))
    .map(row => ({...row, expected}));
  check({schema_version: 1, cases: [...reported('bundled', 'allow'), ...reported('head', 'ask')]}, path('pack.yml', previous));
});

test('Shield admits the pack and retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  const admitted = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path('pack.yml')], {encoding: 'utf8', timeout: 60_000});
  assert.equal(admitted.status, 0, admitted.stdout + admitted.stderr);
  for (const name of await caseFileNames(directory)) run(path(name));
});
