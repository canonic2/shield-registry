// Baseline 0.21.20: list through links with find without asking, run programs
// no pack covers outside Strict, and ask rather than deny unparsed forms of
// the tools Baseline knows.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {completeExecutablePrefixes} from '../shared/executable-prefix-coverage.mjs';
import {changedDecision, fallbackCases} from './fallback-cases.mjs';
import {findFollowLinkCases} from './find-follow-link-cases.mjs';

export const version = '0.21.20';
export const previous = packDirectory('baseline', '0.21.19');
export const directory = packDirectory('baseline', version);
// Shield 0.86.0 checks link-following find walks as listings.
export const shield = '>=0.86.0, <1.0.0';
// Link options list more names but read no contents, so they leave the action review.
export const linkTokens = ['-follow', {regex: '-[EPXdsx]*[HL][EHLPXdsx]*'}];

export async function baselineFindFollowLinksPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines = {...pack.engines, shield};
  const rule = pack.rules.find(candidate => candidate.id === 'review-find-actions');
  const linked = new Set(linkTokens.map(token => JSON.stringify(token)));
  rule.conditions.arguments.any_of = rule.conditions.arguments.any_of.filter(token => !linked.has(JSON.stringify(token)));
  rule.guidance.message = 'find actions run commands or delete or write files, so they need approval; listing and reading do not.';
  for (const fallback of pack.rules.filter(candidate => Object.hasOwn(fallbackDecisions, candidate.id)))
    fallback.decision = fallbackDecisions[fallback.id];
  const fallback = pack.rules.find(candidate => candidate.id === 'unclassified-argv');
  Object.assign(fallback, unclassified);
  // Fallbacks tie Deny, then Ask, then Allow, so these two keep their programs
  // out of the Allow above. Shield's operator commands stay refused.
  pack.rules.splice(pack.rules.indexOf(fallback) + 1, 0,
    {...structuredClone(fallback), id: 'shield-unlisted', decision: 'deny', reason: 'Shield operator commands need a person.',
      guidance: {message: 'Use Shield\'s MCP tools; operator commands need a person at a terminal.'},
      conditions: {domain: 'argv', executable: {regex: shieldName}, arguments: {kind: 'any'}}},
    {...structuredClone(fallback), id: 'review-unparsed-known', decision: 'ask', reason: 'Baseline could not establish this form\'s effects.',
      guidance: {message: 'Use a supported form of this command, or add a scoped project rule.'},
      conditions: {domain: 'argv', executable: {one_of: knownPrograms(pack)}, arguments: {kind: 'any'}}});
  // The review names the interpreters, so Codex hands them to Shield like
  // Baseline's other declared executables. They still ask.
  return completeExecutablePrefixes(pack, JSON.parse(await readFile(new URL('commands.json', previous))));
}

// Any program named like Shield, including a copy such as ./shield or shield-local.
// Shield matches the whole executable string.
export const shieldName = '^(?:.*[\\\\/])?shield[^\\\\/]*$';

// Shells and interpreters Baseline has no rules for run inline code, so an
// unknown one asks like a known tool's unparsed form.
export const interpreters = ['csh', 'dash', 'fish', 'ksh', 'mksh', 'osascript', 'perl', 'pwsh', 'ruby', 'tcsh'];

// Programs Baseline's rules name without a fallback that takes any arguments,
// plus the interpreters above: an unparsed form asks instead of running as an
// unknown program.
export function knownPrograms(pack) {
  const names = selector => typeof selector === 'string' ? [selector] : selector?.one_of ?? [];
  const argv = pack.rules.filter(rule => rule.conditions.domain === 'argv' && rule.id !== 'unclassified-argv');
  // A fallback that accepts only some arguments leaves the program's other forms open.
  const handled = new Set([...argv.filter(rule => rule.fallback && rule.conditions.arguments?.kind === 'any')
    .flatMap(rule => names(rule.conditions.executable)),
  ...pack.rules.find(rule => rule.id === 'unclassified-argv').conditions.executable.not.one_of]);
  return [...new Set([...argv.flatMap(rule => names(rule.conditions.executable)), ...interpreters])]
    .filter(name => !handled.has(name)).sort();
}

