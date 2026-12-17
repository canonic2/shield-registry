// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {directory, guide} from '../../src/packs/hcloud/build.mjs';
import {hcloudCases} from '../../src/packs/hcloud/cases.mjs';
import {hcloudOperations} from '../../src/packs/hcloud/inventory.mjs';
import {discoveryCommands, hcloudInventory, hcloudPack, version} from '../../src/packs/hcloud/policy.mjs';
import {caseFileNames, splitCaseFiles} from '../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../src/validation/shield-fixtures.mjs';
import {publishedCatalog} from '../../test-support/published-catalog.mjs';

test('hcloud preserves any published bytes once signed', async () => {
  const catalog = await publishedCatalog();
  if (catalog.releases.some(row => row.id === 'canonic/hcloud' && row.version === version)) {
    for (const file of ['pack.yml', 'commands.json', 'README.md', 'LICENSE', ...await caseFileNames(directory)]) {
      assert.deepEqual(
        readFileSync(new URL(file, directory)),
        readFileSync(new URL(`../../public/packs/canonic/hcloud/${version}/${file}`, import.meta.url)),
        `Published ${file} requires a successor`,
      );
    }
  }
});

test('hcloud sources reproduce schema-valid bounded artifacts and discovery', async () => {
  const pack = hcloudPack();
  const validate = schemaValidator(schema);
  const fixtures = splitCaseFiles(hcloudCases());
  assert.deepEqual(await caseFileNames(directory), fixtures.map(([name]) => name));
  for (const [file, document] of [['pack.yml', pack], ...fixtures]) {
    const bytes = readFileSync(new URL(file, directory));
    assert.ok(bytes.length <= 1_048_576, `${file}: ${bytes.length}`);
    assert.equal(bytes.toString(), JSON.stringify(document, null, 2) + '\n');
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
  assert.equal(readFileSync(new URL('README.md', directory), 'utf8'), guide());
  assert.deepEqual(readFileSync(new URL('LICENSE', directory)), readFileSync(new URL('../../LICENSE', import.meta.url)));
  assert.deepEqual(JSON.parse(readFileSync(new URL('commands.json', directory))), hcloudInventory(pack));
  assert.equal(new Set(pack.rules.map(row => row.id)).size, pack.rules.length);
  assert.deepEqual(hcloudInventory(pack).commands[0].rule_ids, pack.rules.map(row => row.id));
  assert.deepEqual(pack.codex_executable_prefixes, [['hcloud']]);
  assert.equal(new Set(hcloudOperations).size, hcloudOperations.length);
  const cases = hcloudCases().cases;
  assert.equal(new Set(cases.map(row => row.name)).size, cases.length);
  const manifest = JSON.parse(readFileSync(new URL('../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/hcloud/${version}/pack.yml`).length, 1);
  assert.deepEqual(manifest.commands['canonic/hcloud'], discoveryCommands);
});

test('every inventory operation has a specific rule in canonic/hcloud', () => {
  const pack = hcloudPack();
  const specific = pack.rules.filter(row => row.id !== 'unlisted' && row.conditions.arguments.kind !== 'risk_tokens');
  const matchesToken = (selector, token) => typeof selector === 'string'
    ? selector === token
    : selector.one_of ? selector.one_of.includes(token) : false;
  const covered = operation => {
    const words = operation.split(' ');
    return specific.some(rule => {
      const args = rule.conditions.arguments;
      const prefix = args.kind === 'options' ? args.prefix : args.kind === 'prefix' ? args.values : null;
      return prefix && prefix.length === words.length && words.every((word, i) => matchesToken(prefix[i], word));
    });
  };
  const uncovered = hcloudOperations.filter(op => !covered(op));
  assert.deepEqual(uncovered, [], `Uncovered hcloud operations: ${uncovered.join(', ')}`);
});

test('production Shield admits canonic/hcloud and verifies fixtures alone and composed', {skip: !process.env.SHIELD_BINARY}, async t => {
  const pack = new URL('pack.yml', directory).pathname;
  const validate = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', pack], {
    encoding: 'utf8',
    timeout: 30_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  assert.ifError(validate.error);
  assert.equal(validate.status, 0, validate.stdout + validate.stderr);

  const files = (await caseFileNames(directory)).map(file => new URL(file, directory).pathname);
  const alone = runShieldFixtures(process.env.SHIELD_BINARY, pack, files);
  assert.equal(alone.count, hcloudCases().cases.length);

  const companions = [
    new URL('../../packs/canonic/baseline/0.21.17/pack.yml', import.meta.url).pathname,
    new URL('../../packs/canonic/1password/0.1.1/pack.yml', import.meta.url).pathname,
  ];
  const composed = runShieldFixtures(process.env.SHIELD_BINARY, pack, files, {withPacks: companions});
  assert.equal(composed.count, alone.count);

  // Verify `op run ... -- hcloud ...` stays governed by canonic/1password and
  // is not widened by canonic/hcloud, and check symlink escape on file flags.
  const root = mkdtempSync(join(tmpdir(), 'shield-hcloud-'));
  const outside = mkdtempSync(join(tmpdir(), 'shield-hcloud-outside-'));
  try {
    mkdirSync(join(root, 'infra'));
    writeFileSync(join(root, 'infra', 'cloud-init.yaml'), '#cloud-config\n');
    writeFileSync(join(outside, 'secret.txt'), 'secret\n');
    symlinkSync(join(outside, 'secret.txt'), join(root, 'infra', 'escape.yaml'));

    const extraCases = {
      schema_version: 1,
      cases: [
        ...['loose', 'recommended', 'strict'].flatMap((profile, i) => [
          {
            name: `op-run-hcloud-read-${profile}`,
            profile,
            argv: ['op', 'run', '--account', 'acme', '--env-file', './.env', '--', 'hcloud', 'firewall', 'list'],
            expected: ['ask', 'ask', 'deny'][i],
          },
          {
            name: `op-run-hcloud-shell-${profile}`,
            profile,
            input: {
              kind: 'shell',
              dialect: 'posix',
              dialect_version: null,
              source: 'op run --account acme --env-file ./.env -- hcloud firewall list',
              original_input: {},
            },
            expected: ['ask', 'ask', 'deny'][i],
          },
          {
            name: `real-project-user-data-${profile}`,
            profile,
            argv: ['hcloud', 'server', 'create', '--name', 'w', '--type', 'cax11', '--image', 'ubuntu-24.04', '--user-data-from-file', 'infra/cloud-init.yaml'],
            expected: 'ask',
          },
          {
            name: `real-project-symlink-escape-${profile}`,
            profile,
            argv: ['hcloud', 'server', 'create', '--name', 'w', '--type', 'cax11', '--image', 'ubuntu-24.04', '--user-data-from-file', 'infra/escape.yaml'],
            expected: 'deny',
          },
        ]),
      ],
    };
    const extraPath = join(root, 'extra-cases.json');
    writeFileSync(extraPath, JSON.stringify(extraCases, null, 2));
    const extra = runShieldFixtures(process.env.SHIELD_BINARY, pack, [extraPath], {
      withPacks: companions,
      cwd: root,
    });
    assert.equal(extra.count, extraCases.cases.length);
    t.diagnostic(`Evaluated ${alone.count + composed.count + extra.count} decisions.`);
  } finally {
    rmSync(root, {recursive: true, force: true});
    rmSync(outside, {recursive: true, force: true});
  }
});
