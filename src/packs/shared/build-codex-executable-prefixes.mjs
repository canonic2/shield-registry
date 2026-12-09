import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from './build-selector-compaction.mjs';

export const capability = 'codex-executable-prefixes-v1';
// Shield 0.81.0 first accepts `~/` executable prefixes, under this capability.
export const homeCapability = 'codex-home-executable-prefixes-v1';
const isHomePath = executable => executable.startsWith('~/');
export const successors = {
  // 0.21.16 adds `env`: Shield decides `env NAME=value COMMAND` on the command it
  // launches, so Codex hands those requests to Shield instead of prompting.
  baseline: {previous: '0.21.15', version: '0.21.16', executables: ['curl', 'env', 'shield']},
  // 0.2.3 adds `aws`: Codex still asked for AWS CLI commands Shield allows,
  // such as `aws cloudformation describe-stack-resources --profile NAME`. The
  // executable prefix hands every AWS CLI invocation, including leading
  // options, to Shield; it omits the narrower 0.2.2 service prefixes.
  aws: {previous: '0.2.2', version: '0.2.3', executables: ['aws']},
  gate: {previous: '0.2.19', version: '0.2.20', executables: ['gate']},
  // 0.2.12 adds `cargo` and rustup's default `~/.cargo/bin/cargo`, which the
  // pack already discovers. Shield publishes the `~` path both as written and
  // as the account's absolute path, the two spellings Codex may see.
  rust: {previous: '0.2.11', version: '0.2.12', executables: ['cargo', '~/.cargo/bin/cargo']},
  git: {previous: '0.13.5', version: '0.13.6', executables: ['git']},
  github: {previous: '0.11.24', version: '0.11.25', executables: ['gh']},
  hub: {previous: '0.1.26', version: '0.1.27', executables: ['hub']},
};

export function addCodexExecutablePrefixes(pack, executables) {
  const home = executables.some(isHomePath);
  pack.engines.shield = home ? '>=0.81.0, <1.0.0' : '>=0.79.0, <1.0.0';
  for (const needed of home ? [capability, homeCapability] : [capability]) {
    if (!pack.capabilities.includes(needed)) pack.capabilities.push(needed);
  }
  pack.codex_executable_prefixes = executables.map(executable => [executable]);
  pack.capabilities.sort();
  return pack;
}

export function executablePrefixGuide(executables) {
  const patterns = executables.map(executable => '`' + JSON.stringify([executable]) + '`').join(', ');
  const home = executables.some(isHomePath)
    ? ` It writes each \`~/\` path both as written and as the account's absolute
path, so Codex matches either spelling.` : '';
  return `Shield publishes the Codex executable prefixes ${patterns} when it
publishes native rules for this pack in an explicit-policy project.${home} The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.`;
}

export async function buildCodexExecutablePack(name) {
  if (!Object.hasOwn(successors, name)) throw new Error(`Unknown executable-prefix pack: ${name}`);
  const {previous, version, executables} = successors[name];
  const source = packDirectory(name, previous);
  const output = packDirectory(name, version);
  const pack = JSON.parse(await readFile(new URL('pack.yml', source)));
  pack.version = version;
  addCodexExecutablePrefixes(pack, executables);
  const companions = ['LICENSE', ...await caseFileNames(source)];
  if (pack.capabilities.includes('argument-rules-v1')) companions.push('commands.json');
  await mkdir(output, {recursive: true});
  await Promise.all([
    ...companions.map(file => copyFile(new URL(file, source), new URL(file, output))),
    writeFile(new URL('pack.yml', output), JSON.stringify(pack) + '\n'),
    writeFile(new URL('README.md', output), `# ${pack.id} ${version}

${executablePrefixGuide(executables)}

Requires Shield with ${executables.some(isHomePath)
    ? `\`${capability}\` and \`${homeCapability}\` (0.81.0 or later)` : `\`${capability}\``}. See the
[previous guide](../${previous}/README.md) for command and tool policy.

Regenerate with \`npm run build:pack -- ${name}\`.
`),
  ]);
}

if (isMain(import.meta.url)) await buildCodexExecutablePack(process.argv[2]);
