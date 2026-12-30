import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {buildPack, caseFiles, commandIndex, directory, guide, previous, version} from '../../../src/packs/baseline/build-text-filters.mjs';
import {envRules, grepContextRules, removedEnvRules} from '../../../src/packs/baseline/env-cd-grep.mjs';
import {bracketRules, multilineRules} from '../../../src/packs/baseline/stream-filters.mjs';
import {directory as apple} from '../../../src/packs/apple/build-signing-metadata.mjs';
import {signingCases} from '../../../src/packs/shared/signing-metadata.mjs';
import {directory as node, version as nodeVersion} from '../../../src/packs/node/build-commitlint-folder.mjs';
import {shell} from '../../../src/packs/shared/allow-by-default.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only file guidance, text tools, pgrep, ls and signing metadata change, keeping the read roots and exclusions', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  const old = json('pack.yml', previous);
  const fileRead = policy => policy.rules.find(rule => rule.id === 'file-read');
  assert.match(fileRead(pack).on_unmet.message, /For a Workbench screenshot, .*--save/);
  fileRead(old).on_unmet.message = fileRead(pack).on_unmet.message;
  const changed = ['review-awk', 'review-jq', 'jq-load-or-read-environment', 'read-awk-expressions', 'stdin-jq-fields'];
  changed.push('read-ls', 'edit-sed', 'edit-sed-blocks', 'edit-sed-backup', 'edit-sed-backup-expressions');
  for (const id of ['edit-sed-backup', 'edit-sed-backup-expressions']) {
    const gate = pack.preconditions.find(gate => gate.id === id + '-attached');
    assert.deepEqual(gate.conditions, pack.rules.find(rule => rule.id === id).conditions);
    assert.equal(gate.on_unmet.decision, 'ask');
    old.preconditions.push(gate);
  }
  for (const [id, source] of [['read-ls', 'read-ls'], ['edit-sed-backup', 'edit-sed'],
    ['edit-sed-backup-expressions', 'edit-sed-expressions']]) {
    const rule = pack.rules.find(rule => rule.id === id);
    const original = old.rules.find(rule => rule.id === source);
    assert.deepEqual(rule.requirements.targets, original.requirements.targets);
    assert.equal(rule.on_unmet.decision, 'deny');
  }
  changed.push('process-exact-name', 'review-pgrep', 'review-unparsed-known');
  changed.push('review-sed', ...bracketRules, ...multilineRules, 'read-awk-next-record');
  for (const id of multilineRules.filter(id => id.endsWith('-blocks'))) {
    const rule = pack.rules.find(rule => rule.id === id);
    const original = old.rules.find(rule => rule.id === id);
    assert.deepEqual(rule.requirements.argument_paths.grammar, rule.conditions.arguments);
    assert.deepEqual(rule.requirements.argument_paths.operands, original.requirements.argument_paths.operands);
  }
  changed.push('read-signing-identities', 'review-signing-identities', 'read-signing-certificates', 'review-signing-certificates');
  changed.push('decode-embedded-profile', 'review-embedded-profile');
  changed.push(...envRules, ...removedEnvRules, 'navigate-cd', 'read-grep', ...grepContextRules);
  assert.match(pack.rules.find(rule => rule.id === 'navigate-cd').on_unmet.message, /read-only folder.*absolute path/);
  for (const id of ['read-grep-context-files', 'read-grep-context-explicit-c-files', 'read-grep-context-explicit-long-files', 'read-grep-context-separated']) {
    const rule = pack.rules.find(rule => rule.id === id);
    assert.deepEqual(rule.requirements.argument_paths.operands.path, old.rules.find(rule => rule.id === 'read-grep').requirements.targets.all);
    assert.equal(rule.on_unmet.decision, 'deny');
  }
  old.capabilities.push('settings-v1');
  assert.equal(pack.settings.signing_metadata.default, 'allow');
  assert.equal(pack.settings.provisioning_profiles.default, 'allow');
  old.settings = {signing_metadata: pack.settings.signing_metadata, provisioning_profiles: pack.settings.provisioning_profiles};
  const fallback = policy => policy.rules.find(rule => rule.id === 'review-unparsed-known').conditions.executable.one_of;
  assert.deepEqual(fallback(pack), fallback(old).filter(name => !['pgrep', '/bin/pgrep', '/usr/bin/pgrep'].includes(name)));
  const unchanged = policy => policy.rules.filter(rule => !changed.includes(rule.id));
  assert.deepEqual({...pack, rules: unchanged(pack)}, {...old, version, rules: unchanged(old)});
  const awk = id => pack.rules.find(rule => rule.id === id).conditions;
  assert.deepEqual(awk('read-awk-next-record').argument_paths.operands, awk('read-awk-program').argument_paths.operands);
  assert.deepEqual(awk('read-awk-expressions').argument_paths.operands, awk('read-awk-program').argument_paths.operands);
  assert.deepEqual(awk('read-awk-expressions').arguments.leading, awk('read-awk-program').arguments.leading);
});

