import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  addedCapabilities, addedRuleIds, buildPack, caseFiles, changedPreconditionIds,
  changedRuleIds, commandIndex, directory, guide, nowAllowed, nowAsked, previous, settings, version,
} from '../../../src/packs/baseline/build-shell-scripts.mjs';
import {directory as bunDirectory} from '../../../src/packs/bun/build-inline-code.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;
const shell = source => ({input: {kind: 'shell', dialect: 'bash', dialect_version: null, source, original_input: {}}});

test('Baseline 0.21.33 updates only the expected rules and bumps Shield engine to >=0.98.0', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  await assertRelease({
    directory,
    pack,
    guide: guide(),
    files: await caseFiles(),
  });
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  assert.ok(statSync(new URL('pack.yml', directory)).size <= 1_048_576);
  assert.equal(pack.version, version);
  assert.equal(pack.engines.shield, '>=0.98.0, <1.0.0');
  for (const cap of addedCapabilities) assert.ok(pack.capabilities.includes(cap), cap);
  assert.deepEqual(pack.settings, {...old.settings, ...settings});

  const changedRules = new Set(changedRuleIds);
  assert.deepEqual(
    pack.rules.slice(0, old.rules.length).filter(rule => !changedRules.has(rule.id)),
    old.rules.filter(rule => !changedRules.has(rule.id)),
  );
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), addedRuleIds);

  const changedPre = new Set(changedPreconditionIds);
  assert.deepEqual(
    pack.preconditions.filter(entry => !changedPre.has(entry.id)),
    old.preconditions.filter(entry => !changedPre.has(entry.id)),
  );

  for (const id of ['shell-trusted-working-script', 'shell-trusted-working-script-flags']) {
    const added = pack.rules.find(rule => rule.id === id);
    assert.equal(added.trust_execution, true, id);
    assert.equal(added.conditions.cwd.within.root, 'write', id);
    assert.equal(added.conditions.argument_paths.operands.kind, 'file', id);
  }
  for (const id of ['ruby-inline-code', 'perl-inline-code', 'bun-inline-code']) {
    const added = pack.rules.find(rule => rule.id === id);
    assert.equal(added.trust_inline_code, true, id);
    assert.equal(added.conditions.cwd.within.root, 'write', id);
  }
  const shellVersion = pack.rules.find(rule => rule.id === 'shell-version');
  assert.deepEqual(shellVersion.conditions.arguments, {kind: 'exact', values: ['--version']});

  for (const id of ['edit-sed-backup', 'edit-sed-backup-expressions']) {
    const rule = pack.rules.find(entry => entry.id === id);
    const gate = pack.preconditions.find(entry => entry.id === `${id}-attached`);
    assert.deepEqual(gate.conditions, rule.conditions);
  }

  // Verify every regex selector stays within Shield's 4096-byte limit.
  const checkRegexes = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(checkRegexes);
    if (typeof node.regex === 'string') assert.ok(Buffer.byteLength(node.regex) <= 4096, `regex too long: ${Buffer.byteLength(node.regex)}`);
    Object.values(node).forEach(checkRegexes);
  };
  checkRegexes(pack.rules);
  checkRegexes(pack.preconditions);
});

test('only fallback-perl-inline-recommended and grep-wildcard-outside change in retained Baseline fixtures', async () => {
  const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
  const after = (await caseFiles()).slice(0, -1).flatMap(([, {cases}]) => cases);
  const changed = before.flatMap((row, index) => {
    assert.deepEqual({...after[index], expected: row.expected}, row);
    return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
  });
  const expected = [
    ...nowAllowed.map(name => [name, 'ask', 'allow']),
    ...nowAsked.map(name => [name, 'deny', 'ask']),
  ];
  assert.deepEqual(changed.sort(), expected.sort());
});

test('Shield decides every Baseline fixture', {skip}, () => assertShieldFixtures(directory));

