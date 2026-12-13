// Gate 0.2.23: inspect the main checkout from one of its Hub workspaces (#50).
//
// The main checkout lies outside a workspace's read roots, so a status or
// preview of it asked even though Shield can verify the relationship. Tools
// that only report metadata accept it, and the pack declares the acceptance
// Shield applies to `rebase` and fast-forward-only `merge`.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {gateMainCheckoutCases} from './main-checkout-cases.mjs';

export const version = '0.2.23';
export const previous = packDirectory('gate', '0.2.22');
export const directory = packDirectory('gate', version);

// `diff`, `check` and `explain` can return file contents or policy text, which
// the workspace's own read roots decide.
export const metadataTools = ['status', 'branch_list', 'session_status', 'worktree_list', 'worktree_status',
  'branch_fast_forward_preview', 'merge_preview', 'rebase_preview'];
const accept = 'verified_main_checkout';

export async function gateMainCheckoutPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.capabilities = [...pack.capabilities, 'field-path-main-checkout-v1'].sort();
  for (const rule of pack.rules) {
    if (rule.conditions.domain !== 'mcp' || !metadataTools.includes(rule.conditions.tool)) continue;
    const project = rule.requirements?.field_paths?.['/project'];
    if (project) project.accept = accept;
  }
  const scope = pack.preconditions.find(entry => entry.id === 'mcp-project');
  const [{field_paths: {'/project': project}}] = scope.requires_any;
  const main = {field_paths: {'/project': {...project, accept}}};
  scope.requires_any.push({tool: {one_of: [...metadataTools, 'rebase']}, ...main},
    {tool: 'merge', fields: {'/ff_only': {exact: true}}, ...main});
  return pack;
}

const guide = `# canonic/gate ${version}

Reviewed against Gate 0.39.0. Requires Shield \`>=0.82.0, <1.0.0\`.

## Inspect the main checkout from a workspace

An agent working in a Hub workspace can inspect the main checkout that the
workspace belongs to without an approval:

\`\`\`text
status({ project: "/work/acme", repo: "acme" })
branch_fast_forward_preview({ project: "/work/acme", repo: "acme", branch: "main", revision: "feature" })
\`\`\`

This applies to ${metadataTools.slice(0, -1).map(name => `\`${name}\``).join(', ')}
and \`${metadataTools.at(-1)}\`. They report repository metadata and leave refs,
the index and working files unchanged.

Shield checks Hub's workspace record and the live checkout. Name the main
checkout by its absolute path, without a symlink or \`..\`. Any other folder
outside the approved roots asks, and so does a main checkout Shield can't verify.

\`rebase\` and \`merge\` with \`ff_only: true\` can also target the verified main
checkout and keep their own decision: Allow in Loose and Recommended, Ask in
Strict. A preview gives no permission to run the change. Other tools ask when
they target it, including \`diff\`, which can return file contents.

Other decisions follow [0.2.22](../0.2.22/README.md), including the retained
compatibility names.

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-main-checkout.test.mjs\`.
`;

export async function build() {
  const fixtures = await caseFileNames(previous);
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await gateMainCheckoutPack()) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, directory), JSON.stringify(gateMainCheckoutCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
