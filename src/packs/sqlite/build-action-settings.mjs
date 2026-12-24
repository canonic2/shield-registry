// SQLite 0.3.0: allow SQL on databases in the project by default, and let a
// setting decide about changes to their data.
//
// The sqlite3 shell can run programs, so its review stays for everything not
// named here: only listed dot-commands run, and statements must be arguments,
// because Shield cannot read the ones on standard input.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, findEntry, retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, outsideValue, readable, regex, rule, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('sqlite', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('sqlite', version);
export const settings = {
  data_changes: actionSetting('Let the agent change data in local databases without asking?',
    'Whether SQL that creates, changes or deletes tables or rows asks first. Reading a database does not ask with either value. Databases outside the approved folders always ask.'),
};
export const addedCapabilities = ['access-paths-v1', 'argument-path-indices-v1', 'argument-paths-v1', 'location-v1', 'negated-selectors-v1', 'regex-v1', 'requirements-v1', 'unknown-options-v1'];
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const packFields = {};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const executable = name => findEntry(old.rules, `${name}-operation`).conditions.executable;
const any = regex('(?s).*');

// A path inside the project, with no hidden or parent folder in it. A leading
// dash would be an option: `.once -e` opens an editor.
const segment = '[A-Za-z0-9_][A-Za-z0-9_.-]*';
const path = `["']?(?:\\./)?(?:${segment}/)*${segment}["']?`;
const reports = 'bail|binary|changes|databases|dbinfo|dump|echo|eqp|exit|expert|explain|fullschema|headers?|help|indexes|indices|limit|lint|mode|nullvalue|print|quit|recover|schema|separator|sha3sum|show|stats|tables|timeout|timer|version|width';
const dotCommand = String.raw`\.(?:(?:${reports})(?:[ \t][^\n|]*)?|(?:output|once|read|save|clone)[ \t]+${path}|output|(?:backup|restore)[ \t]+(?:main[ \t]+)?${path}|import(?:[ \t]+--?(?:csv|ascii|v|skip[ \t]+[0-9]+))*[ \t]+${path}[ \t]+["']?[A-Za-z0-9_]+["']?)[ \t]*`;
const statement = regex(String.raw`(?s)(?:${dotCommand}|\s*[^\s.-].*)`);
const flag = regex('--?(?:ascii|bail|batch|box|column|csv|echo|header|html|json|line|list|markdown|noheader|nofollow|quote|readonly|safe|stats|table|tabs)');
// Not an option, and not a URI that leaves the project.
const database = {not: regex(String.raw`(?s)(?:-.*|file:(?:/|~|\.[^/]|.*(?:\.\.|/\.[^/]|%)).*|)`)};
const leads = [[], [regex('--?cmd'), statement], [regex('--?(?:separator|nullvalue|newline)'), any]];
const repeat = (count, value) => Array.from({length: count}, () => value);

