// Independent expected decisions for SQLite 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';

/** Retained cases that still ask. Every other one is now allowed. */
export const stillAsk = [
  // Statements Shield cannot see: a prompt, or standard input.
  'interactive-memory', 'interactive-file', 'stdin-script', 'redirect-script', 'vfs', 'unknown-option', 'help-as-query',
  // SQL and dot-commands that reach files, extensions or programs.
  'explain', 'attach', 'vacuum-output', 'readfile', 'writefile', 'load-extension', 'dot-load', 'shell', 'system', 'read-process', 'init', 'cmd', 'multiple-cmd',
  'output', 'once', 'save', 'archive', 'safe-nonce', 'unsafe-testing',
  // Databases elsewhere or protected.
  'uri-outside', 'outside-db', 'protected-db', 'separator-end-options', 'version-plus-database',
  'sqldiff-extension', 'analyzer-tcl', 'rsync-remote', 'rsync-reverse', 'rsync-ssh', 'rsync-remote-exe', 'unclassified-mcp',
].map(name => `${name}-recommended`);

/** Each row runs directly and through a shell, with single-quoted arguments. */
export const forms = rows => rows.flatMap(([name, argv, expected]) => [[name, {argv}, expected],
  [`${name}-shell`, shell(argv.map(word => /^[\w./:-]+$/.test(word) ? word : `'${word.replaceAll("'", `'\\''`)}'`).join(' ')), expected]]);
export const sql = (name, statement, expected) => [name, ['sqlite3', 'data/app.db', statement], expected];

const follows = forms([
  sql('insert', "INSERT INTO users(name) VALUES ('Ada');", 'data_changes'),
  sql('update', 'update users set active = 1 where id = 7', 'data_changes'),
  sql('delete', 'DELETE FROM sessions;', 'data_changes'),
  sql('drop', 'SELECT 1; DROP TABLE users;', 'data_changes'),
  sql('create', 'CREATE TABLE notes(id INTEGER PRIMARY KEY, body TEXT)', 'data_changes'),
  sql('pragma', 'PRAGMA user_version = 4', 'data_changes'),
  sql('import', '.import --csv --skip 1 fixtures/users.csv users', 'data_changes'),
  sql('restore', '.restore backups/app.db', 'data_changes'),
  sql('read', '.read schema.sql', 'data_changes'),
  ['cmd-delete', ['sqlite3', '-cmd', 'DELETE FROM sessions', 'data/app.db', 'SELECT 1'], 'data_changes'],
  ['rsync', ['sqlite3_rsync', 'data/app.db', 'data/replica.db'], 'data_changes'],
]);

const always = [...forms([
  sql('select', "SELECT * FROM users WHERE name = 'Ada' LIMIT 5;", 'allow'),
  sql('attachments', 'SELECT count(*) FROM attachments', 'allow'),
  sql('updated-at', 'select updated_at, created_at from users order by updated_at desc', 'allow'),
  sql('multi-line', 'SELECT id,\n  name\nFROM users', 'allow'),
  sql('schema', '.schema users', 'allow'),
  sql('tables', '.tables', 'allow'),
  sql('dump', '.dump', 'allow'),
  sql('backup', '.backup backups/app.db', 'allow'),
  ['flags', ['sqlite3', '-header', '-column', 'data/app.db', 'SELECT 1'], 'allow'],
  ['flags-after', ['sqlite3', 'data/app.db', '-json', 'SELECT 1'], 'allow'],
  ['read-only', ['sqlite3', '-readonly', '-json', 'data/app.db', 'SELECT 1'], 'allow'],
  ['mode', ['sqlite3', '-cmd', '.mode json', 'data/app.db', 'SELECT 1'], 'allow'],
  ['several', ['sqlite3', 'data/app.db', '.headers on', '.mode column', 'SELECT 1'], 'allow'],
  ['export', ['sqlite3', '-csv', 'data/app.db', '.once reports/users.csv', 'SELECT * FROM users'], 'allow'],
  ['memory', ['sqlite3', ':memory:', 'SELECT sqlite_version()'], 'allow'],
  ['uri', ['sqlite3', 'file:data/app.db?mode=ro', 'SELECT 1'], 'allow'],
  ['diff', ['sqldiff', '--summary', 'data/app.db', 'data/other.db'], 'allow'],
  ['analyze', ['sqlite3_analyzer', 'data/app.db'], 'allow'],
  // Files elsewhere.
  ['outside', ['sqlite3', '/outside/app.db', 'SELECT 1'], 'ask'],
  ['parent', ['sqlite3', '../app.db', 'SELECT 1'], 'ask'],
  ['outside-flags', ['sqlite3', '-readonly', '/outside/app.db', 'SELECT 1'], 'ask'],
  ['outside-separator', ['sqlite3', '-separator', ',', '/outside/app.db', 'SELECT 1'], 'ask'],
  ['uri-parent', ['sqlite3', 'file:data/../../app.db', 'SELECT 1'], 'ask'],
  ['uri-encoded', ['sqlite3', 'file:%2Foutside/app.db', 'SELECT 1'], 'ask'],
  sql('output-outside', '.output /outside/users.csv', 'ask'),
  sql('output-parent', '.output reports/../../users.csv', 'ask'),
  sql('output-secret', '.once .env', 'ask'),
  sql('read-outside', '.read /outside/schema.sql', 'ask'),
  ['diff-outside', ['sqldiff', 'data/app.db', '/outside/other.db'], 'ask'],
  // Code, programs and hidden statements.
  sql('dot-shell', '.shell ls', 'ask'),
  sql('dot-shell-short', '.sh ls', 'ask'),
  sql('dot-shell-space', ' .shell ls', 'ask'),
  sql('dot-shell-line', 'SELECT 1;\n.shell ls', 'ask'),
  sql('dot-once-program', '.once |cat', 'ask'),
  sql('dot-once-editor', '.once -e', 'ask'),
  sql('dot-once-spreadsheet', '.once -x', 'ask'),
  sql('dot-config', '.dbconfig defensive off', 'ask'),
  sql('dot-import-program', '.import "|cat fixtures/users.csv" users', 'ask'),
  sql('dot-open', '.open /outside/app.db', 'ask'),
  sql('attach', "ATTACH DATABASE '/outside/app.db' AS other", 'ask'),
  sql('attach-lower', "select 1; attach '/outside/app.db' as other", 'ask'),
  sql('vacuum-into', "VACUUM INTO '/outside/app.db'", 'ask'),
  sql('extension', "SELECT load_extension('acme')", 'ask'),
  sql('extension-quoted', "SELECT \"load_extension\"('acme')", 'ask'),
  sql('write-file', "SELECT WriteFile('/outside/a', 'b')", 'ask'),
  sql('edit', "SELECT edit('a', 'vi')", 'ask'),
  ['later-shell', ['sqlite3', 'data/app.db', 'SELECT 1', '.system ls'], 'ask'],
  ['cmd-shell', ['sqlite3', '-cmd', '.shell ls', 'data/app.db', 'SELECT 1'], 'ask'],
  ['cmd-shell-after', ['sqlite3', 'data/app.db', '-cmd', '.shell ls', 'SELECT 1'], 'ask'],
  ['init', ['sqlite3', '-init', 'setup.sql', 'data/app.db', 'SELECT 1'], 'ask'],
  ['no-statement', ['sqlite3', '-json', 'data/app.db'], 'ask'],
  ['rsync-remote', ['sqlite3_rsync', 'data/app.db', 'host.example:app.db'], 'ask'],
]),
['heredoc', shell('sqlite3 data/app.db <<EOF\nSELECT 1;\nEOF'), 'ask'],
['cwd-outside', shell("cd / && sqlite3 data/app.db 'SELECT 1'"), 'ask'],
];

export const actionSettingCases = settingCases('settings', ['data_changes'], {follows, always});
