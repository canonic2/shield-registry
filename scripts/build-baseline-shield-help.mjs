import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {caseFileNames} from './fixture-files.mjs';
import {shieldHelpCases} from './baseline-shield-help-cases.mjs';

export const previous = new URL('../packs/canonic/baseline/0.21.10/', import.meta.url);
export const destination = new URL('../packs/canonic/baseline/0.21.11/', import.meta.url);

export async function baselineShieldHelpPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.21.11';
  const rule = pack.rules.find(rule => rule.id === 'shield-help');
  const grammar = rule.conditions.arguments;
  grammar.values[0].match = {regex: '[^-\\x00\\r\\n][^\\x00\\r\\n]*'};
  const path = {within: {root: 'read'}, exclude: [
    '.git', '.shield', '.config/shield', '.codex', '.claude', '.agents', '.aws', '.ssh',
  ].map(path => ({root: 'project', path}))};
  rule.requirements = {argument_paths: {grammar, options: {'--project': {path}}}};
  rule.on_unmet = {decision: 'deny', message: 'Use Shield help without a project selector or select an approved readable project path outside protected state.'};
  rule.reason = 'Print Shield command help without opening project policy. A supplied project path must be approved for reads.';
  return pack;
}

export const guide = `# Baseline permissions 0.21.11

Shield help-only requests can use \`--project PATH\` when the path is inside
an approved readable root and outside protected project state. Help without a
project selector still works. Shield administrative commands retain their
existing operator boundaries.

See [Baseline 0.21.10](../0.21.10/README.md) for the preceding release.

Generate with \`node scripts/build-baseline-shield-help.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/baseline-shield-help.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const fixtures = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...fixtures]) {
    await copyFile(new URL(file, previous), new URL(file, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await baselineShieldHelpPack()) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, destination), JSON.stringify(shieldHelpCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
