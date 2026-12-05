import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { packDirectory } from './build-selector-compaction.mjs';
import { rustBuildOutputCases } from './rust-build-output-cases.mjs';

export const version = '0.2.8';
export const previous = packDirectory('rust', '0.2.7');
export const destination = packDirectory('rust', version);
export const retained = ['cases.json', 'cases-2.json'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// A relative path from the working folder to a binary Cargo places directly in
// a debug or release profile folder. Each segment starts with a word character,
// so `.`, `..` and hidden folders cannot appear; `deps/`, `build/` and
// `examples/` outputs are excluded by requiring the file directly in the
// profile folder.
const segment = '[A-Za-z0-9_][A-Za-z0-9_.-]*';
export const buildOutputExecutable = `(?:\\./)?(?:${segment}/)*target/(?:debug|release)/[A-Za-z0-9_][A-Za-z0-9_-]*`;

export const buildOutputRule = {
  id: 'project-build-output',
  conditions: {
    domain: 'argv',
    executable: { regex: buildOutputExecutable },
    cwd: { within: { root: 'write' } },
    arguments: { kind: 'any' },
  },
  // Shield cannot yet check where an executable resolves, so a symlinked
  // `target` folder could point outside the project. Review every profile
  // until the engine verifies the location; then match `cargo run`.
  decision: 'ask',
  reason: 'Review running a project build output; Shield cannot yet verify that the binary resolves inside the project.',
};

export async function rustBuildOutputPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.rules.push(structuredClone(buildOutputRule));
  return pack;
}

export const guide = `# canonic/rust ${version}

Requires Shield \`>=0.66.0, <1.0.0\`.

Running a project's own Cargo build output by a relative path, such as
\`target/debug/acme --version\` or \`packages/acme/target/release/acme\`, asks in
every profile when the working folder is inside an approved writable folder.
The path must name a file directly in a \`target/debug\` or \`target/release\`
folder and cannot contain \`.\` or \`..\` segments or hidden folders. Without
this rule the request falls through to Baseline and is denied.

Absolute paths, paths that leave the working folder and outputs under
\`deps/\`, \`build/\` or \`examples/\` keep their previous decision. Shield cannot
yet check where an executable resolves, so this release asks rather than
matching \`cargo run\`'s decisions. Use \`cargo run -- ARGS\` for an Allow in
Loose and Recommended.

See [0.2.7](../0.2.7/README.md) for other commands, profiles and settings.

Generate with \`node scripts/build-rust-build-output.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/rust-build-output.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, destination));
  // Keep the policy under Shield's registry artifact size limit.
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await rustBuildOutputPack()) + '\n');
  await writeFile(new URL('cases-3.json', destination), JSON.stringify(rustBuildOutputCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
