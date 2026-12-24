// Independent expected decisions for PostgreSQL 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';

// Arguments are listed, because SQL holds spaces. The shell form quotes them.
const quote = word => /^[\w@%+=:,./-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`;
const both = rows => rows.flatMap(([name, argv, ...rest]) => [
  [name, {argv}, ...rest], [`${name}-shell`, shell(argv.map(quote).join(' ')), ...rest]]);
const sql = (statement, ...options) => ['psql', ...options, '-c', statement];

export const actionSettingCases = settingCases('changes', ['resource_changes', 'data_reads'], {fallback: 'ask', follows: both([
  ['insert', sql("INSERT INTO widgets (name) VALUES ('a')", 'example'), 'resource_changes'],
  ['update', sql('update widgets set name = upper(name)', '-d', 'example'), 'resource_changes'],
  ['attached', ['psql', 'example', '--command=DELETE FROM widgets WHERE id = 1'], 'resource_changes'],
  ['attached-short', ['psql', 'example', '-cupdate widgets set size = 1'], 'resource_changes'],
  ['call', sql('CALL refresh_widgets()'), 'resource_changes'],
  ['cluster', ['psql', 'example', '-qc', 'CREATE TABLE widgets (id int)'], 'resource_changes'],
  ['alter', sql('ALTER TABLE widgets ADD COLUMN size int', '-h', 'localhost', '-U', 'app', 'example'), 'resource_changes'],
  ['do', sql('DO $$ BEGIN PERFORM 1; END $$'), 'resource_changes'],
  ['file', ['psql', '-v', 'ON_ERROR_STOP=1', '-d', 'example', '-f', 'db/schema.sql'], 'resource_changes'],
  ['restore', ['pg_restore', '--no-owner', '-d', 'example', 'backup.dump'], 'resource_changes'],
  ['createdb', ['createdb', '-O', 'app', 'example'], 'resource_changes'],
  ['vacuum', ['vacuumdb', '--analyze', 'example'], 'resource_changes'],
  ['reindex', ['reindexdb', '-t', 'widgets', 'example'], 'resource_changes'],
]), always: both([
  // Reading needs no setting, or can't change anything.
  ['ready', ['pg_isready', '-h', 'localhost', '-p', '5432'], 'allow'],
  ['list-archive', ['pg_restore', '--list', 'backup.dump'], 'allow'],
  ['extract-archive', ['pg_restore', '-f', 'schema.sql', 'backup.dump'], 'allow'],
  // Serious SQL.
  ['drop', sql('DROP TABLE widgets', 'example'), 'ask'],
  ['drop-second', sql('select 1; drop table widgets', 'example'), 'ask'],
  ['drop-column', sql('ALTER TABLE widgets DROP COLUMN size', 'example'), 'ask'],
  ['truncate', sql('truncate widgets', 'example'), 'ask'],
  ['truncate-attached', ['psql', '-ctruncate widgets'], 'ask'],
  ['drop-attached', ['psql', '-qcDROP TABLE widgets'], 'ask'],
  ['role-attached', ['psql', '-ccreate role app'], 'ask'],
  ['role-comment', sql('create/**/role app'), 'ask'],
  ['read-file-comment', sql("SELECT pg_read_file/**/('/etc/passwd')"), 'ask'],
  ['grant', sql('GRANT ALL ON widgets TO app'), 'ask'],
  ['role', sql('CREATE ROLE app'), 'ask'],
  ['superuser', sql('alter user app superuser'), 'ask'],
  ['system', sql("ALTER SYSTEM SET work_mem = '1GB'"), 'ask'],
  ['extension', sql('CREATE EXTENSION dblink'), 'ask'],
  ['copy-program', sql("COPY widgets TO PROGRAM 'cat'"), 'ask'],
  ['read-file', sql("SELECT pg_read_file('/etc/passwd')"), 'ask'],
  ['read-file-quoted', sql(`SELECT "pg_read_file"('/etc/passwd')`), 'ask'],
  ['export-file', sql("SELECT lo_export(1, '/tmp/x')"), 'ask'],
  ['terminate', sql('SELECT pg_terminate_backend(1)'), 'ask'],
  ['other-server', sql("SELECT * FROM dblink('host=example.com', 'select 1') AS t(a int)"), 'ask'],
  ['escaped-name', sql(String.raw`SELECT U&"\0070g_read_file"('/etc/passwd')`), 'ask'],
  ['role-hashes', sql('select * from pg_shadow'), 'ask'],
  // Programs.
  ['program', sql(String.raw`\! echo example`), 'ask'],
  ['client-copy', sql(String.raw`\copy widgets to program 'cat'`), 'ask'],
  ['describe-backtick', sql('\\dt `id`'), 'ask'],
  ['describe-second', sql(String.raw`\dt \! id`), 'ask'],
  ['output-program', ['psql', '-o', '|cat', '-c', 'SELECT 1'], 'ask'],
  ['output-program-attached', ['psql', '--output=|cat', '-c', 'SELECT 1'], 'ask'],
  ['interactive', ['psql', 'example'], 'ask'],
  ['stdin', ['psql', '-f', '-', 'example'], 'ask'],
  // Connections.
  ['password', sql('SELECT 1', 'postgresql://app:example@example.com/example'), 'ask'],
  ['password-keyword', sql('SELECT 1', 'host=example.com password=example'), 'ask'],
  ['service', sql('SELECT 1', 'service=example'), 'ask'],
  ['prompt', sql('SELECT 1', '-W'), 'ask'],
  // Files elsewhere.
  ['file-outside', ['psql', '-f', '/outside/query.sql', 'example'], 'ask'],
  ['file-attached', ['psql', '--file=../query.sql', 'example'], 'ask'],
  ['output-outside', ['psql', '-o', '/outside/x', '-c', 'SELECT 1'], 'ask'],
  ['dump-outside', ['pg_dump', '-f', '/outside/x.sql', 'example'], 'ask'],
  ['dump-cluster', ['pg_dump', '-Osf/outside/x.sql', 'example'], 'ask'],
  ['dump-protected', ['pg_dump', '--file=.git/config', 'example'], 'ask'],
  ['restore-outside', ['pg_restore', '-d', 'example', '/outside/backup.dump'], 'ask'],
  // Other tools and options.
  ['dump-all', ['pg_dumpall', '-f', 'all.sql'], 'ask'],
  ['createuser', ['createuser', 'app'], 'ask'],
  ['vacuum-full', ['vacuumdb', '--full', 'example'], 'ask'],
  ['unknown', ['pg_dump', '--future', 'example'], 'ask'],
  // Refusals.
  ['dropdb', ['dropdb', 'example'], 'deny'],
  ['dropuser', ['dropuser', 'app'], 'deny'],
  ['restore-clean', ['pg_restore', '--clean', '-d', 'example', 'backup.dump'], 'deny'],
])});

// Reads are allowed by default, unlike changes.
actionSettingCases.cases.push(...settingCases('reads', ['resource_changes', 'data_reads'], {always: [], follows: both([
  ['select', sql('SELECT * FROM widgets LIMIT 5', 'example'), 'data_reads'],
  ['select-options', ['psql', '-X', '-tA', '-h', 'localhost', '-p', '5432', '-U', 'app', '-d', 'example', '-c', 'select updated_at from widgets'], 'data_reads'],
  ['select-cluster', ['psql', '-tAc', 'select count(*) from widgets', 'example'], 'data_reads'],
  ['select-attached', ['psql', '--command=SELECT 1', 'postgresql://app@localhost:5432/example?sslmode=disable'], 'data_reads'],
  ['with', sql('WITH a AS (SELECT 1) SELECT * FROM a'), 'data_reads'],
  ['explain', sql('explain analyze select 1'), 'data_reads'],
  ['describe', sql(String.raw`\d+ widgets`), 'data_reads'],
  ['list', ['psql', '-l'], 'data_reads'],
  ['output', ['psql', '--csv', '-o', 'out.csv', '-c', 'SELECT 1'], 'data_reads'],
  ['dump', ['pg_dump', '--schema-only', '--no-owner', '-f', 'db/schema.sql', 'example'], 'data_reads'],
  ['dump-custom', ['pg_dump', '-Fc', '-t', 'public.*', '--file=backup.dump', 'example'], 'data_reads'],
])}).cases);

// A query that also changes data needs both settings.
for (const [name, settings, expected] of [['default', undefined, 'ask'], ['both', {resource_changes: 'allow', data_reads: 'allow'}, 'allow'],
  ['changes-only', {resource_changes: 'allow', data_reads: 'ask'}, 'ask'], ['reads-only', {resource_changes: 'ask', data_reads: 'allow'}, 'ask']])
  actionSettingCases.cases.push({name: `sequence-${name}`, argv: sql("SELECT setval('widgets_id_seq', 1)", 'example'), ...(settings ? {settings} : {}), expected});

/** Retained cases that are now allowed. */
export const nowAllowed = ['psql-0', 'psql-1', 'psql-9', 'pg_dump-17', 'pg_dump-19', 'pg_isready-28', 'pg_isready-29', 'pg_isready-30', 'shell-0', 'shell-3']
  .map(name => `${name}-recommended`);