test('Shield honors trust_execution for sh, bash and zsh scripts in temp project folders', {skip}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-shell-script-')));
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-shell-outside-')));
  try {
    mkdirSync(join(root, 'scripts'));
    const script = join(root, 'scripts', 'check.sh');
    writeFileSync(script, '#!/bin/sh\necho ok\n');
    const outsideScript = join(outside, 'check.sh');
    writeFileSync(outsideScript, '#!/bin/sh\necho outside\n');
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({
      schema_version: 2,
      cases: [
        {name: 'sh-rel', ...shell('sh scripts/check.sh tests/unit --flag'), expected: 'allow'},
        {name: 'bash-eu', ...shell('bash -eu scripts/check.sh'), expected: 'allow'},
        {name: 'zsh-f', ...shell('zsh -f scripts/check.sh'), expected: 'allow'},
        {name: 'bash-n', ...shell('bash -n scripts/check.sh'), expected: 'allow'},
        {name: 'sh-abs-in-project', ...shell(`sh ${script}`), expected: 'allow'},
        {name: 'sh-outside', ...shell(`sh ${outsideScript}`), expected: 'ask'},
        {name: 'sh-c', ...shell("sh -c 'echo hi'"), expected: 'ask'},
        {name: 'bash-env', ...shell('BASH_ENV=/tmp/x bash scripts/check.sh'), expected: 'ask'},
        {name: 'sh-missing', ...shell('sh scripts/missing.sh'), expected: 'ask'},
      ],
    }));
    const {count} = runShieldFixtures(
      process.env.SHIELD_BINARY,
      fileURLToPath(new URL('pack.yml', directory)),
      [file],
      {cwd: root},
    );
    assert.equal(count, 9);
  } finally {
    rmSync(root, {recursive: true, force: true});
    rmSync(outside, {recursive: true, force: true});
  }
});

