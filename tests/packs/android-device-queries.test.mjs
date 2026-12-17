// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedRules, androidDeviceQueriesInventory, androidDeviceQueriesPack, candidate, casesFile, changedExpectations,
  previous, retainedCases, version} from '../../src/packs/android/build-device-queries.mjs';
import {deviceQueryCases} from '../../src/packs/android/device-query-cases.mjs';
import {caseFileNames} from '../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Android device queries add rules before the ADB review and keep 0.1.1', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await androidDeviceQueriesPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter(rule => !addedRules.includes(rule.id)), old.rules);
  const {variables, capabilities, ...rest} = pack;
  assert.deepEqual(Object.keys(variables), ['app_packages']);
  assert.ok(old.capabilities.every(name => capabilities.includes(name)));
  const {capabilities: _, ...oldRest} = old;
  assert.deepEqual({...rest, version: old.version, rules: old.rules}, oldRest);
  assert.deepEqual(json('commands.json'), await androidDeviceQueriesInventory());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  let changed = 0;
  for (const name of retained) {
    assert.equal(read(name).toString(), await retainedCases(name));
    const before = json(name, previous).cases;
    json(name).cases.forEach((row, index) => {
      if (row.expected === before[index].expected) return;
      assert.equal(changedExpectations[row.name], row.expected, row.name);
      changed += 1;
    });
  }
  assert.equal(changed, Object.keys(changedExpectations).length);
  assert.deepEqual(json(await casesFile()), deviceQueryCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, deviceQueryCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/android/${version}/pack.yml`).length, 1);
});

function run(pack, cases) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

test('Shield allows ADB device queries and keeps every other Android decision', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(candidate))
    assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

// The commands as an agent writes them in its shell, beside Baseline's pipes and redirection.
test('Agent shell commands for an app test loop run beside Baseline', {skip: !process.env.SHIELD_BINARY}, t => {
  const baseline = fileURLToPath(new URL('../../packs/canonic/baseline/0.21.18/pack.yml', import.meta.url));
  const scratch = mkdtempSync(join(tmpdir(), 'android-shell-'));
  t.after(() => rmSync(scratch, {recursive: true, force: true}));
  const shell = (name, source, expected) => ['loose', 'recommended'].map(profile => ({name: `${name}-${profile}`, profile, expected,
    input: {kind: 'shell', source, dialect: 'bash', dialect_version: null, original_input: {command: source}}}));
  const cases = [
    shell('devices', 'adb devices -l', 'allow'),
    shell('list-packages', 'adb -s RF8N325D5TE shell pm list packages com.example', 'allow'),
    shell('install-and-launch', 'adb install -r -t ./app.apk && adb shell am start -n com.example.app/.MainActivity', 'allow'),
    shell('screenshot', 'adb exec-out screencap -p > ./screen.png', 'allow'),
    shell('logcat-grep', 'adb logcat -d | grep ExampleTag', 'allow'),
    shell('focus', 'adb shell dumpsys window | grep mCurrentFocus', 'allow'),
    shell('device-chain', "adb shell 'pm clear com.example.app; reboot'", 'ask'),
  ].flat();
  const file = join(scratch, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', file,
    '--with-pack', baseline], {cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
  // A screenshot outside the approved folders is never allowed.
  writeFileSync(file, JSON.stringify({schema_version: 1, cases: shell('outside', 'adb exec-out screencap -p > /outside/screen.png', 'allow')}));
  const outside = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', file,
    '--with-pack', baseline], {cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8', timeout: 300_000});
  assert.deepEqual(JSON.parse(outside.stdout).cases.map(row => row.passed), [false, false]);
});
