// SQLite 0.3.1: allow SQL that starts with a line comment, and say how to run a
// report file, for issue #132.
//
// `.read report.sql` is allowed and `< report.sql` asks. Rules see a command's
// arguments, not where its standard input comes from: a redirected file looks
// like a pipe, a here document or the interactive prompt, and all of them can
// start programs with `.shell`. The review stays and names the form that works.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {forms, sql} from './action-setting-cases.mjs';

export const previous = packDirectory('sqlite', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('sqlite', version);
export const settings = {};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const review = 'sqlite3-operation';
const statements = old.rules.map(({id}) => id).filter(id => id.startsWith('sqlite3-statement-'));
export const changedRules = [review, ...statements];
export const addedRules = [];
export const changedGates = [];
export const addedGates = [];
export const nowAllowed = [];

// The end of the statement pattern: SQL, but no option or dot-command. Line
// comments may now come first. SQLite reads an argument that starts with `-` as
// an option, and `--A` as an archive command, so there a space or a line end
// has to follow the dashes. SQLite refuses that form without running anything.
const plain = String.raw`|\s*[^\s.-].*)`;
const commented = String.raw`|(?:(?:\s+|--(?:[ \t][^\n]*)?\n\s*)(?:--[^\n]*\n\s*)*)?[^\s.-].*)`;

function acceptComments(selector) {
  if (!selector.regex?.endsWith(plain)) return 0;
  selector.regex = selector.regex.slice(0, -plain.length) + commented;
  return 1;
}

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  for (const id of statements) {
    const {prefix, rest} = findEntry(pack.rules, id).conditions.arguments;
    if ([...prefix, rest.match].reduce((count, selector) => count + acceptComments(selector), 0) < 2) throw Error(`${id} changed`);
  }
  Object.assign(findEntry(pack.rules, review), {
    reason: 'Shield could not check what this SQLite command runs.',
    guidance: {message: "Shield can't see SQL on standard input, which can also start programs. To run a project file, use sqlite3 DATABASE '.read report.sql' instead of < report.sql. Otherwise pass the SQL as an argument, with a database in an approved folder."},
  });
  return pack;
}

const rows = [
  // SQLite runs these.
  sql('after-space', ' -- report\nSELECT 1;', 'allow'),
  sql('after-line', '\n-- report\nSELECT 1;', 'allow'),
  sql('several', '\n-- report\n--details\n\n  -- more\nSELECT 1;', 'allow'),
  sql('windows-line', ' -- report\r\nSELECT 1;', 'allow'),
  sql('block', '/* report */ SELECT 1;', 'allow'),
  sql('inside', 'SELECT 1 -- one\n, 2;', 'allow'),
  // SQLite refuses these as an unknown option.
  sql('first', '-- report\nSELECT 1;', 'allow'),
  sql('first-empty', '--\nSELECT 1;', 'allow'),
  ['reported', ['sqlite3', '-readonly', '-header', '-csv', 'data/app.db', '-- report\nSELECT 1;'], 'allow'],
  ['plain', ['sqlite3', '-readonly', '-header', '-csv', 'data/app.db', 'SELECT 1;'], 'allow'],
  ['read', ['sqlite3', '-readonly', '-header', '-csv', 'data/app.db', '.read report.sql'], 'allow'],
  // A comment hides nothing that asked before.
  sql('shell', ' -- report\n.shell ls', 'ask'),
  sql('shell-later', ' -- report\nSELECT 1;\n.shell ls', 'ask'),
  sql('attach', " -- report\nATTACH '/outside/app.db' AS other", 'ask'),
  sql('write-file', " -- report\nSELECT writefile('/outside/a', 'b')", 'ask'),
  sql('only', ' -- report', 'ask'),
  ['outside', ['sqlite3', '/outside/app.db', ' -- report\nSELECT 1;'], 'ask'],
  // Options, also with a line end in them.
  sql('archive', '--Ax\nSELECT 1;', 'ask'),
  sql('archive-short', '-Ax\nSELECT 1;', 'ask'),
  sql('option', '--init\nSELECT 1;', 'ask'),
  sql('option-dash', '-init', 'ask'),
];
/** Independent expected decisions, run from the registry's root. */
export const cases = {schema_version: 2, cases: [
  ...forms(rows).map(([name, request, expected]) => ({name: `leading-comment-${name}`, ...request, expected})),
  ...[
    ['redirect', 'sqlite3 -readonly -header -csv data/app.db < README.md', 'ask'],
    ['pipe', "echo '.shell ls' | sqlite3 -readonly data/app.db", 'ask'],
  ].map(([name, source, expected]) => ({name: `standard-input-${name}`, ...shell(source), expected})),
  ...['allow', 'ask'].map(value => ({name: `leading-comment-delete-${value}`, argv: ['sqlite3', 'data/app.db', ' -- clean up\nDELETE FROM sessions;'],
    settings: {data_changes: value}, expected: value})),
]};
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# SQLite permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## SQL that starts with a comment

SQL that starts with line comments is decided like the same SQL without them:

\`\`\`sh
sqlite3 -readonly -csv data/app.db '
-- Monthly report
SELECT count(*) FROM orders;'
\`\`\`

Start the argument with a space or a new line. SQLite reads an argument that
starts with \`--\` as an option and refuses it, although Shield allows it.

## Report files

| Request | Decision |
| --- | --- |
| \`sqlite3 -readonly data/app.db '.read report.sql'\` | Allow |
| \`sqlite3 -readonly data/app.db < report.sql\` | Ask |

Use \`.read\` for a report in the project. Shield checks the file's path and
trusts it like any other project script.

With \`<\`, a pipe or a here document, the pack only sees that the SQL comes from
standard input. It can't tell a project file from text that starts a program
with \`.shell\`, so all of them ask, also with \`-readonly\`. The prompt now says
this and names \`.read\`.

Everything else follows [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- sqlite\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-leading-comments.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
