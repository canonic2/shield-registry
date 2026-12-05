import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {shieldVersion} from './baseline-preview.mjs';
import {rustCommandEnvironmentCases} from './build-rust-command-environment.mjs';

export function rustEnvironmentPreview(directory, withBaseline = false) {
  const [major, minor] = shieldVersion().split('.').map(Number);
  const modelsEnvOptions = major > 0 || minor >= 73;
  const target = join(directory, withBaseline ? 'rust-environment-with-baseline.json' : 'rust-environment.json');
  writeFileSync(target, JSON.stringify(rustCommandEnvironmentCases(withBaseline, modelsEnvOptions)));
  return target;
}
