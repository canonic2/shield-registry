import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline} from '../../../src/packs/baseline/build-shell-scripts.mjs';
import {
  addedRules, cloudCredentialEnvVars, createBuilder, removedRules,
} from '../../../src/packs/iac/build-chdir-and-mocked-tests.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;
const hookSkip = skip || process.platform === 'win32';

for (const name of ['opentofu', 'terraform']) {
  const tool = name === 'opentofu' ? 'tofu' : 'terraform';
  const builder = await createBuilder(name);

  test(`${name} 0.3.1 declares -chdir directory_options and mocked_test_modules cleanly`, async () => {
    const pack = await builder.buildPack();
    const old = json('pack.yml', builder.previous);
    await assertRelease({
      directory: builder.directory,
      pack,
      guide: builder.guide(),
      files: await builder.caseFiles(),
    });
    assert.equal(readFileSync(new URL('commands.json', builder.directory), 'utf8'), await builder.commandIndex());
    assert.equal(pack.version, builder.version);
    assert.ok(pack.capabilities.includes('directory-options-v1'));
    assert.ok(pack.capabilities.includes('environment-unset-or-empty-v1'));
    assert.equal(pack.directory_options?.length, 1);
    assert.equal(pack.directory_options[0].option, '-chdir');
    assert.deepEqual(pack.directory_options[0].forms, ['equals']);
    assert.equal(pack.directory_options[0].position, 'leading');
    assert.equal(pack.directory_options[0].paths, 'follow');
    assert.equal(pack.settings.mocked_test_modules?.type, 'list');
    assert.equal(pack.settings.mocked_test_modules?.default, undefined);
    for (const id of removedRules) assert.ok(!pack.rules.some(rule => rule.id === id), id);
    for (const id of addedRules) assert.ok(pack.rules.some(rule => rule.id === id), id);
    assert.equal(pack.rules.find(rule => rule.id === 'outside-folder').fallback, true);
    assert.equal(Boolean(pack.rules.find(rule => rule.id === 'outside-value-0').fallback), false);
    assert.equal(old.version, '0.3.0');
  });

  test(`Shield decides every ${name} 0.3.1 fixture`, {skip}, () => assertShieldFixtures(builder.directory));

  test(`${name} 0.3.1 rules hold with Baseline 0.21.33 installed`, {skip}, async () => {
    const [file, document] = (await builder.caseFiles()).at(-1);
    const {count} = runShieldFixtures(
      process.env.SHIELD_BINARY,
      fileURLToPath(new URL('pack.yml', builder.directory)),
      [fileURLToPath(new URL(file, builder.directory))],
      {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]},
    );
    assert.equal(count, document.cases.length);
  });

  test(`${name} 0.3.1 resolves absolute -chdir in project and approved write folders and enforces mocked_test_modules`,
    {skip: hookSkip}, t => {
      const root = realpathSync(mkdtempSync(join(tmpdir(), `shield-${name}-chdir-`)));
      const home = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.shield-iac-home-', import.meta.url))));
      t.after(() => [root, home].forEach(folder => rmSync(folder, {recursive: true, force: true})));

      const project = join(root, 'project');
      const approved = join(root, 'approved-checkout');
      // Place `outside` under `home` (not `tmpdir()`, which Claude hook approves as temp write scope).
      const outside = join(home, 'outside');
      const projectInfra = join(project, 'infra', 'network');
      const approvedInfra = join(approved, 'infra', 'network');
      const outsideInfra = join(outside, 'infra', 'network');
      const projectMod = join(project, 'modules', 'network');
      const approvedMod = join(approved, 'modules', 'network');
      const otherMod = join(project, 'modules', 'other');
      for (const dir of [
        join(project, '.shield'), projectInfra, approvedInfra, outsideInfra,
        projectMod, approvedMod, otherMod, join(project, '.git'),
      ]) {
        mkdirSync(dir, {recursive: true});
      }
      writeFileSync(join(projectMod, 'main.tf'), '# mocked module\n');

      copyFileSync(new URL('pack.yml', builder.directory), join(project, `.shield/${name}.yml`));
      writeFileSync(join(project, '.shield/config.yml'), JSON.stringify({
        schema_version: 2,
        access_paths: {write: [approved]},
        packs: [{
          id: `canonic/${name}`,
          version: builder.version,
          path: `${name}.yml`,
          settings: {mocked_test_modules: ['modules/network']},
        }],
      }));

      const env = {...process.env, HOME: home, XDG_CACHE_HOME: join(home, 'cache')};
      delete env.NODE_OPTIONS;
      for (const variable of cloudCredentialEnvVars) delete env[variable];
      const shield = (args, input) => execFileSync(process.env.SHIELD_BINARY, args, {
        encoding: 'utf8', env, input, timeout: 60_000,
      });
      shield(['init', '--project', project, '--no-setup', '--no-baseline', '--cache-dir', join(project, '.shield/cache'), '--json']);

      const decide = command => {
        const reply = JSON.parse(shield(
          ['__internal', 'native-hook', '--project', project, '--agent', 'claude', '--event', 'PreToolUse'],
          JSON.stringify({
            hook_event_name: 'PreToolUse',
            tool_name: 'Bash',
            cwd: project,
            session_id: `acme-${name}-chdir`,
            tool_use_id: 'acme-command',
            tool_input: {command},
          }),
        ));
        return reply.hookSpecificOutput?.permissionDecision ?? 'allow';
      };

      // #197: absolute -chdir inside project and approved write checkout
      assert.equal(decide(`${tool} -chdir=${projectInfra} fmt -check -recursive`), 'allow');
      assert.equal(decide(`${tool} -chdir=${approvedInfra} fmt -check -recursive`), 'allow');
      assert.equal(decide(`${tool} -chdir=${outsideInfra} fmt -check -recursive`), 'ask');
      assert.equal(decide(`${tool} -chdir=${join(project, '.git')} fmt -check`), 'ask');
      assert.equal(decide(`${tool} -chdir=${projectInfra} plan -var-file=${join(outsideInfra, 'prod.tfvars')}`), 'ask');

      // #198: mocked_test_modules with absolute -chdir, cd, and credential checks
      assert.equal(decide(`${tool} -chdir=${projectMod} test -no-color`), 'allow');
      assert.equal(decide(`${tool} -chdir=${approvedMod} test -no-color -verbose -filter=tests/unit.tftest.hcl`), 'allow');
      assert.equal(decide(`cd ${projectMod} && ${tool} test -no-color`), 'allow');
      assert.equal(decide(`${tool} -chdir=${otherMod} test -no-color`), 'ask');
      assert.equal(decide(`AWS_ACCESS_KEY_ID=fake ${tool} -chdir=${projectMod} test -no-color`), 'ask');
      assert.equal(decide(`${tool} -chdir=${projectMod} test -var=foo=bar`), 'ask');
    });
}
