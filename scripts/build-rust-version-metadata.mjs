import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { rustVersionMetadataCases } from './rust-version-metadata-cases.mjs';
import { rustCommandEnvironmentCases } from './build-rust-command-environment.mjs';

export const version = '0.2.9';
export const previous = packDirectory('rust', '0.2.8');
export const destination = packDirectory('rust', version);
export const metadataCasesFile = 'cases-4.json';
export const environmentCasesFile = 'cases-2.json';
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export async function rustVersionMetadataRelease() {
  const pack = await read('pack.yml');
  const commands = await read('commands.json');
  pack.version = version;
  pack.engines.shield = '>=0.73.0, <1.0.0';
  const sources = /^(?:local-)?(?:rustc-verbose-version|rustup-run-rustc-version)$/;
  for (const original of pack.rules.filter(rule => sources.test(rule.id))) {
    const args = original.conditions.arguments;
    for (const [suffix, flags] of [
      ['long', ['--version', '--verbose']],
      ['long-reversed', ['--verbose', '--version']],
    ]) {
      const id = `${original.id}-${suffix}`;
      const arguments_ = args.kind === 'exact' ? {kind: 'exact', values: flags}
        : {...args, prefix: [...args.prefix.slice(0, -1), ...flags]};
      pack.rules.push({...original, id, conditions: {...original.conditions, arguments: arguments_}});
      for (const command of commands.commands.filter(entry => entry.rule_ids.includes(original.id))) {
        command.rule_ids.push(id);
      }
    }
  }
  return {pack, commands};
}

const guide = `# canonic/rust ${version}

Requires Shield \`>=0.73.0, <1.0.0\`. Shield checks the Nextest command and
literal assignments inside supported \`env -u\`, \`env -i\` and \`env --\`
launchers. The existing command and path requirements still apply.

All profiles allow the exact compiler identity query \`rustc --version --verbose\`
in either flag order, including existing configured executables and
\`rustup run TOOLCHAIN rustc\`. The short identity queries and bounded
\`--print\` requests remain available. Compilation uses the existing source
and output path checks.

\`cargo xtask --help\` and \`cargo xtask install\` ask in all profiles, even
from a writable package directory. Cargo resolves aliases from project,
ancestor and user configuration and can also resolve an external subcommand.
Shield cannot verify that \`xtask\` expands to \`run --package xtask --\`.
See the [Cargo configuration reference](https://doc.rust-lang.org/cargo/reference/config.html#alias).

See [0.2.8](../0.2.8/README.md) for other commands and settings.

Generate with \`node scripts/build-rust-version-metadata.mjs\` and validate with
\`npm test -- --shield /absolute/path/to/shield scripts/rust-version-metadata.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {pack, commands} = await rustVersionMetadataRelease();
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(commands, null, 2) + '\n');
  await writeFile(new URL(metadataCasesFile, destination), JSON.stringify(rustVersionMetadataCases, null, 2) + '\n');
  await writeFile(new URL(environmentCasesFile, destination), JSON.stringify(rustCommandEnvironmentCases(false, true), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
