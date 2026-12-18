import {spawnSync} from 'node:child_process';
const versions = new Map();
export function supports088(binary) {
  if (!binary) return false;
  if (!versions.has(binary)) {
    const result = spawnSync(binary, ['--version'], {encoding: 'utf8', timeout: 10000});
    const version = /^shield (\d+)\.(\d+)\./.exec(result.stdout ?? '');
    if (result.status !== 0 || !version) throw Error('Cannot determine Shield compatibility');
    versions.set(binary, +version[1] > 0 || +version[2] >= 88);
  }
  return versions.get(binary);
}
