// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {ipv6Companions, ipv6Destination, ipv6Guide, ipv6Previous, loopbackIpv6Release, ruleId} from '../../../src/packs/baseline/build-loopback.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';

const read = (name, root = ipv6Destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));

const fixtureNames = ['cases.json', 'cases-2.json', 'cases-3.json'];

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
  const entry = (catalog.releases ?? catalog.packs).find(row => row.id === 'canonic/baseline' && row.version === '0.21.2');
  assert.ok(entry, 'Missing published Baseline 0.21.2');
  const published = new URL('.', new URL(entry.path, publicDirectory));
  for (const name of ['pack.yml', 'README.md', 'cases.json', 'cases-2.json', 'commands.json', ...ipv6Companions]) {
    assert.deepEqual(read(name, ipv6Previous), read(name, published), name);
  }
  for (const name of ipv6Companions) assert.deepEqual(read(name), read(name, ipv6Previous), name);
  for (const [name, document] of Object.entries(await loopbackIpv6Release())) assert.deepEqual(json(name), document);
  assert.equal(read('README.md').toString(), ipv6Guide);

  assert.ok(json('pack.yml').rules.find(rule => rule.id === ruleId).conditions.url.hosts.includes('[::1]'));
  for (const name of fixtureNames.slice(0, 2)) {
    const priorCases = json(name, ipv6Previous).cases;
    const inputs = cases => cases.map(({expected: _, ...input}) => input);
    assert.deepEqual(inputs(json(name).cases.slice(0, priorCases.length)), inputs(priorCases));
  }
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtureNames]) {
    assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  }
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/baseline/0.21.3/pack.yml').length, 1);
});

test('Production Shield admits Baseline and checks all decision fixtures',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const pack = fileURLToPath(new URL('pack.yml', ipv6Destination));
    for (const name of fixtureNames) {
      const cases = baselinePreviewCasesPath(t, new URL(name, ipv6Destination));
      assertDecisions(['--pack', pack, '--cases', cases], json(name).cases.length);
    }
  });

test('Baseline preserves checked reader forms and composes with the Docker pack',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const cwd = mkdtempSync(join(tmpdir(), 'shield-baseline-candidate-'));
    t.after(() => rmSync(cwd, {recursive: true, force: true}));
    mkdirSync(join(cwd, 'src'));
    writeFileSync(join(cwd, 'src', 'first.txt'), 'first\n');
    writeFileSync(join(cwd, 'src', 'second.txt'), 'second\n');
    mkdirSync(join(cwd, '.ssh'));
    writeFileSync(join(cwd, '.ssh', 'id_ed25519'), 'example\n');

    const all = ['allow', 'allow', 'allow'], none = ['deny', 'deny', 'deny'];
    const commands = [
      ['docker-read', 'docker --context acme exec app grep -n example /app/README.md',
        {docker_contexts: ['acme']}, ['allow', 'allow', 'deny']],
      // Plain -R skips hidden names, so the project's .ssh is never listed.
      ['ls-recursive', 'ls -R', {}, all],
      ['ls-recursive-tree', 'ls -lR src', {}, all],
      ['ls-recursive-hidden', 'ls -Ra', {}, none],
      ['ls-recursive-almost-all', 'ls -R -A .', {}, none],
    ];
    if (process.platform !== 'win32') {
      commands.push(['reader-glob', 'wc -l src/*.txt', {}, ['allow', 'allow', 'allow']],
        ['checked-find', 'find src -type f -exec wc -l {} +', {}, ['allow', 'allow', 'allow']]);
    }
    const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
      commands.map(([name, source, variables, decisions]) => ({name: `${name}-${profile}`, profile,
        expected: decisions[index], variables, input: {kind: 'shell', source, dialect: 'bash', original_input: {}}})));
    const path = join(cwd, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    const docker = fileURLToPath(new URL('../../../public/packs/canonic/docker/0.2.0/pack.yml', import.meta.url));
    const baseline = fileURLToPath(new URL('pack.yml', ipv6Destination));
    assertDecisions(['--pack', docker, '--with-pack', baseline, '--cases', path], cases.length, cwd);
  });

// Baseline 0.21.3 refuses commands no rule classifies. That refusal stands in
// for the unmatched outcome, so Shield still applies its own models: declared
// directory options such as `git -C`, and `cd` into a checked folder.
test('Shield models directory options and cd after the Baseline catch-all',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const cwd = mkdtempSync(join(tmpdir(), 'shield-baseline-unmatched-'));
    t.after(() => rmSync(cwd, {recursive: true, force: true}));
    mkdirSync(join(cwd, 'src'));
    writeFileSync(join(cwd, 'src', 'first.txt'), 'first\n');

    const all = decision => [decision, decision, decision];
    const commands = [
      ['git-directory-status', 'git -C . status --short', all('allow')],
      ['git-directory-log', 'git -C src log --oneline -3', all('allow')],
      // Git's data-loss rule (`baseline-2`) asks, and Strict refuses.
      ['git-directory-reset-hard', 'git -C . reset --hard HEAD', ['ask', 'ask', 'deny']],
      ['cd-then-read', 'cd src && cat first.txt', all('allow')],
      ['cd-then-unclassified', 'cd src && acme-inspect', all('deny')],
      ['unclassified', 'acme-inspect --all', all('deny')],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
      commands.map(([name, source, decisions]) => ({name: `${name}-${profile}`, profile,
        expected: decisions[index], input: {kind: 'shell', source, dialect: 'bash', original_input: {}}})));
    const path = join(cwd, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    const git = fileURLToPath(new URL('../../../public/packs/canonic/git/0.12.4/pack.yml', import.meta.url));
    const baseline = fileURLToPath(new URL('pack.yml', ipv6Destination));
    assertDecisions(['--pack', git, '--with-pack', baseline, '--cases', path], cases.length, cwd);
  });
