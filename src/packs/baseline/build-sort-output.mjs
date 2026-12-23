// Baseline 0.21.27: `sort -o FILE` in an approved write folder.
//
// 0.21.26 checked the input and output paths of `sort -o`, then asked anyway,
// so sorting into the session scratchpad asked every time (canonic issue
// #1062). The same write through a shell redirection was already allowed. With
// both checks met the command is now allowed. When a check isn't met the rule
// doesn't match, and `review-sort` asks.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {changedDecisions, sortOutputCases} from './sort-output-cases.mjs';

export const version = '0.21.27';
export const previous = packDirectory('baseline', '0.21.26');
export const directory = packDirectory('baseline', version);
// The ID stays, so a project's override of this rule keeps working.
export const ruleId = 'review-sort-output';

export async function sortOutputPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const rule = pack.rules.find(entry => entry.id === ruleId);
  if (rule?.decision !== 'ask') throw Error(`Baseline 0.21.26 has no ${ruleId} review`);
  rule.decision = 'allow';
  rule.reason = 'Sort approved files into a file in an approved write folder.';
  // A redirection into Shield's policy folder asks, so this output does too.
  for (const option of Object.values(rule.conditions.argument_paths.options))
    option.path.exclude = ['.git', '.shield'].map(path => ({root: 'write', path}));
  return pack;
}

/** The retained fixtures with the changed decisions, then the new cases. */
export async function caseFiles() {
  const seen = new Set();
  const documents = (await caseDocuments(previous)).map(document => ({...document, cases: document.cases.map(row => {
    if (!Object.hasOwn(changedDecisions, row.name)) return row;
    seen.add(row.name);
    return {...row, expected: changedDecisions[row.name]};
  })}));
  const missing = Object.keys(changedDecisions).filter(name => !seen.has(name));
  if (missing.length) throw Error(`Baseline has no fixture rows ${missing.join(', ')}`);
  return [...documents, sortOutputCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# Baseline permissions ${version}

\`sort\` can write its result to a file without asking, like a shell redirection.

| Request | 0.21.26 | ${version} |
| --- | --- | --- |
| \`sort -o OUTPUT INPUT\` or \`--output=OUTPUT\`, with \`INPUT\` in an approved read folder and \`OUTPUT\` in an approved write folder | Ask | Allow |
| The same with either file outside those folders, a credential folder as input, or \`.git\` or Shield's own files as output | Ask | Ask |
| \`-T\`, \`--compress-program\`, \`--files0-from\` or \`--random-source\` | Ask | Ask |

The project and the agent's temporary folders, including its session scratchpad,
are approved write folders. \`sed -n '/PATTERN/w OUTPUT' INPUT\` already follows
the same path checks and is unchanged.

Everything else follows [0.21.26](../0.21.26/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-sort-output.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await sortOutputPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
