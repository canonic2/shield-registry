// Testrun 0.27.0 installs several apps in one MCP call through `paths`, which
// 0.2.25 left unchecked: only the single `path` had a host-file rule. The new
// rule checks every entry, whatever the array's length.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {installPathCases} from './install-paths-cases.mjs';

export const previous = packDirectory('testrun', '0.2.25');
export const version = '0.2.26';
export const directory = packDirectory('testrun', version);

export const installPathsRule = {
  id: 'path-app_install-paths',
  conditions: {domain: 'mcp', server: 'testrun', tool: 'app_install', fields: {'/paths': {not: {exact: null}}}},
  decision: 'allow',
  requirements: {field_paths: {'/paths': {relative_to: 'project', path: {within: {root: 'read'}}, each: ''}}},
  on_unmet: {decision: 'ask', message: 'Name host files inside the approved read roots.'},
  reason: 'Testrun reads each of these host files.',
};

export async function installPathsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const single = pack.rules.findIndex(rule => rule.id === 'path-app_install-path');
  if (single < 0) throw Error(`testrun ${previous} has no app_install path rule`);
  pack.version = version;
  pack.rules.splice(single + 1, 0, installPathsRule);
  return pack;
}

/** The retained fixtures, then the cases for several items in one call. */
export async function caseFiles() {
  return [...await caseDocuments(previous), installPathCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/testrun ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Covers Testrun 0.27.0, which acts on
several items in one call.

| Request | 0.2.25 | 0.2.26 |
| --- | --- | --- |
| \`app_install\` with every entry of \`paths\` inside approved read folders | Allow | Allow |
| \`app_install\` with any entry of \`paths\` outside them | Allow | Ask |
| \`app install\` with several files, any of them outside | Ask | Ask |

Update to this version before using Testrun 0.27.0 or later: 0.2.25 checks only
the single \`path\` of \`app_install\`. Arrays of target, app, preview,
recording, action, operation, investigation and collector IDs name no host
files and stay Allow, as do the application names in \`project_show\`
\`projects\`.

Everything else carries forward from [0.2.25](../0.2.25/README.md).

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/install-paths.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await installPathsPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
