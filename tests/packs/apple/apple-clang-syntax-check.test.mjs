import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-text-filters.mjs';
import {addedRules, buildPack, caseFiles, changedCodesignRules, commandIndex, directory, guide, previous, version}
  from '../../../src/packs/apple/build-clang-syntax-check.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('Apple 0.3.2 only adds xcrun clang -fsyntax-only rules and updates codesign verify/display', async () => {
  const pack = await buildPack();
  await assertRelease({
    directory,
    pack,
    files: await caseFiles(),
    commands: await commandIndex(),
    guide: guide(),
  });
  const old = json('pack.yml', previous);
  const touched = new Set([...addedRules, ...changedCodesignRules]);
  assert.deepEqual(pack.rules.filter(rule => !touched.has(rule.id)), old.rules.filter(rule => !touched.has(rule.id)));
  assert.equal(pack.version, version);
});

test('Shield admits Apple 0.3.2 and decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('xcrun clang -fsyntax-only and read-only codesign work through the native hook with Baseline installed',
  {skip: skip || process.platform === 'win32'}, t => {
  // Place the read-only folder outside tmpdir() and outside the fixture project so
  // Shield approves it ONLY via access_paths.read (not via write roots).
  const readDir = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.shield-apple-ro-', import.meta.url))));
  t.after(() => rmSync(readDir, {recursive: true, force: true}));
  mkdirSync(join(readDir, 'bin'), {recursive: true});
  const binPath = join(readDir, 'bin/acme');
  writeFileSync(binPath, '');

  const {decide, project} = scratchpad(t, [['baseline', baseline, baselineVersion], ['apple', directory, version]], {readFolders: [readDir]});
  assert.equal(
    decide(`xcrun --sdk iphonesimulator clang -fsyntax-only -Wall -fobjc-arc -std=c++20 -target arm64-apple-ios16.4-simulator ${project}/ios/View.mm`).decision,
    'allow',
  );
  assert.equal(
    decide(`xcrun --sdk iphonesimulator clang -fsyntax-only ${project}/ios/View.mm | head -n 20`).decision,
    'allow',
  );
  assert.equal(decide('xcrun --sdk iphonesimulator clang -fsyntax-only /outside/View.mm').decision, 'ask');
  assert.equal(decide('xcrun --sdk iphonesimulator clang -fsyntax-only -fplugin=plugin.dylib ios/View.mm').decision, 'ask');
  assert.equal(decide('DEVELOPER_DIR=/outside/Dev xcrun --sdk iphonesimulator clang -fsyntax-only ios/View.mm').decision, 'ask');
  assert.equal(decide('TOOLCHAINS=swift xcrun --sdk iphonesimulator clang -fsyntax-only ios/View.mm').decision, 'ask');

  // #189: codesign --verify / --display on an approved read-only folder (not in write roots),
  // with bare --verbose and --verbose=N.
  assert.equal(decide(`codesign --verify --deep --strict --verbose ${binPath}`).decision, 'allow');
  assert.equal(decide(`codesign --verify --deep --strict --verbose=2 ${binPath}`).decision, 'allow');
  assert.equal(decide(`codesign --display --verbose=2 ${binPath}`).decision, 'allow');
  assert.equal(decide(`xcrun codesign --verify --deep --strict --verbose=2 ${binPath}`).decision, 'allow');
  assert.equal(decide('codesign --verify --deep --strict --verbose=2 /Applications/Other.app').decision, 'ask');
});
