// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';
import {destination, effectsRelease, guide, previous, retained, version} from '../../../src/packs/baseline/build-effects.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const fixtureNames = ['cases.json', 'cases-2.json', 'cases-3.json', 'cases-4.json'];

function assertDecisions(args, count, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', ...args],
    {cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
  assert.equal(report.cases.length, count);
}

test('Baseline candidate is reproducible and retains signed artifacts', async () => {
  const publicDirectory = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = (catalog.releases ?? catalog.packs).find(row => row.id === 'canonic/baseline' && row.version === '0.21.3');
  assert.ok(entry, 'Missing published Baseline 0.21.3');
  const published = new URL('.', new URL(entry.path, publicDirectory));
  for (const name of ['pack.yml', 'README.md', 'commands.json', 'cases.json', ...retained]) {
    assert.deepEqual(read(name, previous), read(name, published), name);
  }
  for (const name of retained) assert.deepEqual(read(name), read(name, previous), name);
  for (const [name, document] of Object.entries(await effectsRelease())) assert.deepEqual(json(name), document, name);
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtureNames]) assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
  for (const name of ['tar', 'gtar', 'bsdtar']) {
    assert.ok(json('commands.json').commands.find(row => row.name === name).rule_ids.includes('archive-tar-create'), name);
  }
});

test('Production Shield admits Baseline and checks all decision fixtures',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    for (const name of fixtureNames) {
      const cases = baselinePreviewCasesPath(t, fileURLToPath(new URL(name, destination)));
      assertDecisions(['--pack', pack, '--cases', cases], json(name).cases.length);
    }
  });

test('tar, digest and listing readers check approved trees and refuse outside or protected files',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const cwd = mkdtempSync(join(tmpdir(), 'shield-baseline-tar-'));
    t.after(() => rmSync(cwd, {recursive: true, force: true}));
    mkdirSync(join(cwd, 'src'));
    writeFileSync(join(cwd, 'src', 'first.txt'), 'first\n');
    writeFileSync(join(cwd, 'src', 'second.txt'), 'second\n');
    writeFileSync(join(cwd, 'README.md'), 'Acme\n');
    writeFileSync(join(cwd, 'acme.tar'), '');
    mkdirSync(join(cwd, '.ssh'));
    writeFileSync(join(cwd, '.ssh', 'id_ed25519'), 'example\n');

    const all = decision => [decision, decision, decision];
    const commands = [
      ['create-tree', 'tar -czf acme.tar.gz src', all('allow')],
      ['create-files', 'tar --format=ustar --no-mac-metadata -czf acme.tar.gz src/first.txt src/second.txt', all('allow')],
      ['create-separate-options', 'tar -c -v -f acme.tar README.md src', all('allow')],
      ['create-exclude', "tar -czf acme.tar.gz --exclude='*.log' src", all('allow')],
      ['create-gnu', 'gtar -cJf acme.tar.xz README.md', all('allow')],
      ['list', 'tar -tvf acme.tar', all('allow')],
      // Containment covers what tar reads, not only the named operands.
      ['create-protected-descendant', 'tar -czf acme.tar.gz .', all('deny')],
      ['create-protected-member', 'tar -czf acme.tar.gz .ssh/id_ed25519', all('deny')],
      ['create-outside-member', 'tar -czf acme.tar.gz ../outside', all('deny')],
      ['create-outside-archive', 'tar -czf ../acme.tar.gz src', all('deny')],
      ['create-protected-archive', 'tar -cf .git/acme.tar src', all('deny')],
      ['list-outside', 'tar -tf ../outside.tar', all('deny')],
      ['extract', 'tar -xf acme.tar', all('ask')],
      ['digest-files', 'sha256sum README.md src/first.txt', all('allow')],
      ['digest-shasum', 'shasum -a 256 README.md', all('allow')],
      ['digest-binary', 'md5sum -b src/second.txt', all('allow')],
      ['digest-bsd', 'md5 -r README.md', all('allow')],
      ['digest-blake', 'b2sum -l 256 src/first.txt', all('allow')],
      ['digest-protected', 'sha256sum .ssh/id_ed25519', all('deny')],
      ['digest-outside', 'sha256sum ../outside.txt', all('deny')],
      ['digest-system', 'sha256sum /etc/master.passwd', all('deny')],
      ['ls-full-time', 'ls -l -T src', all('allow')],
      ['ls-full-time-cluster', 'ls -lT README.md', all('allow')],
      ['ls-time-format', 'ls -l -D %Y-%m-%dT%H:%M src', all('allow')],
      ['ls-time-format-cluster', 'ls -lD %Y-%m src', all('allow')],
      // GNU reads letters after -D as more flags, so an attached format is not modeled.
      ['ls-time-format-attached', 'ls -lD%Y src', all('deny')],
      // GNU ls -D takes no value, so a word naming a path would be listed.
      ['ls-time-format-names-path', 'ls -l -D src README.md', all('deny')],
      ['ls-time-format-missing', 'ls -l -D', all('deny')],
      ['ls-full-time-protected', 'ls -l -T .ssh', all('deny')],
      // A late grep option value is modeled only when it names no existing path.
      ['grep-late-include', "grep -r Acme src --include '*.txt'", all('allow')],
      ['grep-late-value-names-file', 'grep -r Acme src --include README.md', all('deny')],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
      commands.map(([name, source, decisions]) => ({name: `${name}-${profile}`, profile,
        expected: decisions[index], input: {kind: 'shell', source, dialect: 'bash', original_input: {}}})));
    const path = join(cwd, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    assertDecisions(['--pack', fileURLToPath(new URL('pack.yml', destination)), '--cases', path], cases.length, cwd);
  });