test('Baseline allows multi-source cp -R from read-only roots into write folders and sed comma delimiters', {skip: skip || process.platform === 'win32'}, t => {
  const extra = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.shield-cp-read-', import.meta.url))));
  t.after(() => rmSync(extra, {recursive: true, force: true}));
  const readRoot = join(extra, 'readonly');
  const outside = join(extra, 'outside');
  for (const dir of [join(readRoot, 'a'), join(readRoot, 'b'), join(readRoot, 'c'), join(outside, 'b')]) {
    mkdirSync(dir, {recursive: true});
  }
  for (let index = 1; index <= 16; index += 1) {
    mkdirSync(join(readRoot, `s${index}`), {recursive: true});
    writeFileSync(join(readRoot, `s${index}`, 'item.yml'), `term: ${index}\n`);
  }
  writeFileSync(join(readRoot, 'a', 'f.txt'), 'a\n');
  writeFileSync(join(readRoot, 'b', 'f.txt'), 'b\n');
  writeFileSync(join(readRoot, 'c', 'f.txt'), 'c\n');
  writeFileSync(join(outside, 'lib.rs'), 'pub fn x() {}\n');
  symlinkSync(join(outside, 'b'), join(readRoot, 'escaping-link'));

  const pad = scratchpad(t, [['baseline', directory, version]], {readFolders: [readRoot]});
  mkdirSync(join(pad.project, 'crates'), {recursive: true});
  mkdirSync(join(pad.project, 'src'), {recursive: true});
  writeFileSync(join(pad.project, 'src', 'lib.rs'), '<<<<<<< mine\npub fn main() {}\n>>>>>>> theirs\n');
  symlinkSync(outside, join(pad.project, 'outside-dest-link'));

  // #209 & #213: recursive grep over `.` and read-only root without `-C`, plus awk conflict markers
  assert.equal(pad.decide('grep -rn "pub" .').decision, 'allow');
  assert.equal(pad.decide(`grep -rn --include=*.yml -l "term" "${readRoot}" --exclude-dir=.git`).decision, 'allow');
  assert.equal(pad.decide('grep -r -C3 "pub" .').decision, 'allow');
  assert.equal(pad.decide('grep -r --context=3 "pub" .').decision, 'allow');
  assert.equal(pad.decide('grep -- "pub" .').decision, 'allow');
  assert.equal(pad.decide("mkdir -p logs && grep -iE 'digest' logs/*.log").decision, 'ask');
  assert.equal(pad.decide("mkdir -p logs && grep -C 3 'digest' logs/*.log").decision, 'deny');
  assert.equal(pad.decide("mkdir -p logs && grep -n -C 3 'digest' logs/*.log").decision, 'deny');
  assert.equal(pad.decide(`grep -C 3 "pub" "${outside}/lib.rs"`).decision, 'deny');
  assert.equal(pad.decide(`awk '/<<<<<<< mine/{p=1} p{print FNR": "$0} />>>>>>> theirs/{p=0;print "--"}' src/lib.rs`).decision, 'allow');
  assert.equal(pad.decide("awk '/>>>>>>>/{print}' src/lib.rs").decision, 'allow');
  assert.equal(pad.decide(`awk '{print ">>>"}' src/lib.rs`).decision, 'allow');
  assert.equal(pad.decide(`awk '{print $0 >> "out.txt"}' src/lib.rs`).decision, 'ask');

  // Once `.ssh` exists under `.`, recursive grep over `.` denies.
  mkdirSync(join(pad.project, '.ssh'), {recursive: true});
  mkdirSync(join(readRoot, '.ssh'), {recursive: true});
  assert.equal(pad.decide('grep -rn "pub" .').decision, 'deny');

  // #203: multi-source cp -R from approved read-only root into project write folder
  assert.equal(pad.decide(`cp "${readRoot}/a/f.txt" "${readRoot}/b/f.txt" crates/`).decision, 'allow');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" crates/`).decision, 'allow');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" crates/`).decision, 'allow');
  assert.equal(pad.decide(`cp -Rp "${readRoot}/a" "${readRoot}/b" "${readRoot}/c" crates/`).decision, 'allow');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" src crates/`).decision, 'allow');
  const fifteen = Array.from({length: 15}, (_, index) => `"${join(readRoot, `s${index + 1}`)}"`).join(' ');
  assert.equal(pad.decide(`cp -R ${fifteen} crates/`).decision, 'allow');
  const sixteen = Array.from({length: 16}, (_, index) => `"${join(readRoot, `s${index + 1}`)}"`).join(' ');
  assert.equal(pad.decide(`cp -R ${sixteen} crates/`).decision, 'ask');

  // Negative boundaries: destination in read-only root, outside, symlink escape, project root, protected, outside source, .ssh, -L/-H
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" "${readRoot}/dest"`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" "${outside}/dest"`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" outside-dest-link`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" .`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" .git/hooks`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" .shield/review`).decision, 'deny');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" .env`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/b" .claude`).decision, 'deny');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${outside}/b" crates/`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/escaping-link" crates/`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" "${readRoot}/.ssh" crates/`).decision, 'ask');
  assert.equal(pad.decide(`cp -R "${readRoot}/a" .ssh crates/`).decision, 'ask');
  assert.equal(pad.decide(`cp -RL "${readRoot}/a" "${readRoot}/b" crates/`).decision, 'ask');
  assert.equal(pad.decide(`cp -RH "${readRoot}/a" "${readRoot}/b" crates/`).decision, 'ask');

  // #204: sed comma, @, and : delimiters on stdin pipelines and file operands
  assert.equal(pad.decide("rg -n 'pub ' src/lib.rs | sed 's,src/,,g' | head -10").decision, 'allow');
  assert.equal(pad.decide("sed 's,src/,,g' src/lib.rs").decision, 'allow');
  assert.equal(pad.decide("sed 's@src/@@g' src/lib.rs").decision, 'allow');
  assert.equal(pad.decide("sed 's:src/::g' src/lib.rs").decision, 'allow');
  assert.equal(pad.decide("sed 's,src/,,e' src/lib.rs").decision, 'ask');
  assert.equal(pad.decide(`sed 's,src/,,g' "${outside}/lib.rs"`).decision, 'deny');
  assert.equal(pad.decide(`sed -i '' 's@a@b@w ${outside}/out.txt' src/lib.rs`).decision, 'deny');
});

test('Baseline respects Bun inline_code choice in both directions', {skip}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-bun-inline-')));
  try {
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({
      schema_version: 2,
      cases: [
        // When Bun pack is the primary pack under test with Baseline as companion:
        // Bun's inline_code: ask beats Baseline's default inline_code: allow.
        {name: 'bun-ask-beats-baseline-allow', ...shell("bun -e 'console.log(1)'"), settings: {inline_code: 'ask'}, expected: 'ask'},
        {name: 'bun-allow-with-baseline', ...shell("bun -e 'console.log(1)'"), settings: {inline_code: 'allow'}, expected: 'allow'},
      ],
    }));
    const {count} = runShieldFixtures(
      process.env.SHIELD_BINARY,
      fileURLToPath(new URL('pack.yml', bunDirectory)),
      [file],
      {cwd: root, withPacks: [fileURLToPath(new URL('pack.yml', directory))]},
    );
    assert.equal(count, 2);

    // Reverse: Baseline's inline_code: ask yields to Bun's default inline_code: allow.
    const reverseFile = join(root, 'reverse.json');
    writeFileSync(reverseFile, JSON.stringify({
      schema_version: 2,
      cases: [
        {name: 'baseline-ask-yields-to-bun-allow', ...shell("bun -e 'console.log(1)'"), settings: {inline_code: 'ask'}, expected: 'allow'},
      ],
    }));
    const reverse = runShieldFixtures(
      process.env.SHIELD_BINARY,
      fileURLToPath(new URL('pack.yml', directory)),
      [reverseFile],
      {cwd: root, withPacks: [fileURLToPath(new URL('pack.yml', bunDirectory))]},
    );
    assert.equal(reverse.count, 1);
  } finally {
    rmSync(root, {recursive: true, force: true});
  }
});
