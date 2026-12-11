// Check the project folder Testrun setup writes agent configuration into.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {setupCases} from './setup-cases.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';

export const previous = packDirectory('testrun', '0.2.21');
export const version = '0.2.22';
export const directory = packDirectory('testrun', version);

// Each Testrun spelling and the prefix its host-file rules carry.
const executables = [['cli-testrun', ''], ['local-cli-testrun', 'local-'], ['home-cli-testrun', 'home-']];
const allow = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const grammar = prefix => ({
  kind: 'options', prefix, leading: {flags: ['--json'], values: ['--target'], interleaved: true},
  flags: ['--json', '--remove', '--reset-tool-permissions', '--tool-permissions', '--dry-run', '--yes'],
  values: ['--target', '--agent', '--scope', '--project'], operands: true, unknown_options: 'skip',
});
// A dry run only reads the folder; any other setup run writes into it.
const modes = [
  ['paths', 'write', {forbid: ['--dry-run']}],
  ['preview-paths', 'read', {require_any: ['--dry-run']}],
];
const commands = [['setup', ['setup']], ['mcp-setup', ['mcp', 'setup']]];

export function setupRules(executable, prefix) {
  return commands.flatMap(([name, words]) => modes.map(([mode, root, select]) => ({
    id: `${prefix}cli-${name}-${mode}`,
    conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {...grammar(words), ...select}},
    decision: allow,
    requirements: {argument_paths: {grammar: grammar(words), options: {'--project': {path: {within: {root}}}}}},
    on_unmet: {decision: 'ask', message: `Name a project folder inside the approved ${root} roots.`},
    reason: root === 'write'
      ? 'Testrun setup writes agent configuration into this project folder; keep it inside the approved write roots.'
      : 'A setup dry run reads this project folder; keep it inside the approved read roots.',
  })));
}

export async function setupProjectPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const [id, prefix] of executables.toReversed()) {
    const index = pack.rules.findIndex(rule => rule.id === id);
    pack.rules.splice(index + 1, 0, ...setupRules(pack.rules[index].conditions.executable, prefix));
  }
  return pack;
}

export const guide = `# canonic/testrun ${version}

Testrun 0.22 setup takes \`--project <PATH>\` on \`testrun setup\` and
\`testrun mcp setup\`. Setup writes the project's agent configuration into that
folder, so it must be inside the approved write roots; a \`--dry-run\` only reads
it and needs the approved read roots. A folder outside them asks in every
profile. Setup without \`--project\` uses the current project and stays Allow, as
does user-scope registration.

Everything else carries forward from [0.2.21](../0.2.21/README.md), including the
native Allow for every Testrun MCP tool.

${executablePrefixGuide(['testrun'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/setup-project.test.mjs\`.
`;

export async function build() {
  const previousCases = await caseFileNames(previous);
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...previousCases])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await setupProjectPack()) + '\n');
  await writeFile(new URL(`cases-${previousCases.length + 1}.json`, directory), JSON.stringify(setupCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url))
  await build();
