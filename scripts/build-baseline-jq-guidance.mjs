// Baseline 0.21.8 updates reader guidance and preserves the signed base release.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {jqGuidanceCases} from './baseline-jq-guidance-cases.mjs';
import {findNewerCases} from './baseline-find-newer-cases.mjs';

export const version = '0.21.8';
export const previous = new URL('../packs/canonic/baseline/0.21.7/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
export const retained = ['LICENSE', 'cases.json', 'cases-2.json', 'cases-3.json',
  'cases-4.json', 'cases-5.json', 'cases-6.json', 'cases-7.json'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export async function jqGuidanceRelease() {
  const pack = await read('pack.yml');
  pack.version = version;
  const shared = pack.rules.find(rule => rule.id === 'shared-review-rg');
  const jq = pack.rules.find(rule => rule.id === 'read-jq').conditions.executable;
  shared.conditions.executable.one_of =
    shared.conditions.executable.one_of.filter(name => !jq.one_of.includes(name));
  pack.rules.push({
    ...shared,
    id: 'review-jq',
    conditions: {...shared.conditions, executable: jq},
    reason: 'The Baseline pack could not establish this jq invocation’s effects.',
    guidance: {message: 'Use a supported inline jq filter and explicit approved inputs. jq writes results to stdout. Use checked shell redirection for an output file.'},
  });
  const find = pack.rules.find(rule => rule.id === 'read-find');
  find.on_unmet.alternatives.push(
    'Shield must model reference-file reads before it can allow -newer, -anewer, -cnewer or file-based -newerXY. Use -mtime for a comparison relative to the current time.');

  const inventory = await read('commands.json');
  const versionRule = {
    id: 'claude-version',
    conditions: {domain: 'argv', executable: 'claude',
      arguments: {kind: 'exact', values: ['--version']}},
    decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
    reason: 'Print the Claude Code version.',
  };
  pack.rules.push(versionRule);
  inventory.commands.push({name: 'claude', rule_ids: [versionRule.id]});
  const claudeCases = ['loose', 'recommended', 'strict'].map(profile => ({
    name: `claude-version-${profile}`, profile, argv: ['claude', '--version'], expected: 'allow',
  }));
  const command = inventory.commands.find(command => command.name === 'jq');
  command.rule_ids = command.rule_ids.map(id => id === shared.id ? 'review-jq' : id);
  return {'pack.yml': pack, 'commands.json': inventory,
    'cases-8.json': {schema_version: 1, cases: [...jqGuidanceCases(), ...findNewerCases(), ...claudeCases]}};
}

export const guide = `# Baseline permissions ${version}

The exact command \`claude --version\` is allowed in every profile.

Unsupported jq forms report jq-specific guidance in all profiles. Upstream jq
writes to stdout. To save results, use shell redirection with an approved
output path, for example \`jq -c 'del(.a)' full.json > baseline.json\`.
Strict asks before writing the output.

When Shield cannot check the reference file for find's \`-newer\`, \`-anewer\`,
\`-cnewer\` or file-based \`-newerXY\`, Baseline denies the invocation. The
refusal names these primaries and suggests \`-mtime\` for age-based filtering.

See [Baseline 0.21.7](../0.21.7/README.md) for the preceding release.

Generate with \`node scripts/build-baseline-jq-guidance.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-jq-guidance.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of retained) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const [name, document] of Object.entries(await jqGuidanceRelease()))
    await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
