// #164. The destination is part of a dot-command, not an argv path.
// Never infer write permission from its spelling or the database check.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {contains, regex} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {forms} from './action-setting-cases.mjs';

export const previous = packDirectory('sqlite', '0.3.1');
export const version = '0.3.2';
export const directory = packDirectory('sqlite', version);
export const addedRules = ['sqlite3-backup-destination'];
export const changedRules = [];
export const addedGates = [];
export const changedGates = [];
export const nowAllowed = [];
export const settings = {};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const {executable} = findEntry(pack.rules, 'sqlite3-operation').conditions;
  const absolute = regex(String.raw`(?is)\.backup[ \t]+(?:main[ \t]+)?['"]?(?:[/\\]|[a-z]:[/\\]).*`);
  pack.rules.push({
    id: addedRules[0], decision: 'ask',
    conditions: {domain: 'argv', executable, arguments: contains([absolute])},
    reason: 'Shield cannot verify the absolute destination inside .backup. Even -readonly writes the backup file.',
    guidance: {message: `Use a path relative to the working folder, such as sqlite3 -readonly data/one.db ".backup 'target/qa/copy/one.db'". Check that the output stays in an approved write folder and does not follow a symlink outside it.`},
  });
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(entry => entry.name === 'sqlite3').rule_ids.push(...addedRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

const backup = (name, command, expected = 'ask', database = 'data/one.db') =>
  [name, ['sqlite3', '-readonly', database, command], expected];
export const cases = {schema_version: 2, cases: forms([
  backup('relative', ".backup 'target/qa/copy/one.db'", 'allow'),
  backup('absolute', ".backup '/project/target/qa/copy/one.db'"),
  backup('schema', '.backup main "/project/one.db"'),
  backup('outside', '.backup /outside/one.db'),
  backup('parent', ".backup '../outside.db'"),
  backup('protected', ".backup '.git/config'"),
  backup('source', '.backup target/one.db', 'ask', '/outside/one.db'),
  backup('extra', ".backup '/project/one.db'\n.shell echo hello"),
  backup('additional', ".backup 'target/one.db'\n.shell echo hello"),
  ['later', ['sqlite3', 'data/one.db', '.backup /project/one.db', 'SELECT 1;'], 'ask'],
]).map(([name, request, expected]) => ({name: `backup-path-${name}`, ...request, expected}))};
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# SQLite permissions ${version}

## Choosing a backup destination

\`-readonly\` applies to the source database. The backup still writes a file.
Shield checks the database argument separately. It cannot resolve an absolute
filename embedded in a \`.backup\` string, so that form needs review even when
the destination looks like a project path.

From the project root, use a simple relative path in a directory you know is
writable and approved. Check the destination for symlinks first. The pack
checks the spelling of the relative filename, not where a link points.

\`\`\`sh
sqlite3 -readonly data/one.db ".backup 'target/qa/copy/one.db'"
\`\`\`

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with \`npm run build:pack -- sqlite\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-backup-guidance.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