test('Shield decides every Baseline fixture', {skip}, () => assertShieldFixtures(directory));

test('the signing and provisioning choices still apply with the Apple pack installed', {skip}, t => {
  const root = mkdtempSync(join(tmpdir(), 'baseline-signing-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const file = join(root, 'queries.json');
  const cases = signingCases({baseline: true}).cases.filter(row => !row.name.startsWith('signing-always-'));
  writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
  const pack = folder => fileURLToPath(new URL('pack.yml', folder));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, pack(directory), [file], {withPacks: [pack(apple)]});
  assert.equal(count, cases.length);
});

test('the profile must resolve to a regular embedded file in a readable app bundle', {skip: skip || process.platform === 'win32'}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-profile-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const cwd = join(root, 'project');
  const profile = name => join(cwd, name + '.app', 'embedded.mobileprovision');
  for (const name of ['My App', 'Folder', 'Linked', 'Alias', '../Other', '.aws/Hidden']) {
    mkdirSync(join(cwd, name + '.app'), {recursive: true});
  }
  for (const name of ['My App', '../Other', '.aws/Hidden']) writeFileSync(profile(name), 'test');
  mkdirSync(profile('Folder'));
  symlinkSync(profile('../Other'), profile('Linked'));
  writeFileSync(join(cwd, 'different.txt'), 'test');
  symlinkSync(join(cwd, 'different.txt'), profile('Alias'));
  const cases = ['My App', 'Folder', 'Linked', 'Alias', '../Other', '.aws/Hidden'].flatMap((name, index) => {
    const file = profile(name);
    const expected = index === 0 ? 'allow' : 'ask';
    return [
      {name: `direct-${index}`, argv: ['security', 'cms', '-D', '-i', file], expected},
      {name: `shell-${index}`, ...shell(`/usr/bin/security cms -D -i "${file}" | awk '{print $1}'`), expected},
    ];
  });
  const path = join(root, 'cases.json');
  writeFileSync(path, JSON.stringify({schema_version: 2, cases}));
  const pack = folder => fileURLToPath(new URL('pack.yml', folder));
  for (const withPacks of [[], [pack(apple)]]) {
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, pack(directory), [path], {cwd, withPacks});
    assert.equal(count, cases.length);
  }
});

test('the hook suggests exact name searches for an unsupported pgrep listing', {skip: skip || process.platform === 'win32'}, t => {
  const {decide} = scratchpad(t, [['baseline', directory, version]]);
  assert.equal(decide('pgrep -lx "cargo|rustc|cargo-nextest"').decision, 'allow');
  assert.equal(decide('pgrep -xq "cargo|cargo-nextest|rustc"').decision, 'allow');
  const review = decide('pgrep -l cargo');
  assert.equal(review.decision, 'ask');
  assert.match(`${review.reason} ${review.context}`, /pgrep -lx/);
});

test('the agent hook allows an awk pipeline and checks a scratch jq program on each call', {skip: skip || process.platform === 'win32'}, t => {
  const {project, scratch, decide} = scratchpad(t, [['baseline', directory, version], ['node', node, nodeVersion]]);
  writeFileSync(join(project, 'package.json'), '{}');
  assert.equal(decide("npm test 2>&1 | awk 'NR>125'").decision, 'allow');
  const program = join(scratch, 'filter.jq');
  const command = `jq -r -f "${program}" package.json`;
  writeFileSync(program, '.cases[] | .env');
  assert.equal(decide(command).decision, 'allow');
  writeFileSync(program, 'env');
  assert.equal(decide(command).decision, 'ask');
});

