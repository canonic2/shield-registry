import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {caseFiles, directory, guide, listingRules, previous, tarListingPack, version, versionRule} from '../../../src/packs/baseline/build-tar-listing.mjs';
import {casesFor, projectRows, tarListingCases} from '../../../src/packs/baseline/tar-listing-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {format2Cases, format2Pack} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {shieldVersion} from '../../../src/packs/baseline/preview.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {baselineFixtures} from '../../../test-support/published-baseline-fixtures.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Baseline changes only the tar listing file check and adds the version rule', async () => {
  const pack = json('pack.yml');
  // Compared in format 2: each 0.21.21 rule with its Recommended decision.
  const old = format2Pack(json('pack.yml', previous));
  assert.deepEqual(pack, await tarListingPack());
  assert.equal(pack.schema_version, 2);
  assert.equal(read('README.md'), guide(pack));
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
  // The fixtures are the Recommended cases of 0.21.21's files and the new ones, in order.
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const recommended = [...await caseDocuments(previous), tarListingCases].flatMap(document => document.cases)
    .filter(row => row.profile === 'recommended').map(({profile, ...row}) => row);
  assert.deepEqual(files.flatMap(([, document]) => document.cases), recommended);
  for (const name of ['LICENSE', 'commands.json']) assert.equal(read(name), read(name, previous), name);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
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
    writeFileSync(file, JSON.stringify(format2Cases(document)));
    run(file, root, pack);
  };
  check(tarListingCases);
  check(casesFor(projectRows, root));
  // 0.21.21, in format 2, allowed the reported listing alone. Before
  // Shield 0.92.0 it asked in a pipeline; since then a tar listing counts as
  // read-only, so its file check also holds beside other commands that only read.
  const [major, minor] = shieldVersion().split('.').map(Number);
  const piped = major === 0 && minor < 92 ? 'ask' : 'allow';
  const earlier = join(parent, 'previous.json');
  writeFileSync(earlier, JSON.stringify(format2Pack(json('pack.yml', previous))));
  const reported = (name, expected) => tarListingCases.cases.filter(row => row.name.startsWith(`tar-listing-${name}-`))
    .map(row => ({...row, expected}));
  check({schema_version: 1, cases: [...reported('bundled', 'allow'), ...reported('head', piped)]}, earlier);
});

test('Shield admits the pack and retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async t => {
  const admitted = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path('pack.yml')], {encoding: 'utf8', timeout: 60_000});
  assert.equal(admitted.status, 0, admitted.stdout + admitted.stderr);
  for (const name of await caseFileNames(directory)) run(baselineFixtures(t, path(name)));
});
