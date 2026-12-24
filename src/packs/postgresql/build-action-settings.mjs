// PostgreSQL 0.3.0: let the settings that remote packs share decide about
// reading and changing a database.
//
// psql can start programs and open files, so each Allow lists the options and
// the kind of statement it accepts. Any other form keeps the review or refusal
// it had. SQL with a known serious effect asks with either value.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases} from '../shared/action-settings.mjs';
import {contains, readable, regex, rule, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('postgresql', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('postgresql', version);
export const settings = {resource_changes: remoteSettings.resource_changes, data_reads: remoteSettings.data_reads};
export const askByDefault = ['resource_changes'];
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const addedCapabilities = ['access-paths-v1', 'argument-paths-v1', 'location-v1'];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const executable = name => findEntry(old.rules, `${name}-operation`).conditions.executable;

// A database by name, URL or keywords. A form with a password, a service or
// another file does not match, so it asks.
const name = '[A-Za-z0-9_][A-Za-z0-9_.-]*';
const query = '(?:sslmode|connect_timeout|application_name)=[A-Za-z0-9_.-]+';
const database = regex(`(?:${name}|postgres(?:ql)?://[A-Za-z0-9_.-]*@?[A-Za-z0-9_.:,-]*(?:/(?:${name})?)?(?:\\?${query}(?:&${query})*)?|(?:(?:host|port|dbname|user|sslmode|connect_timeout|application_name)=[A-Za-z0-9_.-]+ ?)+)`);
const host = regex('(?:[A-Za-z0-9][A-Za-z0-9_.:,-]*|/tmp|/var/run/postgresql)');
const plain = regex('[^-|`][^|`]*');
const file = regex('(?s)[^-|].*');
const valued = (match, ...names) => names.map(option => ({name: option, match}));
const connection = [...valued(host, '-h', '--host'), ...valued(regex('[0-9]+'), '-p', '--port'),
  ...valued(regex(name), '-U', '--username'), ...valued(database, '-d', '--dbname')];
// Last in its list: Shield takes a word after this name for a credential.
const noPassword = ['-w', '--no-password'];

/** An Allow for the listed options, with files in the approved folders. */
const allow = (id, tool, reason, {setting, flags = [], values = [], paths = {}, operands = database, max = 1, require, when}) => {
  const grammar = {kind: 'options', prefix: [], flags: [...flags, ...noPassword],
    values: [...connection, ...values, ...Object.keys(paths).map(option => ({name: option, match: file}))],
    operands: {match: operands, min: 0, max}, ...(require ? {require_any: require} : {})};
  return {id, ...(setting || when ? {when: when ?? allows(setting)} : {}), decision: 'allow', reason,
    conditions: {domain: 'argv', executable: structuredClone(executable(tool)), arguments: grammar,
      ...(Object.keys(paths).length ? {argument_paths: {grammar, options: paths}} : {})}};
};

const psql = {
  flags: ['-X', '--no-psqlrc', '-A', '--no-align', '-t', '--tuples-only', '-q', '--quiet', '-x', '--expanded', '-1', '--single-transaction',
    '-a', '--echo-all', '-b', '--echo-errors', '-e', '--echo-queries', '-E', '--echo-hidden', '-n', '--no-readline', '--csv', '-H', '--html',
    '-z', '--field-separator-zero', '-0', '--record-separator-zero'],
  values: [...valued(regex('(?s).*'), '-F', '--field-separator', '-R', '--record-separator'), ...valued(plain, '-P', '--pset'),
    ...valued(regex('[A-Za-z_][A-Za-z0-9_]*=[A-Za-z0-9_.-]*'), '-v', '--set', '--variable')],
  // The database, then the user.
  max: 2,
};
// psql runs a program for a backtick or a pipe, so neither can be in a backslash command.
const describe = String.raw`\\(?:d[A-Za-z]*[+S]*|l\+?|z|s[fv]\+?|conninfo)(?:[ \t][^\\|\x60\r\n]*)?`;
const readStart = String.raw`[\s(]*(?:select|table|values|with|show|explain)\b`;
const reads = regex(String.raw`(?is)(?:${readStart}.*|${describe})`);
const statements = regex(String.raw`(?is)(?:\s*[a-z(].*|${describe})`);
// SQL words anywhere, also right after an attached -c.
const lead = String.raw`(?is)(?:.*\b|-[a-z0-9]*c)`;
const word = words => regex(String.raw`${lead}(?:${words})\b.*`);
// Space or a comment between two words.
const gap = String.raw`(?:\s|/\*.*?\*/|--[^\n]*\n)`;

const pgDump = ['-a', '--data-only', '-s', '--schema-only', '-b', '--large-objects', '--blobs', '-B', '--no-large-objects', '--no-blobs', '-c', '--clean', '-C', '--create',
  '-O', '--no-owner', '-x', '--no-privileges', '--no-acl', '-v', '--verbose', '--column-inserts', '--attribute-inserts', '--inserts', '--if-exists',
  '--no-comments', '--no-publications', '--no-security-labels', '--no-subscriptions', '--no-tablespaces', '--no-table-access-method',
  '--no-toast-compression', '--no-unlogged-table-data', '--quote-all-identifiers', '--serializable-deferrable', '--strict-names', '--no-sync',
  '--disable-dollar-quoting', '--disable-triggers', '--enable-row-security', '--on-conflict-do-nothing', '--load-via-partition-root'];
const anything = regex('(?s)[^-].*');

const added = [
  allow('psql-reads', 'psql', 'Read a database.', {...psql, setting: 'data_reads', flags: [...psql.flags, '-l', '--list'],
    values: [...psql.values, ...valued(reads, '-c', '--command')], paths: {'-o': writable, '--output': writable}, require: ['-c', '--command', '-l', '--list']}),
  allow('psql-changes', 'psql', 'Change a database.', {...psql, setting: 'resource_changes',
    values: [...psql.values, ...valued(statements, '-c', '--command')],
    paths: {'-f': readable, '--file': readable, '-o': writable, '--output': writable}, require: ['-c', '--command', '-f', '--file']}),
  // These outrank the Allows. Each looks at whole arguments, so it also finds an attached statement.
  rule('psql-reads-review', executable('psql'), contains([regex(String.raw`(?is)(?:-[a-z0-9]*c|--command=)?(?:${readStart}|\\[a-z]).*`), '-l', '--list']),
    {setting: 'data_reads', reason: 'Read a database.'}),
  rule('psql-changes-review', executable('psql'), contains([
    word('insert|update|delete|merge|create|alter|into|refresh|reindex|cluster|vacuum|checkpoint|notify'),
    word('nextval|setval|pg_notify'),
    regex(String.raw`${lead}(?:do${gap}*(?:[$']|e'|language\b)|call${gap}+["\w]|lock${gap}+table\b|comment${gap}+on\b|security${gap}+label\b).*`)]),
  {setting: 'resource_changes', reason: 'Change a database.'}),
  rule('psql-serious-sql', executable('psql'), contains([
    word('drop|truncate|grant|revoke|reassign|copy|pg_authid|pg_shadow|pg_user_mappings?'),
    regex(String.raw`${lead}(?:(?:create|alter)${gap}+(?:or${gap}+replace${gap}+)?(?:role|user|group|system|database|extension|server|foreign|subscription|publication|(?:(?:trusted|procedural)${gap}+)*language|event|default)|import${gap}+foreign|load${gap}*e?').*`),
    word(String.raw`pg_read_\w+|pg_ls_\w+|pg_stat_file|pg_file_\w+|pg_execute_\w+|pg_terminate_backend|pg_cancel_backend|pg_reload_conf|pg_rotate_logfile|pg_promote|pg_switch_wal|pg_drop_\w+|pg_create_\w+|pg_logical_\w+|pg_replication_\w+|pg_stat_reset\w*|pg_import_\w+|lo_\w+|dblink\w*|query_to_xml\w*|cursor_to_xml\w*|set_config`),
    // An escaped name hides what it calls.
    regex(String.raw`(?is).*\bu&".*`)]),
  {reason: 'Review SQL that deletes objects, changes access or the server, opens files or other connections.'}),

  allow('pg_isready-server', 'pg_isready', 'Check that a server answers.', {flags: ['-q', '--quiet'], values: valued(regex('[0-9]+'), '-t', '--timeout'), max: 0}),
  allow('pg_dump-reads', 'pg_dump', 'Export a database.', {setting: 'data_reads', flags: pgDump,
    values: [...valued(regex('[A-Za-z]+'), '-F', '--format'), ...valued(regex('[0-9]+'), '-j', '--jobs', '--rows-per-insert', '--extra-float-digits', '--lock-wait-timeout'),
      ...valued(regex('[a-z0-9:=-]+'), '-Z', '--compress'), ...valued(regex('[A-Za-z0-9_-]+'), '-E', '--encoding', '--section'),
      ...valued(anything, '-t', '--table', '-T', '--exclude-table', '-n', '--schema', '-N', '--exclude-schema', '-e', '--extension', '--exclude-table-data')],
    paths: {'-f': writable, '--file': writable}}),
  // A restore reads its operand, so that is checked as a file.
  ...[['pg_restore-local', 'Read an archive.', undefined, {'-f': writable, '--file': writable}, ['-l', '--list', '-f', '--file']],
    ['pg_restore-changes', 'Restore an archive into a database.', 'resource_changes', {}, ['-d', '--dbname']]].map(([id, reason, setting, paths, require]) => {
    const entry = allow(id, 'pg_restore', reason, {setting, paths, require, operands: file,
      flags: ['-a', '--data-only', '-s', '--schema-only', '-e', '--exit-on-error', '-O', '--no-owner', '-x', '--no-privileges', '--no-acl', '-v', '--verbose',
        '-1', '--single-transaction', '--no-comments', '--no-publications', '--no-security-labels', '--no-subscriptions', '--no-tablespaces', '--strict-names',
        ...(setting ? [] : ['-l', '--list'])],
      values: [...valued(regex('[A-Za-z]+'), '-F', '--format'), ...valued(regex('[0-9]+'), '-j', '--jobs'), ...valued(regex('[a-z-]+'), '--section'),
        ...valued(anything, '-t', '--table', '-n', '--schema', '-N', '--exclude-schema', '-I', '--index', '-T', '--trigger', '-P', '--function')]});
    if (!setting) entry.conditions.arguments.values = entry.conditions.arguments.values.filter(({name: option}) => !['-d', '--dbname'].includes(option));
    entry.conditions.argument_paths = {grammar: entry.conditions.arguments, ...(Object.keys(paths).length ? {options: paths} : {}), operands: readable};
    return entry;
  }),
  allow('createdb-changes', 'createdb', 'Create a database.', {setting: 'resource_changes', flags: ['-e', '--echo'],
    values: valued(regex('[A-Za-z0-9_.-]+'), '-O', '--owner', '-T', '--template', '-E', '--encoding', '-l', '--locale', '--lc-collate', '--lc-ctype', '--locale-provider', '--icu-locale', '--maintenance-db'),
    operands: plain, max: 2}),
  ...[['vacuumdb', ['-z', '--analyze', '-Z', '--analyze-only', '--analyze-in-stages']], ['reindexdb', ['--concurrently']]].map(([tool, flags]) =>
    allow(`${tool}-changes`, tool, 'Maintain a database.', {setting: 'resource_changes', flags: ['-a', '--all', '-e', '--echo', '-q', '--quiet', '-v', '--verbose', ...flags],
      values: [...valued(regex('[0-9]+'), '-j', '--jobs'), ...valued(anything, '-t', '--table', ...(tool === 'reindexdb' ? ['-i', '--index'] : []))]})),
];
export const addedRules = added.map(({id}) => id);

export async function buildPack() {
  return structuredClone({...old, version, settings,
    capabilities: [...new Set([...old.capabilities, 'settings-v1', ...addedCapabilities])], rules: [...old.rules, ...added]});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) command.rule_ids.push(...addedRules.filter(id => id.startsWith(`${command.name}-`)));
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/postgresql ${version}

Requires Shield \`${old.engines.shield}\`. Two settings decide about reading and
changing a database. The refusals are those of [0.2.0](../0.2.0/README.md).

\`pg_isready\`, reading an archive with \`pg_restore --list\`, help and version
run without asking.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| \`data_reads\` | \`allow\` | \`psql -c\` with \`SELECT\`, \`WITH\`, \`TABLE\`, \`VALUES\`, \`SHOW\`, \`EXPLAIN\` or a describe command such as \`\\dt\`; \`psql --list\`; \`pg_dump\` to standard output or an approved folder |
| \`resource_changes\` | \`ask\` | \`psql -c\` with other SQL, \`psql -f\` with a file in an approved folder, \`pg_restore\` into a database, \`createdb\`, \`vacuumdb\` and \`reindexdb\` |

The command does not always show whether a database is local or production, so
the settings cover both. Shield does not read the files that \`psql -f\` and
\`pg_restore\` run: they can drop tables, and a psql script can start programs.
A \`SELECT\` can call a function of the database that changes data, which the
command does not show either. Use a read-only role where that matters.

With \`resource_changes: ask\`, a query that only mentions a word such as
\`delete\` also asks.

## Asks with any setting

- \`DROP\`, \`TRUNCATE\`, \`GRANT\`, \`REVOKE\`, \`COPY\`, and SQL that manages roles,
  databases, extensions or the server;
- functions that open files or other connections, or stop other sessions;
- \`\\!\`, \`\\copy\`, and backslash commands other than describe commands;
- interactive \`psql\`, and SQL on standard input;
- a connection with a password, a service or a connection file;
- \`pg_dumpall\`, \`pg_basebackup\`, \`createuser\`, \`clusterdb\`, \`pg_amcheck\` and
  \`pgbench\`, \`vacuumdb --full\` and \`reindexdb --system\`;
- files outside the approved folders, protected files, and options this pack
  does not name.

\`dropdb\`, \`dropuser\` and \`pg_restore --clean\` stay refused.

Regenerate with \`npm run build:pack -- postgresql\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/postgresql/postgresql-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