test('jq checks the actual program, every input and symlinks before allowing -f', {skip: skip || process.platform === 'win32'}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-jq-')));
  try {
    const cwd = join(root, 'project');
    mkdirSync(join(cwd, '.aws'), {recursive: true});
    const safe = '.cases[] | select(.name | test("^env-")) | .env\n';
    for (const [name, contents] of Object.entries({
      'data.json': '{"cases":[]}', 'filter.jq': safe, 'env.jq': 'env', 'variable.jq': '$ENV.HOME',
      'import.jq': 'import "helper" as h; h::read', 'include.jq': 'include "helper"; .',
      'interpolation.jq': String.raw`"\(env.HOME)"`, '.aws/filter.jq': safe, '../outside.jq': safe,
    })) writeFileSync(join(cwd, name), contents);
    symlinkSync(join(root, 'outside.jq'), join(cwd, 'link.jq'));
    const rows = [
      ['-r -f filter.jq data.json', 'allow'],
      [`--from-file "${cwd}/filter.jq" data.json`, 'allow'],
      ['-rf filter.jq', 'allow'],
      ['-f filter.jq data.json ../outside.jq', 'deny'],
      ['-f filter.jq .aws/filter.jq', 'deny'],
      ['-L . -f filter.jq data.json', 'ask'],
      ...['env', 'variable', 'interpolation', 'import', 'include', 'missing']
        .map(name => [`-f ${name}.jq data.json`, 'ask']),
      ...['../outside', 'link', '.aws/filter'].map(name => [`-f ${name}.jq data.json`, 'deny']),
    ];
    const cases = rows.map(([args, expected], index) => ({name: `program-${index}`, ...shell(`jq ${args}`), expected}));
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file], {cwd});
    assert.equal(count, cases.length);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('the hook explains read-only cd guidance and checks grep -C symlinks and env assignments', {skip: skip || process.platform === 'win32'}, t => {
  // Keep read-only dependencies and outside files out of tmpdir(), which the
  // Claude Code hook approves as a writable agent temporary folder.
  const deps = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.baseline-deps-', import.meta.url))));
  t.after(() => rmSync(deps, {recursive: true, force: true}));
  const src = join(deps, 'lib/src');
  mkdirSync(join(src, 'client'), {recursive: true});
  writeFileSync(join(src, 'client/sync.rs'), 'fn server_time() {}\n');
  writeFileSync(join(src, 'script.sh'), '#!/bin/sh\necho hi\n', {mode: 0o755});
  const {project, decide} = scratchpad(t, [['baseline', directory, version]], {readFolders: [deps]});
  writeFileSync(join(project, 'README.md'), 'error line\n');
  symlinkSync(join(deps, 'lib/src/client/sync.rs'), join(project, 'dep-link.rs'));

  // #174: direct read is allowed; cd into read-only root asks with absolute-path guidance.
  assert.equal(decide(`rg -n server_time "${join(src, 'client/sync.rs')}"`).decision, 'allow');
  const cdRead = decide(`cd "${src}" && rg -n server_time client/sync.rs`);
  assert.equal(cdRead.decision, 'ask');
  assert.match(`${cdRead.reason} ${cdRead.context}`, /read-only folder.*absolute path/i);
  assert.equal(decide(`cd "${src}" && ./script.sh`).decision, 'ask');

  // #173: env with 17 variables before an allowed command is allowed; without a command asks.
  const seventeen = Array.from({length: 17}, (_, i) => `VAR_${i + 1}=1`).join(' ');
  assert.equal(decide(`env ${seventeen} cat README.md`).decision, 'allow');
  assert.equal(decide(`env ${seventeen}`).decision, 'ask');

  // #175: grep -C 7 works for piped input and approved files, denies outside symlinks.
  assert.equal(decide('echo error | grep -C 7 error').decision, 'allow');
  assert.equal(decide('grep -C 7 error README.md').decision, 'allow');
  assert.equal(decide('grep -C 7 error dep-link.rs').decision, 'allow');
  const outside = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.baseline-outside-', import.meta.url))));
  t.after(() => rmSync(outside, {recursive: true, force: true}));
  writeFileSync(join(outside, 'secret.txt'), 'error\n');
  symlinkSync(join(outside, 'secret.txt'), join(project, 'outside-link.txt'));
  assert.equal(decide('grep -C 7 error outside-link.txt').decision, 'deny');
});
