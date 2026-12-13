// Git 0.13.7: `git diff --no-index --check` reports whitespace errors in the
// named files and writes nothing, like the `--stat` comparison the pack already
// allows (issue #71). Comparing with /dev/null checks a whole new file, which
// plain `git diff --check` skips while the file is untracked.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {noIndexCheckCases} from './no-index-check-cases.mjs';

export const version = '0.13.7';
export const previous = packDirectory('git', '0.13.6');
export const candidate = packDirectory('git', version);
export const message = 'For a no-index comparison, use --check or --stat --no-ext-diff --no-textconv with two approved files. To check a new file, use git diff --no-index --check /dev/null FILE.';

const branches = stat => {
  const {grammar, operands} = stat.argument_paths;
  const flags = ['--no-ext-diff', '--no-textconv'];
  const compare = (prefix, required, count) => ({argument_paths: {operands, grammar: {...grammar, prefix: ['diff', ...prefix],
    flags: [...required, ...flags], require_all: required, operands: {...grammar.operands, min: count, max: count}}}});
  // /dev/null is outside every approved root, so it's part of the literal form
  // and the remaining file keeps the usual path check.
  const orders = [['--no-index', '--check'], ['--check', '--no-index']];
  return [stat, {argument_paths: {operands, grammar: {...grammar, flags: ['--no-index', '--check', ...flags],
    require_all: ['--no-index', '--check']}}},
  ...orders.flatMap(order => [[...order, '/dev/null'], [...order, '--', '/dev/null']]).map(prefix => compare(prefix, [], 1))];
};

export async function gitNoIndexCheckPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const gates = pack.preconditions.filter(gate => /^no-index-stat-files-\d+$/.test(gate.id));
  if (gates.length !== 15) throw Error(`Expected 15 no-index gates, found ${gates.length}`);
  for (const gate of gates) {
    if (gate.requires_any.length !== 1) throw Error(`${gate.id} changed`);
    gate.requires_any = branches(gate.requires_any[0]);
    gate.on_unmet.message = message;
  }
  return pack;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Git permissions ${version}

Loose and Recommended allow a whitespace check of approved files with
\`git diff --no-index --check\`. Use \`/dev/null\` as the first file to check a
new file that Git doesn't track yet:

\`\`\`sh
git diff --no-index --check /dev/null src/new_file.rs
git diff --no-index --check old/config.yml new/config.yml
\`\`\`

Both files must be regular files in approved folders and outside protected
paths such as \`.git\`, \`.env\` and \`.ssh\`. Folders, \`--output\`,
\`--ext-diff\`, \`--textconv\` and other no-index forms still ask. Strict asks
for every no-index comparison.

Other decisions follow [0.13.6](../0.13.6/README.md).

Generate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-no-index-check.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await gitNoIndexCheckPack()) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(noIndexCheckCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
