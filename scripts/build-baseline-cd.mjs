// Baseline 0.21.5: extends the published 0.21.4 with `cd` into approved
// writable folders, without rewriting historical artifacts.
import {readFile, writeFile, copyFile, mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {cdCases} from './baseline-cd-cases.mjs';

export const version = '0.21.5';
export const previous = new URL('../packs/canonic/baseline/0.21.4/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
// Published fixtures are carried over byte for byte.
export const retained = ['LICENSE', 'cases.json', 'cases-2.json', 'cases-3.json', 'cases-4.json'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// `cd` changes only the shell's working folder, and Shield checks every later
// command from the folder it selects, so a folder agents may already write to
// needs no review. Shield requires write access for an outside working folder,
// so the target uses the write roots. Any other target, a bare `cd` (HOME) or
// `cd -` (the previous folder) asks, naming why.
export const cdExecutables = ['cd', '/usr/bin/cd'];
export function addChangeDirectory(pack) {
  const tee = pack.rules.find(rule => rule.id === 'write-tee');
  if (!tee) throw new Error('Missing Baseline rule write-tee');
  const grammar = {kind: 'options', prefix: [], flags: ['-L', '-P', '-e'], values: [],
    operands: {match: {regex: '^[^-].*$'}, min: 1, max: 1}};
  // The write target's `.+` match leaves out a root itself, which a write needs
  // and a change of folder does not.
  const {match: _, ...path} = structuredClone(tee.requirements.targets.all);
  const rule = {
    id: 'navigate-cd', decision: 'allow',
    reason: 'Change the shell working folder to an approved writable folder; later commands are checked from there.',
    conditions: {domain: 'argv', executable: {one_of: cdExecutables}, arguments: {kind: 'any'}},
    requirements: {cwd: {within: {root: 'write'}}, argument_paths: {grammar, operands: {path}}},
    on_unmet: {decision: 'ask',
      message: 'Change to one named folder inside the project or another approved writable folder, or approve this change of folder.'},
  };
  const at = pack.rules.findIndex(entry => entry.id === 'write-tee');
  pack.rules.splice(at, 0, rule);
  return pack;
}

export async function cdRelease() {
  const pack = addChangeDirectory(await read('pack.yml'));
  pack.version = version;
  const commands = await read('commands.json');
  for (const name of cdExecutables.filter(name => !name.includes('/'))) {
    const entry = commands.commands.find(row => row.name === name);
    if (entry) {
      entry.rule_ids.push('navigate-cd');
      entry.source_rule_ids.push('navigate-cd');
    } else commands.commands.push({name, rule_ids: ['navigate-cd'], source_rule_ids: ['navigate-cd']});
  }
  return {'pack.yml': pack, 'cases-5.json': {schema_version: 1, cases: cdCases()}, 'commands.json': commands};
}

export const guide = `# Baseline permissions ${version}

All profiles allow \`cd\` into one named folder inside the project or another
approved writable folder, for example \`cd packages/acme\` or
\`cd /path/to/acme/packages/acme\`. \`cd\` changes only the shell's working
folder, and Shield checks every later command from the folder it selects.
\`-L\`, \`-P\` and \`-e\` need no review. The current folder must be an
approved writable folder too.

A folder outside the approved writable folders asks, because later commands
would run from there. A bare \`cd\`, which goes to the home folder, \`cd -\`,
which returns to the previous folder, a folder named with \`..\`, which \`cd\`
resolves differently with \`-L\` and \`-P\`, and two or more folder operands ask
too. Name the folder by its path instead, such as \`cd /path/to/acme\`.

This release requires Shield 0.66.0 or later.

Other rules and requirements match [Baseline 0.21.4](../0.21.4/README.md).

Generate with \`node scripts/build-baseline-cd.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-cd.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of retained) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const [name, document] of Object.entries(await cdRelease()))
    await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