// A missing rule is no evidence of harm: a program no pack covers runs outside
// Strict, and a form Baseline can't parse asks instead of being refused.
export const fallbackDecisions = {
  'unclassified-argv': {loose: 'allow', recommended: 'allow', strict: 'ask'},
  ...Object.fromEntries(['shared-unsupported-cat', 'shared-review-npm', 'shared-review-uv', 'review-make',
    'shared-review-docker', 'shared-review-chmod', 'review-awk', 'review-sed', 'shared-review-rg', 'review-sort',
    'review-uniq', 'review-cut', 'review-jq'].map(id => [id, 'ask'])),
};
const unclassified = {
  reason: 'No installed pack covers this program.',
  guidance: {message: 'Strict asks before running a program no installed pack covers. Select its permission pack or add a scoped project rule.'},
};

export async function retainedCases(name) {
  const source = await readFile(new URL(name, previous), 'utf8');
  const document = JSON.parse(source);
  let changed = false;
  for (const row of document.cases) {
    const decision = changedDecision(row);
    if (decision) [row.expected, changed] = [decision, true];
  }
  return changed ? JSON.stringify(document, null, 2) + '\n' : source;
}

export async function newCaseFile() {
  const previousFiles = await caseFileNames(previous);
  return `cases-${previousFiles.length + 1}.json`;
}

export async function build() {
  const pack = await baselineFindFollowLinksPack();
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json'])
    await copyFile(new URL(name, previous), new URL(name, directory));
  for (const name of await caseFileNames(previous))
    await writeFile(new URL(name, directory), await retainedCases(name));
  await writeFile(new URL(await newCaseFile(), directory),
    JSON.stringify({schema_version: 1, cases: [...findFollowLinkCases(), ...fallbackCases()]}, null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('README.md', directory), `# Baseline permissions ${version}

## Listing through links

\`find -L\`, \`find -H\` and \`find ... -follow\` list files the same way as a
plain \`find\`, without asking. Following a link prints more names but reads no
file contents, so these walks no longer count as find actions. For example,
this lists the keep-rule files that packages ship, including packages that a
package manager links into place:

\`\`\`sh
find node_modules -maxdepth 4 -name '*.pro' -follow
\`\`\`

Each start folder is still checked against the approved read folders and
credential exclusions. \`-exec\`, \`-execdir\`, \`-ok\`, \`-okdir\`, \`-delete\`,
\`-fls\` and \`-fprint\` still ask, and reference-file tests such as \`-newer\`
keep their decision.

## Programs no pack covers

A program that no installed pack covers runs in Loose and Recommended and asks
in Strict. Missing coverage is no reason to refuse, so this works:

\`\`\`sh
openssl x509 -inform der -noout -subject -in certificates/acme-ca.cer
\`\`\`

A form of a tool Baseline knows but can't parse asks instead of being refused,
and the prompt names the command and its targets. That covers unrecognized
options of \`sed\`, \`jq\`, \`tar\`, \`curl\`, \`rsync\`, \`sudo\` and the other tools
Baseline has rules for. So do shells and interpreters it has no rules for:
\`dash\`, \`ksh\`, \`fish\`, \`csh\`, \`tcsh\`, \`mksh\`, \`perl\`, \`ruby\`, \`pwsh\` and
\`osascript\`. Shield's operator commands, and programs named like Shield, are
still refused. Codex hands those shells and interpreters to Shield through
executable prefixes, like Baseline's other tools, and Shield still asks.

Requires Shield \`${shield}\`.
Other behavior follows [0.21.19](../0.21.19/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-follow-links.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build();
