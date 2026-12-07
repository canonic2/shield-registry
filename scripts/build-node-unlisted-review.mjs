// Node 0.6.11: unlisted package-manager commands such as `yarn dedupe pg` were
// denied with Baseline installed, instead of asked (issue #66).
//
// The Node pack's review rules for unlisted npm, pnpm, Yarn and Corepack
// commands are fallbacks. Fallbacks yield only to regular rules, so Baseline's
// own fallback refusals (`shared-review-npm` and the catch-all
// `unclassified-argv`) matched at the same rank and Deny won the tie.
//
// Each of those fallbacks gains a regular twin with the same conditions and Ask
// decision. A regular rule outranks every other pack's fallback, so the pack
// that owns the executable now decides. The twins accept any arguments, which
// is the lowest specificity, so the pack's specific rules still decide the
// forms they cover, and a Deny from this or another pack still wins.
//
// A grammar that excluded the directory options (`npm --prefix`, `pnpm --dir`,
// `pnpm -C`, `yarn --cwd`) ranks with the specific rules and would override
// them. So the twins also decide those forms as written: Shield no longer
// retries them without the option. With Baseline they were denied; now they
// ask. Without Baseline, a form such as
// `yarn --cwd DIR install` asks where 0.6.10 allowed it after the retry.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { nodeUnlistedReviewCases } from './node-unlisted-review-cases.mjs';

export const version = '0.6.11';
export const previous = new URL('../packs/canonic/node/0.6.10/', import.meta.url);
export const candidate = new URL(`../packs/canonic/node/${version}/`, import.meta.url);
export const fallbacks = ['npm-unlisted', 'manager-unlisted', 'corepack-npm-npm-unlisted', 'corepack-pnpm-manager-unlisted'];
export const reviewId = fallback => `${fallback}-review`;
export const reviewIds = fallbacks.map(reviewId);

export async function nodeUnlistedReviewPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of fallbacks) {
    const index = pack.rules.findIndex(rule => rule.id === id);
    if (pack.rules[index]?.fallback !== true) throw Error(`${id} is not a fallback`);
    const {fallback: _, ...twin} = structuredClone(pack.rules[index]);
    pack.rules.splice(index + 1, 0, {...twin, id: reviewId(id)});
  }
  return pack;
}

export async function nodeUnlistedReviewInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of inventory.commands) for (const id of fallbacks) {
    const at = command.rule_ids.indexOf(id);
    if (at >= 0) command.rule_ids.splice(at + 1, 0, reviewId(id));
  }
  return inventory;
}

const guide = `# Node permissions ${version}

Package-manager commands this pack doesn't list now ask, as the pack intends,
when Baseline is also installed. Before, Baseline's fallback refusals tied with
the pack's fallback review rules, and Deny won the tie.

\`\`\`sh
yarn dedupe pg
pnpm dedupe
npm dedupe
corepack pnpm dedupe
\`\`\`

Each review rule for unlisted npm, pnpm, Yarn and Corepack commands has a
regular twin with the same Ask decision, so it outranks other packs' fallbacks.
The twins accept any arguments, the lowest rank, so the pack's specific rules
still decide the forms they cover, and a Deny from this or another pack still
wins.

The twins also decide commands with a directory option (\`npm --prefix\`,
\`pnpm --dir\`, \`pnpm -C\`, \`yarn --cwd\`) as written, so Shield no longer
retries them without the option. With Baseline those were denied and now ask.
Without Baseline, a form such as \`yarn --cwd packages/example install\` now
asks where [0.6.10](../0.6.10/README.md) allowed it; run it from that folder
instead.

Other decisions follow [0.6.10](../0.6.10/README.md).

Generate with \`node scripts/build-node-unlisted-review.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/node-unlisted-review.test.mjs\`.
`;

// The retained fixtures whose expectation changes: `yarn --cwd node --version`
// was allowed after Shield's retry as `yarn --version` from `node`. The twin now
// decides it as written, so it asks in every profile.
export const changedFixtures = {file: 'cases.json', prefix: 'yarn-cwd-node-yarn-version-', expected: 'ask'};

export async function retainedFixture(name) {
  const text = await readFile(new URL(name, previous), 'utf8');
  if (name !== changedFixtures.file) return text;
  const fixture = JSON.parse(text);
  const changed = fixture.cases.filter(row => row.name.startsWith(changedFixtures.prefix));
  if (changed.length !== 3) throw Error(`expected 3 ${changedFixtures.prefix} fixtures, found ${changed.length}`);
  for (const row of changed) row.expected = changedFixtures.expected;
  return JSON.stringify(fixture, null, 2) + '\n';
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(candidate, {recursive: true});
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const name of retained) await writeFile(new URL(name, candidate), await retainedFixture(name));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await nodeUnlistedReviewPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await nodeUnlistedReviewInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(nodeUnlistedReviewCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}
