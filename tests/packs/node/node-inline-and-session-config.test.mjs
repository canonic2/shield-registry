import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-shell-scripts.mjs';
import {
  addedCapabilities, addedRules, buildPack, caseFiles, codePathGates, commandIndex,
  directory, guide, nowAllowed, pmOnFailLeadingRules, pnpmFilterInstallRules, previous,
  settings, shortGlobalCluster, version,
} from '../../../src/packs/node/build-inline-and-session-config.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('Node 0.8.4 adds inline_code, verified_session_temp on --config, fixes #185 global flag scans, and stays under 1 MiB', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  assert.ok(statSync(new URL('pack.yml', directory)).size <= 1_048_576);

  assert.equal(pack.version, version);
  assert.equal(pack.engines.shield, '>=0.98.0, <1.0.0');
  for (const cap of addedCapabilities) assert.ok(pack.capabilities.includes(cap), cap);
  assert.deepEqual(pack.settings, {...old.settings, ...settings});
  assert.equal(pack.settings.inline_code.default, 'allow');

  for (const id of addedRules) assert.ok(pack.rules.some(rule => rule.id === id), id);
  const inlineAllow = pack.rules.find(rule => rule.id === 'node-inline-code');
  assert.equal(inlineAllow.trust_inline_code, true);
  assert.equal(inlineAllow.conditions.cwd.within.root, 'write');

  // No risk_tokens scan retains a bare "-g" literal that substrings "-only-testing:...".
  for (const rule of pack.rules) {
    if (rule.conditions?.arguments?.kind === 'risk_tokens') {
      assert.ok(!rule.conditions.arguments.any_of.includes('-g'), rule.id);
    }
  }
  const managerGlobal = pack.rules.find(rule => rule.id === 'manager-global');
  assert.ok(managerGlobal.conditions.arguments.any_of.some(
    token => token?.regex === shortGlobalCluster.regex,
  ));
  assert.deepEqual(managerGlobal.conditions.arguments.prefix, [{not: {one_of: ['run', 'run-script']}}]);

  for (const id of ['secret-npm-2', 'secret-npm-3', 'secret-corepack-npm-2', 'secret-corepack-npm-3']) {
    const rule = pack.rules.find(entry => entry.id === id);
    assert.equal(rule.decision, 'deny', id);
    assert.equal(rule.conditions.arguments.kind, 'options', id);
  }
  for (const id of pnpmFilterInstallRules) {
    const rule = pack.rules.find(entry => entry.id === id);
    assert.ok(rule.conditions.arguments.values.some(v => v?.name === '--filter'), id);
    assert.ok(rule.conditions.arguments.values.some(v => v?.name === '-F'), id);
  }
  for (const id of pmOnFailLeadingRules) {
    const rule = pack.rules.find(entry => entry.id === id);
    assert.ok(rule.conditions.arguments.leading?.values?.some(v => v?.name === '--pm-on-fail'), id);
  }

  for (const id of codePathGates) {
    const gate = pack.preconditions.find(entry => entry.id === id);
    assert.ok(gate, id);
    const configBranches = gate.requires_any.filter(branch => branch.argument_paths?.options?.['--config']);
    assert.ok(configBranches.length > 0, id);
    for (const branch of configBranches) {
      assert.equal(branch.argument_paths.options['--config'].accept, 'verified_session_temp', id);
      assert.deepEqual(branch.argument_paths.options['--config'].path.within, {root: 'project'}, id);
    }
  }
});

test('only the five named retained Node inline fixtures change from Ask to Allow', async () => {
  const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
  const after = (await caseFiles()).slice(0, -1).flatMap(([, {cases}]) => cases);
  const changed = before.flatMap((row, index) => {
    assert.deepEqual({...after[index], expected: row.expected}, row);
    return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
  });
  assert.deepEqual(changed.sort(), nowAllowed.map(name => [name, 'ask', 'allow']).sort());
});

test('Shield decides all Node fixtures', {skip}, () => assertShieldFixtures(directory));

test('Node inline_code and --config checks hold with Baseline 0.21.33 installed', {skip}, async () => {
  const [file, document] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(
    process.env.SHIELD_BINARY,
    fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))],
    {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]},
  );
  assert.equal(count, document.cases.length);
});

