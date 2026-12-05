import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { buildOutputExecutable } from './build-rust-build-output.mjs';

export const version = '0.2.10';
export const previous = packDirectory('rust', '0.2.9');
export const destination = packDirectory('rust', version);

export async function rustVerifiedBuildOutputPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines.shield = '>=0.73.0, <1.0.0';
  pack.capabilities.push('executable-location-v1');
  const rule = pack.rules.find(item => item.id === 'project-build-output');
  // Absolute paths may have spaces or hidden directories above the approved
  // root. Exclude literal dot and parent components before resolving them.
  const absoluteDirectory = String.raw`(?:[^./][^/]*|\.[^./][^/]*|\.\.[^/]+)/`;
  const absolute = `/(?:${absoluteDirectory})*target/(?:debug|release)/[A-Za-z0-9_][A-Za-z0-9_-]*`;
  rule.conditions.executable = {regex: `(?:${buildOutputExecutable}|${absolute})`};
  rule.conditions.executable_location = {
    path: {within: {root: 'write'},
      exclude: ['.git', '.shield', '.agents', '.codex', '.claude', '.aws', '.ssh', '.env', '.mcp.json']
        .map(path => ({root: 'project', path})),
      match: {regex: buildOutputExecutable}},
    marker: {file: 'Cargo.toml', levels_above: 3},
  };
  rule.reason = 'Review running a verified Cargo build output. The host resolves the executable again at launch.';
  return pack;
}

const guide = `# canonic/rust ${version}

Requires Shield \`>=0.73.0, <1.0.0\`.

Direct execution of an existing Cargo binary under \`target/debug\` or
\`target/release\` asks in all profiles. Absolute and relative paths qualify
when the launch directory is writable and the resolved executable is in an
approved write root, outside protected paths, with \`Cargo.toml\` beside its
\`target\` directory. Unverified paths fall through to the host policy.

Shield 0.73.0 supports executable-location checks for Ask and Deny. The host
can resolve the path again at launch, so matching \`cargo run\`'s Allow needs
additional engine support.

See [0.2.9](../0.2.9/README.md) for other decisions.

Generate with \`node scripts/build-rust-verified-build-output.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/rust-verified-build-output.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await rustVerifiedBuildOutputPack()) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
