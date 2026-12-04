// Baseline 0.21.7: extends the published 0.21.6 with web searches, without
// rewriting historical artifacts.
import {readFile, writeFile, copyFile, mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {webSearchCases} from './baseline-web-search-cases.mjs';

export const version = '0.21.7';
export const previous = new URL('../packs/canonic/baseline/0.21.6/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
// Published fixtures and the command inventory are carried over byte for byte,
// except the cases.json rows Shield 0.70.2 decides differently.
export const retained = ['LICENSE', 'commands.json', 'cases-2.json', 'cases-3.json', 'cases-4.json', 'cases-5.json', 'cases-6.json'];
export const ruleId = 'web-search';
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// Shield 0.70.2 lets grep name a verified-absent path and read a folder without
// -r through the read rule, so Recommended allows these reads. The fixture
// project has no excluded folder inside docs.
export const grepReads = new Map([
  ['grep-recursive-missing-recommended', ['grep', '-r', 'Acme', 'missing-folder']],
  ['grep-folder-without-recursion-recommended', ['grep', 'Acme', 'docs']],
]);

export function correctGrepReads(fixture) {
  return {...fixture, cases: fixture.cases.map(row => {
    const argv = grepReads.get(row.name);
    if (!argv) return row;
    if (JSON.stringify(row.argv) !== JSON.stringify(argv) || row.expected !== 'deny')
      throw Error(`${row.name}: a changed historical fixture needs explicit review`);
    return {...row, expected: 'allow'};
  })};
}

// A search reads public results and changes nothing. Its query is the only
// effect worth review, because it can carry project text; Strict asks for it.
export function addWebSearch(pack) {
  pack.rules.push({
    id: ruleId,
    conditions: {domain: 'web', action: 'search', query: {regex: '(?s).*'}},
    decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
    reason: 'Search the web; the query can include project text, so Strict asks.',
  });
  return pack;
}

export async function webSearchRelease() {
  const pack = addWebSearch(await read('pack.yml'));
  pack.version = version;
  return {'pack.yml': pack, 'cases.json': correctGrepReads(await read('cases.json')),
    'cases-7.json': {schema_version: 1, cases: webSearchCases()}};
}

export const guide = `# Baseline permissions ${version}

Loose and Recommended allow web searches, such as Claude Code's WebSearch and
Codex's searches, for any query. Strict asks, because a query can carry
project text such as file contents or private names.

Web fetches are unchanged: outside Strict, only \`curl\` and \`wget\` reads of
local development servers are allowed. Other fetches, including an agent's
fetch of a local server, still need a fetch rule.

Its fixtures expect Shield 0.70.2 or later, which allows two Recommended
\`grep\` reads through the read rule: \`grep -r\` of a missing folder and
\`grep\` of a folder without \`-r\`. The rules for them are unchanged. This
release keeps the Shield \`>=0.66.0, <1.0.0\` engine range.

Other rules and requirements match [Baseline 0.21.6](../0.21.6/README.md).

Generate with \`node scripts/build-baseline-web-search.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-web-search.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of retained) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const [name, document] of Object.entries(await webSearchRelease()))
    await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