test('Antigravity verified session temp allows yarn test --config while shared temp, external write roots, symlinks and sibling sessions stay gated',
  {skip: skip || process.platform === 'win32'}, t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'node-session-temp-')));
    const home = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.shield-agy-home-', import.meta.url))));
    const sharedDir = realpathSync(mkdtempSync(join(tmpdir(), 'node-shared-tmp-')));
    t.after(() => [root, home, sharedDir].forEach(folder => rmSync(folder, {recursive: true, force: true})));

    const project = join(root, 'project');
    const externalWrite = join(root, 'external-write');
    const outside = join(root, 'outside');
    const session = 'acme-node-config-session';
    const own = join(home, '.gemini/antigravity-cli/brain', session);
    const scratch = join(own, 'scratch');
    const otherScratch = join(home, '.gemini/antigravity-cli/brain/other-session/scratch');
    const transcript = join(own, '.system_generated/logs/transcript_full.jsonl');

    for (const folder of [
      join(project, '.shield'),
      externalWrite,
      outside,
      scratch,
      otherScratch,
      join(own, '.system_generated/logs'),
    ]) mkdirSync(folder, {recursive: true});

    copyFileSync(new URL('pack.yml', baseline), join(project, '.shield/baseline.yml'));
    copyFileSync(new URL('pack.yml', directory), join(project, '.shield/node.yml'));
    writeFileSync(join(project, '.shield/config.yml'), JSON.stringify({
      schema_version: 2,
      access_paths: {write: [externalWrite]},
      packs: [
        {id: 'canonic/baseline', version: baselineVersion, path: 'baseline.yml'},
        {id: 'canonic/node', version, path: 'node.yml'},
      ],
    }));

    const projectCfg = join(project, 'vitest.config.ts');
    const sessionCfg = join(scratch, 'review.config.ts');
    const sharedCfg = join(sharedDir, 'review.config.ts');
    const externalWriteCfg = join(externalWrite, 'review.config.ts');
    const outsideCfg = join(outside, 'review.config.ts');
    const otherSessionCfg = join(otherScratch, 'review.config.ts');
    const escapingLink = join(scratch, 'escape.config.ts');

    writeFileSync(transcript, 'Acme transcript\n');
    for (const file of [projectCfg, sessionCfg, sharedCfg, externalWriteCfg, outsideCfg, otherSessionCfg]) {
      writeFileSync(file, 'export default {};\n');
    }
    symlinkSync(outsideCfg, escapingLink);

    const env = {...process.env, HOME: home, XDG_CACHE_HOME: join(home, 'cache')};
    delete env.NODE_OPTIONS;
    const shield = (args, input) => execFileSync(process.env.SHIELD_BINARY, args, {
      encoding: 'utf8', env, input, timeout: 60_000,
    });
    shield(['init', '--project', project, '--no-setup', '--no-baseline', '--cache-dir', join(project, '.shield/cache'), '--json']);

    const decide = command => JSON.parse(shield(
      ['__internal', 'native-hook', '--project', project, '--agent', 'agy', '--event', 'PreToolUse'],
      JSON.stringify({
        conversationId: session,
        workspacePaths: [project],
        stepIdx: 2,
        artifactDirectoryPath: own,
        transcriptPath: transcript,
        toolCall: {name: 'run_command', args: {CommandLine: command}},
      }),
    ));

    const checks = [
      ['project relative config', 'yarn test --config vitest.config.ts', 'auto_approve'],
      ['session scratch separate', `yarn test --config '${sessionCfg}'`, 'auto_approve'],
      ['session scratch equals', `yarn test --config='${sessionCfg}'`, 'auto_approve'],
      ['session scratch after separator', `yarn test -- --config '${sessionCfg}'`, 'auto_approve'],
      ['shared temp folder', `yarn test --config '${sharedCfg}'`, 'force_ask'],
      ['external write root', `yarn test --config '${externalWriteCfg}'`, 'force_ask'],
      ['escaping symlink in scratch', `yarn test --config '${escapingLink}'`, 'force_ask'],
      ['sibling session scratch', `yarn test --config '${otherSessionCfg}'`, 'deny'],
      ['outside project config', `yarn test --config '${outsideCfg}'`, 'force_ask'],
    ];

    for (const [label, command, expected] of checks) {
      const reply = decide(command);
      assert.equal(reply.decision, expected, `${label}: ${command} -> ${JSON.stringify(reply)}`);
    }
  });
