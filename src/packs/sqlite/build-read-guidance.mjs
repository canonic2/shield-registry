// SQLite 0.3.3, issue #199 (guidance half; absolute embedded dot-command path
// resolution remains tracked upstream in Shield). Like #164 for `.backup`,
// Shield cannot resolve a path embedded inside a `.read` dot-command string;
// retain Ask for absolute or parent-traversing `.read` paths and give accurate
// guidance instead of blaming standard input.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {contains, regex} from '../shared/allow-by-default.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {forms} from './action-setting-cases.mjs';

export const previous = packDirectory('sqlite', '0.3.2');
export const version = '0.3.3';
export const directory = packDirectory('sqlite', version);
export const addedRules = ['sqlite3-read-path'];
export const changedRules = [];
export const addedGates = [];
export const changedGates = [];
export const nowAllowed = [];
export const settings = {};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const {executable} = findEntry(pack.rules, 'sqlite3-operation').conditions;
  const unverifiedRead = regex(String.raw`(?is)\.read[ \t]+['"]?(?:[/\\]|[a-z]:[/\\]|~|.*\.\.(?:[/\\]|$)|\.[^/\\]).*`);
  pack.rules.push({
    id: addedRules[0],
    decision: 'ask',
    conditions: {domain: 'argv', executable, arguments: contains([unverifiedRead])},
    reason: 'Shield cannot verify an absolute, hidden, or parent-traversing path embedded inside .read.',
    guidance: {
      message: "Use a path relative to the working folder inside an approved folder, such as sqlite3 data/one.db '.read schema.sql' or cd <folder> && sqlite3 one.db '.read schema.sql'. Check that the file stays in an approved folder and does not follow a symlink outside it.",
    },
  });
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(entry => entry.name === 'sqlite3').rule_ids.push(...addedRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

const readCmd = (name, command, expected = 'ask', database = 'data/one.db') =>
  [name, ['sqlite3', database, command], expected];

export const cases = {
  schema_version: 2,
  cases: forms([
    readCmd('relative', '.read schema.sql', 'allow'),
    readCmd('relative-subdir', ".read 'sql/schema.sql'", 'allow'),
    readCmd('absolute-project', ".read '/project/schema.sql'", 'ask'),
    readCmd('absolute-unquoted', '.read /project/schema.sql', 'ask'),
    readCmd('absolute-scratch', '.read /tmp/scratch/schema.sql', 'ask'),
    readCmd('parent', ".read '../outside.sql'", 'ask'),
    readCmd('hidden', ".read '.env'", 'ask'),
    readCmd('home', '.read ~/schema.sql', 'ask'),
    readCmd('outside-db', '.read schema.sql', 'ask', '/outside/one.db'),
    readCmd('extra-shell', ".read '/project/schema.sql'\n.shell echo hi", 'ask'),
  ]).map(([name, request, expected]) => ({name: `read-path-${name}`, ...request, expected})),
};

export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# SQLite permissions ${version}

## Choosing a \`.read\` SQL file path

Like \`.backup\`, Shield checks the database argument separately and cannot
resolve an absolute, hidden, or parent-traversing filename embedded inside a
\`.read\` dot-command string. That form continues to ask, now explaining the
embedded \`.read\` path restriction instead of blaming standard input.

Use a simple relative path from the working folder (or \`cd\` into the approved
folder holding the SQL file first):

\`\`\`sh
sqlite3 data/one.db '.read schema.sql'
cd /path/to/session-scratch && sqlite3 x.db '.read schema.sql'
\`\`\`

Other decisions follow [0.3.2](../0.3.2/README.md).

Regenerate with \`npm run build:pack -- sqlite\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-read-guidance.test.mjs\`.
`;

if (isMain(import.meta.url)) {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    commands: await commandIndex(),
    guide: guide(),
  });
}
