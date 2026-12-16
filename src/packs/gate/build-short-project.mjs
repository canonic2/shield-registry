// Gate 0.2.24: decide Gate 0.41.0's leading `-C <folder>` like `--project`,
// and allow discarding or removing local work inside the writable project
// (local-changes.mjs). Its fixtures also pin 0.41.0's rebase `--autostash`,
// which the existing rebase rules already decide.
//
// Gate rewrites a first argument `-C` to `--project`. Without it in the
// leading grammars, `gate -C /outside rebase` matched no operation rule and
// fell to the catch-all, so its folder was never checked.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {withLocalChanges} from './local-change-cases.mjs';
import {allowLocalChanges} from './local-changes.mjs';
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
  return allowLocalChanges(await gateShortProjectOnly());
}

// 0.2.23 with only the leading `-C` selector added.
export async function gateShortProjectOnly() {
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

## Rebase with \`--autostash\`

Gate 0.41.0 adds \`gate rebase --autostash\` and the MCP \`rebase\` tool's
\`autostash\` argument. Git stashes tracked changes in the project being rebased
and restores them when the rebase ends, so the request decides as the rebase
does: allowed in Loose and Recommended, reviewed in Strict, allowed as a dry run
or \`rebase_preview\`, and asked when the project is outside the approved roots.

## Discard and remove local work

Operations whose only risk is losing local work in the project are allowed in
Loose and Recommended when the project is inside the approved writable roots:

\`\`\`text
gate discard --all --untracked               # discard staged and working changes
gate rm src/old.js                           # remove tracked files
gate add --force build                       # stage ignored files
gate branch remove --force old               # delete an unmerged branch
gate session remove s1 --confirm <digest>    # remove an isolated session
gate worktree remove .gate/worktrees/feature -f --confirm <digest>
\`\`\`

The MCP \`discard\`, \`add\` with \`force\`, \`branch_remove\` with \`force\`,
\`session_remove\` and \`worktree_remove\` with \`discard_changes\` or
\`remove_branch\` decide the same way. \`-f\` and \`--force\` on
\`worktree remove\` are aliases of \`--discard-changes\` and decide as it does.

They keep their earlier review when the working folder, \`--project\`, \`-C\`,
the worktree folder or the MCP \`project\` is outside the writable roots, in a
protected folder such as \`.ssh\`, or, for MCP, not an absolute path. A worktree
beside the project, such as \`../acme-feature\`, is outside it. Strict keeps
its decisions. Remote URL changes and removals, leased pushes to other
projects, agent setup and \`gate mcp serve\` keep their review.

Other decisions follow [0.2.23](../0.2.23/README.md), including the retained
compatibility names.

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-short-project.test.mjs\`.
`;

export async function build() {
  const fixtures = await caseFileNames(previous);
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json'])
    await copyFile(new URL(file, previous), new URL(file, directory));
  for (const file of fixtures) {
    const document = withLocalChanges(JSON.parse(await readFile(new URL(file, previous))));
    await writeFile(new URL(file, directory), JSON.stringify(document, null, 2) + '\n');
  }
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await gateShortProjectPack()) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, directory), JSON.stringify(gateShortProjectCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
