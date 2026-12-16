// Gate 0.2.24: decide Gate 0.41.0's leading `-C <folder>` like `--project`.
//
// Gate rewrites a first argument `-C` to `--project`. Without it in the
// leading grammars, `gate -C /outside rebase` matched no operation rule and
// fell to the catch-all, so its folder was never checked.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {gateShortProjectCases} from './short-project-cases.mjs';

export const version = '0.2.24';
export const previous = packDirectory('gate', '0.2.23');
export const directory = packDirectory('gate', version);

const short = '-C';

// Every argv grammar that reads `--project` before the operation also reads `-C` there.
function addLeading(node) {
  if (Array.isArray(node)) return node.forEach(addLeading);
  if (!node || typeof node !== 'object') return;
  const values = node.leading?.values;
  if (values?.includes('--project') && !values.includes(short))
    values.splice(values.indexOf('--project') + 1, 0, short);
  Object.values(node).forEach(addLeading);
}

export async function gateShortProjectPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  addLeading(pack.rules);
  addLeading(pack.preconditions);
  const twins = [];
  for (const entry of pack.preconditions) {
    if (entry.conditions.domain !== 'argv') continue;
    const paths = entry.requires_any.find(branch => branch.argument_paths?.options?.['--project'])?.argument_paths;
    if (!paths) continue;
    paths.options[short] = structuredClone(paths.options['--project']);
    const args = entry.conditions.arguments;
    // A folder selector is either form; a check that needs `--project` gets a `-C` twin.
    if (args.require_any?.includes('--project')) args.require_any.push(short);
    if (args.require_all?.includes('--project')) {
      const twin = structuredClone(entry);
      twin.id = `${entry.id}-short`;
      twin.conditions.arguments.require_all = args.require_all.map(name => name === '--project' ? short : name);
      twins.push([entry, twin]);
    }
  }
  for (const [entry, twin] of twins) pack.preconditions.splice(pack.preconditions.indexOf(entry) + 1, 0, twin);
  return pack;
}

const guide = `# canonic/gate ${version}

Reviewed against Gate 0.41.0. Requires Shield \`>=0.82.0, <1.0.0\`.

## Select a project with \`-C\`

Gate 0.41.0 accepts \`gate -C <folder>\` as the first argument, a shorthand for
\`--project <folder>\`. Shield decides both forms the same way:

\`\`\`text
gate -C . status                    # inside the project: the operation's own decision
gate -C /work/other rebase main     # outside the approved roots: asks
\`\`\`

A folder outside the approved read roots, or a protected folder such as
\`.ssh\`, asks. A force push to another folder is denied in Strict.

After the operation, \`-C\` keeps its Gate meaning: \`gate commit -C HEAD\`
reuses a commit message and \`gate switch -C feature main\` force-creates a branch.

Other decisions follow [0.2.23](../0.2.23/README.md), including the retained
compatibility names.

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-short-project.test.mjs\`.
`;

export async function build() {
  const fixtures = await caseFileNames(previous);
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await gateShortProjectPack()) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, directory), JSON.stringify(gateShortProjectCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
