// Git 0.15.2, issue #187. Allow `git diff --no-index` with summary-only flags
// (`--stat`, `--numstat`, `--name-only`) on two approved files or folders
// without requiring `--no-ext-diff --no-textconv`, since Git never invokes
// external diff drivers or textconv helpers for summary-only output.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('git', '0.15.1');
export const version = '0.15.2';
export const directory = packDirectory('git', version);

export const changedGates = Array.from({length: 15}, (_, index) => `no-index-stat-files-${index}`);
export const nowAllowed = ['no-index-folders-without-no-ext-diff-recommended'];

const summaryFlags = ['--stat', '--numstat', '--name-only'];
const noIndexMessage = 'For a no-index comparison, use --stat, --numstat, --name-only or --check on two approved files or folders, or add --no-ext-diff --no-textconv for a patch of two approved files. To check a new file, use git diff --no-index --check /dev/null FILE.';

function allowSummaryWithoutExtDiff(gate) {
  let updated = 0;
  for (const branch of gate.requires_any) {
    const grammar = branch.argument_paths?.grammar;
    if (grammar?.require_all?.includes('--stat') && grammar.require_all.includes('--no-ext-diff')) {
      grammar.flags = ['--no-index', ...summaryFlags, '--no-ext-diff', '--no-textconv'];
      grammar.require_all = ['--no-index'];
      grammar.require_any = [...summaryFlags];
      updated++;
    }
  }
  if (updated !== 2) throw Error(`${gate.id}: expected 2 --stat branches, updated ${updated}`);
  gate.on_unmet.message = noIndexMessage;
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of changedGates) allowSummaryWithoutExtDiff(findEntry(pack.preconditions, id));
  return pack;
}

const rows = bothForms([
  ['stat-folders', 'git diff --no-index --stat docs schemas', 'allow'],
  ['stat-folders-trailing', 'git diff --no-index --stat docs/ schemas/', 'allow'],
  ['numstat-folders', 'git diff --no-index --numstat docs schemas', 'allow'],
  ['name-only-folders', 'git diff --no-index --name-only docs schemas', 'allow'],
  ['stat-files', 'git diff --no-index --stat package.json release.json', 'allow'],
  ['numstat-files', 'git diff --no-index --numstat package.json release.json', 'allow'],
  ['name-only-files', 'git diff --no-index --name-only package.json release.json', 'allow'],
  ['stat-with-no-ext-diff', 'git diff --no-index --stat --no-ext-diff --no-textconv docs schemas', 'allow'],
  ['pager-stat-folders', 'git --no-pager diff --no-index --stat docs schemas', 'allow'],
  ['chdir-stat-folders', 'git -C docs diff --no-index --stat ../docs ../schemas', 'allow'],
  // Must keep asking:
  ['plain-patch-files', 'git diff --no-index package.json release.json', 'ask'],
  ['plain-patch-folders', 'git diff --no-index docs schemas', 'ask'],
  ['stat-with-patch', 'git diff --no-index --stat -p package.json release.json', 'ask'],
  ['stat-with-patch-folders', 'git diff --no-index --stat -p docs schemas', 'ask'],
  ['patch-with-stat', 'git diff --no-index --patch-with-stat package.json release.json', 'ask'],
  ['stat-ext-diff', 'git diff --no-index --stat --ext-diff docs schemas', 'ask'],
  ['stat-textconv', 'git diff --no-index --stat --textconv docs schemas', 'ask'],
  ['stat-output', 'git diff --no-index --stat --output=out.diff docs schemas', 'ask'],
  ['stat-outside', 'git diff --no-index --stat docs /outside/dir', 'ask'],
  ['stat-protected', 'git diff --no-index --stat docs .git', 'ask'],
]);

export const cases = {
  schema_version: 2,
  cases: rows.map(([name, request, expected]) => ({name: `no-index-summary-${name}`, ...request, expected})),
};

export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Git permissions ${version}

\`git diff --no-index\` with summary-only flags (\`--stat\`, \`--numstat\` or
\`--name-only\`) on two approved files or folders no longer requires
\`--no-ext-diff --no-textconv\`, because Git does not run external diff drivers
or textconv helpers for summary-only output:

\`\`\`sh
git diff --no-index --stat docs schemas
git diff --no-index --numstat package.json release.json
git diff --no-index --name-only docs schemas
\`\`\`

Full patches without \`--no-ext-diff --no-textconv\`, summary flags combined with
patch options such as \`-p\` or \`--patch-with-stat\`, explicit \`--ext-diff\` /
\`--textconv\` / \`--output\`, and paths outside approved read folders or inside
protected settings still ask.

Everything else follows [0.15.1](../0.15.1/README.md).

Regenerate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-no-index-summaries.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
