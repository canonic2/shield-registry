// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {readFileSync} from 'node:fs';
import {shieldFor} from '../../src/packs/shared/pack-formats.mjs';

// Git 0.7.0 declares -C so current Shield can evaluate the explicit directory cases.
for (const [version, gitVersion, count] of [['0.5.0', '0.6.2', 63], ['0.6.0', '0.6.2', 69], ['0.8.0', '0.6.4', 105], ['0.8.1', '0.7.0', 105]]) {
  const path = new URL(`../../packs/canonic/baseline/${version}/pack.yml`, import.meta.url);
  const gitPath = new URL(`../../packs/canonic/git/${gitVersion}/pack.yml`, import.meta.url);
  const compatible = shieldFor(JSON.parse(readFileSync(path))) && shieldFor(JSON.parse(readFileSync(gitPath)));
  test(`Fresh native boundaries and Codex approval context with Baseline ${version}`,
    { skip: !compatible || process.platform === 'win32', timeout: 30000 }, () => {
      const result = spawnSync('python3', ['-I', new URL('../../test-support/python/pack-native.py', import.meta.url).pathname, process.env.SHIELD_BINARY,
        new URL(`../../packs/canonic/baseline/${version}/pack.yml`, import.meta.url).pathname,
        gitPath.pathname],
      { encoding: 'utf8', timeout: 25000, maxBuffer: 4 * 1024 * 1024 });
      assert.equal(result.status, 0, result.stderr + result.stdout);
      const report = JSON.parse(result.stdout);
      assert.equal(report.passed, true);
      assert.equal(report.cases.length, count);
    });
}

test('Claude native hook preserves Git decisions with a verified repository selector',
  { skip: !process.env.SHIELD_BINARY || process.platform === 'win32', timeout: 30000 }, () => {
    const result = spawnSync('python3', ['-I', new URL('../../test-support/python/pack-native.py', import.meta.url).pathname,
      process.env.SHIELD_BINARY, new URL('../../packs/canonic/baseline/0.21.5/pack.yml', import.meta.url).pathname,
      new URL('../../packs/canonic/git/0.13.0/pack.yml', import.meta.url).pathname, 'selected-repository'],
    { encoding: 'utf8', timeout: 25000, maxBuffer: 4 * 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(JSON.parse(result.stdout).cases.length, 9);
  });

test('Published Baseline 0.21.9 decides uuidgen in both native hooks',
  { skip: !process.env.SHIELD_BINARY || process.platform === 'win32', timeout: 60000 }, () => {
    const result = spawnSync('python3', ['-I', new URL('../../test-support/python/pack-native.py', import.meta.url).pathname,
      process.env.SHIELD_BINARY, new URL('../../public/packs/canonic/baseline/0.21.9/pack.yml', import.meta.url).pathname,
      new URL('../../public/packs/canonic/git/0.13.1/pack.yml', import.meta.url).pathname, 'uuidgen'],
    { encoding: 'utf8', timeout: 55000, maxBuffer: 4 * 1024 * 1024 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(JSON.parse(result.stdout).cases.length, 48);
  });