function newRules() {
  const inProject = {within: {root: 'write'}};
  const allow = (id, name, args, check) => {
    const entry = rule(id, executable(name), args, {decision: 'allow', reason: 'Work with a database in the project. Rules for known risks ask first.', ...check});
    entry.conditions.cwd = inProject;
    return entry;
  };
  /** The first word after `prefix` that is not an option is the database. */
  const databaseCheck = prefix => {
    const check = wordCheck({short_clusters: false, words: writable, prefix});
    check.requirements.argument_paths.operand_indices = [0];
    check.on_unmet.message = 'Name a database inside the approved folders, away from protected settings.';
    return check;
  };
  const each = match => ({kind: 'each', min: 0, max: 64, match});
  const changes = {setting: 'data_changes', reason: 'Change data in a database.'};
  return [
    ...leads.flatMap((lead, group) => [0, 1, 2, 3, 4].flatMap(before => [0, 1, 2].map(after =>
      allow(`sqlite3-statement-${group}-${before}-${after}`, 'sqlite3',
        {kind: 'sequence', prefix: [...lead, ...repeat(before, flag), database, ...repeat(after, flag), statement], rest: each(statement)}, databaseCheck(lead))))),
    rule('sqlite3-files-and-code', executable('sqlite3'), contains([
      regex(String.raw`(?is).*(?:load_extension|readfile|writefile|fsdir|zipfile|fts3_tokenizer|writable_schema|temp_store_directory|data_store_directory).*`),
      regex(String.raw`(?is).*\bedit\W*\(.*`), regex(String.raw`(?is).*\battach\b.*`), regex(String.raw`(?is).*\bvacuum\b.*\binto\b.*`), regex(String.raw`(?s).*[\r\n]\s*\..*`)]),
    {reason: 'SQL that opens other files, loads extensions or starts programs.'}),
    rule('sqlite3-data-changes', executable('sqlite3'), contains([
      regex(String.raw`(?is).*\b(?:insert|update|delete|drop|alter|create|replace|reindex|vacuum)\b.*`), regex(String.raw`(?is).*\bpragma\b[^;]*=.*`),
      regex(String.raw`(?s)\.(?:import|restore|read)\b.*`)]), changes),

    allow('sqldiff-default', 'sqldiff', {kind: 'any'}, wordCheck({short_clusters: false, words: readable})),
    rule('sqldiff-extension', executable('sqldiff'), contains([regex('--?(?:lib|L)(?:=.*)?')]), {reason: 'Load an extension.'}),
    allow('sqlite3_analyzer-default', 'sqlite3_analyzer', {kind: 'any'}, wordCheck({short_clusters: false, words: readable})),
    rule('sqlite3_analyzer-interpreter', executable('sqlite3_analyzer'), contains([regex('--?tclsh')]), {reason: 'Start a Tcl interpreter.'}),
    allow('sqlite3_rsync-default', 'sqlite3_rsync', {kind: 'any'}, wordCheck({short_clusters: false, words: writable})),
    rule('sqlite3_rsync-remote', executable('sqlite3_rsync'), contains([regex('(?s)[^-].*:.*'), regex('--?(?:ssh|exe|remote-debugfile)(?:=.*)?')]), {reason: 'Copy a database to or from another host.'}),
    rule('sqlite3_rsync-data-changes', executable('sqlite3_rsync'), contains([regex('(?s)[^-].*')]), {...changes, reason: 'Overwrite a replica database.'}),
    ...['sqldiff', 'sqlite3_analyzer', 'sqlite3_rsync'].map(name =>
      rule(`${name}-outside-value`, executable(name), contains([outsideValue]), {reason: 'Review a file outside the project. Use a project-relative path.'})),
  ];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  pack.settings = structuredClone(settings);
  pack.capabilities = [...new Set([...pack.capabilities, 'settings-v1', ...addedCapabilities])];
  pack.rules.push(...structuredClone(built));
  return pack;
}

/** The command index, with each new rule beside the review of its tool. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) command.rule_ids.push(...addedRules.filter(id => id.startsWith(`${command.name}-`)));
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const nowAllowed = askedExcept(await caseDocuments(previous), stillAsk);
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# SQLite permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

SQL and common dot-commands on databases in the approved write folders run
without asking:

\`\`\`sh
sqlite3 -header -column data/app.db 'SELECT * FROM users LIMIT 5'
sqlite3 data/app.db .schema
sqlite3 data/app.db '.read schema.sql'
sqldiff data/app.db data/other.db
\`\`\`

Pass statements as arguments. \`sqlite3 data/app.db < schema.sql\` and here
documents ask, because Shield cannot read what they run and a script can start
programs. A file named with \`.read\` runs like any other project script.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| \`data_changes\` | \`allow\` | SQL that creates, changes or deletes tables or rows, \`.import\`, \`.restore\`, \`.read\`, and copying over a replica with \`sqlite3_rsync\` |

With \`ask\`, a statement that only mentions a word such as \`delete\` also asks.

## Asks with any setting

- a database outside the approved folders, or a protected file;
- a dot-command that writes or reads a file elsewhere, or a hidden file;
- \`.shell\`, \`.system\`, \`.load\`, \`.open\`, piped output, and any dot-command
  this pack does not name;
- \`ATTACH\`, \`VACUUM INTO\`, \`load_extension\`, \`readfile\`, \`writefile\` and
  \`edit\`;
- \`-init\` scripts and the interactive prompt;
- copying a database to or from another host.

Regenerate with \`npm run build:pack -- sqlite\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
