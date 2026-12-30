// Issue #150. A file list selects names relative to the source tree. Check
// the whole trees it can address as well as the file containing the names.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {readable, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases, nowAllowed} from './local-list-cases.mjs';

export const previous = packDirectory('ssh', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('ssh', version);
const dry = ['-n', '--dry-run'];
const list = '--files-from';
const preview = 'rsync-local-preview';
const selected = 'rsync-local-list';

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const local = findEntry(pack.rules, 'rsync-local');
  const {executable, arguments: grammar} = local.conditions;
  const check = {...grammar, require_any: dry};
  const files = {...grammar, require_all: [list], operands: {...grammar.operands, max: 2},
    values: [...grammar.values, {name: list, match: grammar.operands.match, repeat: 'forbid'}]};

  // Keep ordinary copies on their existing write check. Dry runs need only
  // read access, including when -n occurs in a short option cluster.
  local.conditions.arguments = {...grammar, forbid: dry};
  pack.rules.push({
    id: preview, decision: 'allow', reason: 'Preview a local copy.',
    conditions: {domain: 'argv', executable, arguments: check},
    requirements: {argument_paths: {grammar: check, operands: readable}},
    on_unmet: local.on_unmet,
  }, {
    id: selected, decision: 'allow', reason: 'Select files from a local source with a local list.',
    conditions: {domain: 'argv', executable, arguments: files},
    requirements: {argument_paths: {grammar: files, options: {[list]: readable}, operands: {...readable, recursive: true}}},
    on_unmet: {decision: 'ask', message: 'Use a readable local file list and approved folders without protected files.'},
  });
  // The list grammar has exactly one source and one destination. Test the
  // destination separately so a read-only source can be copied.
  pack.preconditions.push({
    id: 'rsync-list-destination', conditions: {domain: 'argv', executable, arguments: files},
    requires_any: [
      {arguments: {...files, require_any: dry}},
      {argument_paths: {grammar: files, operand_indices: [1], operands: {...writable, recursive: true}}},
    ],
    on_unmet: {decision: 'ask', message: 'Copy into an approved write folder or preview the changes with --dry-run.'},
  });
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(command => command.name === 'rsync').rule_ids.push(preview, selected);
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = `# SSH permissions ${version}

Preview or copy selected files between two local folders with a local list:

\`\`\`sh
rsync -anc --itemize-changes --files-from=files.txt source/ destination/
rsync -ac --files-from files.txt source/ destination/
\`\`\`

Shield checks the list file and both trees. The list names files relative to
the source. Use folders below the project root to avoid including protected
files. Local dry runs (\`-n\` or \`--dry-run\`) need only read access. An actual
copy needs write access to the destination.

Remote lists and transfers with a list, shell helpers, deletion and options
that follow links still ask. Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- ssh\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/ssh/ssh-local-lists.test.mjs\`.
`;

if (isMain(import.meta.url))
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide});
