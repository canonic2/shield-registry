// PostgreSQL 0.3.1, issues #201 and #202:
// - #201: permit read-only `psql -c` / `--command` queries wrapped in an
//   explicit `BEGIN [TRANSACTION|WORK] READ ONLY;` (or `START TRANSACTION READ
//   ONLY;`) transaction under `data_reads` (`psql-reads` and
//   `psql-reads-review`), while keeping `BEGIN;`, `BEGIN READ WRITE;`,
//   `SET`/`RESET`, nested `BEGIN`, DML/DDL, serious functions, and psql
//   meta-commands at Ask.
// - #202: accept approved Unix domain socket directories in `-h` / `--host`
//   (starting with `/`, `.`, or `..`, including paths with spaces, excluding
//   comma-separated multi-host lists) validated against `access_paths` read/
//   write roots via `argument_paths` (excluding protected paths), across psql
//   and sibling PostgreSQL client tools.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases, settingCases} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('postgresql', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('postgresql', version);
export const changedRules = ['psql-reads', 'psql-reads-review', 'psql-changes-review', 'psql-serious-sql'];
export const socketBaseRules = [
  'psql-reads',
  'psql-changes',
  'pg_isready-server',
  'pg_dump-reads',
  'pg_restore-local',
  'pg_restore-changes',
  'createdb-changes',
  'vacuumdb-changes',
  'reindexdb-changes',
];
export const addedRules = socketBaseRules.map(id => `${id}-socket`);

const gap = String.raw`(?:\s|/\*.*?\*/|--[^\n]*\n)`;
const describe = String.raw`\\(?:d[A-Za-z]*[+S]*|l\+?|z|s[fv]\+?|conninfo)(?:[ \t][^\\|\x60\r\n]*)?`;
const txReadOnly = String.raw`${gap}*(?:begin(?:${gap}+(?:transaction|work))?|start${gap}+transaction)${gap}+read${gap}+only${gap}*;`;
const readStart = String.raw`(?:${txReadOnly})?${gap}*[\s(]*(?:select|table|values|with|show|explain)\b`;
const reads = regex(String.raw`(?is)(?:${readStart}.*|${describe})`);
const lead = String.raw`(?is)(?:.*\b|-[a-z0-9]*c)`;

// Guard against bypassing a read-only transaction or mutating session state
// (SET TRANSACTION READ WRITE, SET default_transaction_read_only = off,
// SET/RESET statements, or opening a second transaction after a semicolon).
const readOnlyBypassTokens = [
  regex(String.raw`${lead}(?:set${gap}+(?:local${gap}+|session${gap}+)?(?:transaction\b|characteristics\b|default_transaction_read_only\b|role\b|authorization\b|[A-Za-z_][A-Za-z0-9_.]*${gap}*(?:=|to\b))|reset${gap}+(?:all\b|role\b|session\b|[A-Za-z_][A-Za-z0-9_.]*)).*`),
  regex(String.raw`(?is).*;${gap}*(?:begin|start${gap}+transaction)\b.*`),
];

// Block psql meta-commands (\!, \copy, \o, \i, \g, etc.) appended to or hidden
// inside a -c SQL string regardless of setting values.
const embeddedMetaCommand = regex(String.raw`(?is).*(?:[\r\n][ \t]*\\|;[ \t]*\\|\\!|\\copy\b|\\(?:i|ir|o|w|g|gexec|gset|gx|e|ef|ev|s|setenv)\b).*`);

// Path-shaped Unix socket directory (starts with /, ., or ..; allows spaces
// like macOS "Application Support"; excludes commas to prevent libpq
// multi-host smuggling like "/approved/pg,evil.example.com").
export const socketHost = regex(String.raw`(?:/|\.(?:/|$)|\.\.(?:/|$))[^,\r\n]*`);

// Same socket path shape excluding default `/tmp` and `/var/run/postgresql`
// (already allowed by `pg_isready-server`), so `pg_isready-server-socket` can
// check `argument_paths` in `requirements` with `on_unmet: ask` (outranking
// Baseline's broad `postgres-ready` Allow on unapproved socket paths without
// conflicting with `/tmp` or `/var/run/postgresql`).
const notExactPath = (lead, rest) => {
  const parts = [lead];
  for (let i = 0; i < rest.length; i += 1) {
    parts.push(`${lead}${rest.slice(0, i)}[^${rest[i]},\\r\\n][^,\\r\\n]*`);
    if (i + 1 < rest.length) parts.push(`${lead}${rest.slice(0, i + 1)}`);
  }
  parts.push(`${lead}${rest}[^,\\r\\n]+`);
  return parts.join('|');
};
const nonDefaultSocketHost = regex(
  String.raw`(?:\.(?:/|$)[^,\r\n]*|\.\.(?:/|$)[^,\r\n]*|/[^tv,\r\n][^,\r\n]*|/|${notExactPath('/t', 'mp')}|${notExactPath('/v', 'ar/run/postgresql')})`,
);
const socketProtected = [
  {root: 'read', path: '.ssh'},
  {root: 'read', path: '.aws'},
  {root: 'read', path: '.config/gcloud'},
  {root: 'read', path: '.kube'},
  {root: 'read', path: '.git'},
  {root: 'read', path: '.shield'},
  {root: 'read', path: '.env'},
  {root: 'read', path: '.mcp.json'},
  {root: 'read', path: '.codex'},
  {root: 'read', path: '.claude'},
  {root: 'project', path: '.git'},
  {root: 'project', path: '.shield'},
  {root: 'project', path: '.ssh'},
  {root: 'project', path: '.aws'},
  {root: 'project', path: '.env'},
  {root: 'project', path: '.mcp.json'},
  {root: 'project', path: '.codex'},
  {root: 'project', path: '.claude'},
];
const socketPathSpec = {path: {within: {root: 'read'}, exclude: socketProtected}};

function socketVariant(base) {
  const rule = structuredClone(base);
  rule.id = `${base.id}-socket`;
  const enforceInRequirements = base.id === 'pg_isready-server';
  const hostMatch = enforceInRequirements ? nonDefaultSocketHost : socketHost;
  for (const grammar of [rule.conditions.arguments, rule.conditions.argument_paths?.grammar].filter(Boolean)) {
    for (const opt of grammar.values) {
      if (opt?.name === '-h' || opt?.name === '--host') opt.match = structuredClone(hostMatch);
    }
  }
  if (enforceInRequirements) {
    rule.conditions.arguments.require_any = ['-h', '--host'];
    rule.requirements = {
      argument_paths: {
        grammar: structuredClone(rule.conditions.arguments),
        options: {
          '-h': structuredClone(socketPathSpec),
          '--host': structuredClone(socketPathSpec),
        },
      },
    };
    rule.on_unmet = {
      decision: 'ask',
      message: 'Use an approved Unix socket directory in -h/--host, /tmp, /var/run/postgresql, or a hostname.',
    };
    return rule;
  }
  if (!rule.conditions.argument_paths) {
    rule.conditions.argument_paths = {grammar: structuredClone(rule.conditions.arguments), options: {}};
  } else {
    rule.conditions.argument_paths.options ??= {};
  }
  rule.conditions.argument_paths.options['-h'] = structuredClone(socketPathSpec);
  rule.conditions.argument_paths.options['--host'] = structuredClone(socketPathSpec);
  return rule;
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  if (!pack.capabilities.includes('requirements-v1')) {
    pack.capabilities.push('requirements-v1');
    pack.capabilities.sort();
  }

  const psqlReads = findEntry(pack.rules, 'psql-reads');
  for (const grammar of [psqlReads.conditions.arguments, psqlReads.conditions.argument_paths?.grammar].filter(Boolean)) {
    for (const opt of grammar.values) {
      if (opt?.name === '-c' || opt?.name === '--command') {
        opt.match = structuredClone(reads);
      }
    }
  }

  const psqlReadsReview = findEntry(pack.rules, 'psql-reads-review');
  psqlReadsReview.conditions.arguments.any_of[0] = regex(
    String.raw`(?is)(?:-[a-z0-9]*c|--command=)?(?:${readStart}|\\[a-z]).*`,
  );

  const psqlChangesReview = findEntry(pack.rules, 'psql-changes-review');
  psqlChangesReview.conditions.arguments.any_of.push(...structuredClone(readOnlyBypassTokens));

  const psqlSeriousSql = findEntry(pack.rules, 'psql-serious-sql');
  psqlSeriousSql.conditions.arguments.any_of.push(structuredClone(embeddedMetaCommand));

  for (const id of socketBaseRules) {
    pack.rules.push(socketVariant(findEntry(pack.rules, id)));
  }

  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const baseSet = new Set(socketBaseRules);
  for (const command of index.commands) {
    command.rule_ids = command.rule_ids.flatMap(id => (baseSet.has(id) ? [id, `${id}-socket`] : [id]));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

const paired = rows => rows.flatMap(([name, argv, source, ...rest]) => [
  [name, {argv}, ...rest], [`${name}-shell`, shell(source), ...rest]]);

const psqlBase = ['psql', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', '/tmp', '-U', 'app', '-d', 'postgres'];
const cmd = (name, sql, expected, flag = '-c') => [
  name,
  [...psqlBase, flag, sql],
  `psql -X -q -A -t -v ON_ERROR_STOP=1 -h /tmp -U app -d postgres ${flag} '${sql}'`,
  expected,
];

const follows = paired([
  cmd('begin-read-only-select-commit', 'BEGIN READ ONLY; SELECT 1; COMMIT;', 'data_reads'),
  cmd('begin-tx-read-only-select-end', 'BEGIN TRANSACTION READ ONLY; SELECT 1; END;', 'data_reads'),
  cmd('begin-work-read-only-select-rollback', 'BEGIN WORK READ ONLY; SELECT 1; ROLLBACK;', 'data_reads'),
  cmd('start-tx-read-only-with', 'START TRANSACTION READ ONLY; WITH x AS (SELECT 1) SELECT * FROM x; COMMIT;', 'data_reads'),
  cmd('begin-read-only-long-command', 'BEGIN READ ONLY; SELECT 1; COMMIT;', 'data_reads', '--command'),
  cmd('begin-read-only-show', 'BEGIN READ ONLY; SHOW server_version; COMMIT;', 'data_reads'),
  cmd('begin-read-only-explain', 'BEGIN READ ONLY; EXPLAIN SELECT 1; COMMIT;', 'data_reads'),
  cmd('begin-read-only-offset', 'BEGIN READ ONLY; SELECT 1 OFFSET 0; COMMIT;', 'data_reads'),
  cmd('begin-read-only-comment', '/* check */ BEGIN READ ONLY; SELECT 1; COMMIT;', 'data_reads'),
  // Approved Unix socket paths inside project (relative ./ and .)
  ['socket-rel-select', ['psql', '-X', '-q', '-A', '-t', '-h', './target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -X -q -A -t -h ./target/postgres -U app -d postgres -c 'SELECT 1;'", 'data_reads'],
  ['socket-long-host-select', ['psql', '--host=./target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql --host=./target/postgres -U app -d postgres -c 'SELECT 1;'", 'data_reads'],
  ['socket-dot-select', ['psql', '-h', '.', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h . -U app -d postgres -c 'SELECT 1;'", 'data_reads'],
  ['socket-rel-space-select', ['psql', '-h', './Application Support/App/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h './Application Support/App/postgres' -U app -d postgres -c 'SELECT 1;'", 'data_reads'],
  ['socket-rel-begin-ro', ['psql', '-h', './target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'BEGIN READ ONLY; SELECT 1; COMMIT;'],
    "psql -h ./target/postgres -U app -d postgres -c 'BEGIN READ ONLY; SELECT 1; COMMIT;'", 'data_reads'],
  ['socket-pg-dump', ['pg_dump', '-h', './target/postgres', '-U', 'app', 'postgres'],
    'pg_dump -h ./target/postgres -U app postgres', 'data_reads'],
  // Mutations and session overrides follow resource_changes (ask by default)
  cmd('begin-without-read-only', 'BEGIN; SELECT 1; COMMIT;', 'resource_changes'),
  cmd('begin-read-write', 'BEGIN READ WRITE; SELECT 1; COMMIT;', 'resource_changes'),
  cmd('set-tx-read-write', 'BEGIN READ ONLY; SET TRANSACTION READ WRITE; SELECT 1; COMMIT;', 'resource_changes'),
  cmd('set-default-read-only-off', 'BEGIN READ ONLY; SET default_transaction_read_only = off; SELECT 1; COMMIT;', 'resource_changes'),
  cmd('set-local-work-mem', 'BEGIN READ ONLY; SET LOCAL work_mem = 64; SELECT 1; COMMIT;', 'resource_changes'),
  cmd('reset-all', 'BEGIN READ ONLY; SELECT 1; COMMIT; RESET ALL;', 'resource_changes'),
  cmd('second-begin', 'BEGIN READ ONLY; SELECT 1; COMMIT; BEGIN; SELECT 2; COMMIT;', 'resource_changes'),
  cmd('begin-read-only-insert', 'BEGIN READ ONLY; SELECT 1; INSERT INTO t VALUES (1); COMMIT;', 'resource_changes'),
  cmd('begin-read-only-update', 'BEGIN READ ONLY; UPDATE t SET x = 1; COMMIT;', 'resource_changes'),
  cmd('begin-read-only-delete', 'BEGIN READ ONLY; SELECT 1; DELETE FROM t; COMMIT;', 'resource_changes'),
  cmd('begin-read-only-call', 'BEGIN READ ONLY; SELECT 1; CALL my_proc(); COMMIT;', 'resource_changes'),
  cmd('begin-read-only-do', 'BEGIN READ ONLY; SELECT 1; DO $$ BEGIN PERFORM 1; END $$; COMMIT;', 'resource_changes'),
  ['socket-rel-insert', ['psql', '-h', './target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'INSERT INTO t VALUES (1);'],
    "psql -h ./target/postgres -U app -d postgres -c 'INSERT INTO t VALUES (1);'", 'resource_changes'],
  ['socket-createdb', ['createdb', '-h', './target/postgres', '-U', 'app', 'devdb'],
    'createdb -h ./target/postgres -U app devdb', 'resource_changes'],
  ['socket-vacuumdb', ['vacuumdb', '-h', './target/postgres', '-U', 'app', 'devdb'],
    'vacuumdb -h ./target/postgres -U app devdb', 'resource_changes'],
  ['socket-reindexdb', ['reindexdb', '-h', './target/postgres', '-U', 'app', 'devdb'],
    'reindexdb -h ./target/postgres -U app devdb', 'resource_changes'],
]);

const always = paired([
  cmd('begin-read-only-drop', 'BEGIN READ ONLY; SELECT 1; DROP TABLE t; COMMIT;', 'ask'),
  cmd('begin-read-only-truncate', 'BEGIN READ ONLY; SELECT 1; TRUNCATE t; COMMIT;', 'ask'),
  cmd('begin-read-only-copy', 'BEGIN READ ONLY; COPY t TO STDOUT; COMMIT;', 'ask'),
  cmd('begin-read-only-grant', 'BEGIN READ ONLY; GRANT ALL ON t TO app; COMMIT;', 'ask'),
  cmd('begin-read-only-pg-read-file', 'BEGIN READ ONLY; SELECT pg_read_file(1); COMMIT;', 'ask'),
  cmd('begin-read-only-lo-import', 'BEGIN READ ONLY; SELECT lo_import(1); COMMIT;', 'ask'),
  cmd('begin-read-only-terminate', 'BEGIN READ ONLY; SELECT pg_terminate_backend(1); COMMIT;', 'ask'),
  cmd('begin-read-only-bang', 'BEGIN READ ONLY; SELECT 1; COMMIT; \\! id', 'ask'),
  cmd('begin-read-only-copy-meta', 'BEGIN READ ONLY; SELECT 1; COMMIT; \\copy t to stdout', 'ask'),
  cmd('begin-read-only-output-meta', 'BEGIN READ ONLY; SELECT 1; COMMIT; \\o /tmp/out', 'ask'),
  cmd('begin-read-only-include-meta', 'BEGIN READ ONLY; SELECT 1; COMMIT; \\i /tmp/a.sql', 'ask'),
  // Socket allow/ask boundaries that do not depend on data_reads/resource_changes
  ['socket-pg-isready-rel', ['pg_isready', '-h', './target/postgres', '-U', 'app'],
    'pg_isready -h ./target/postgres -U app', 'allow'],
  ['socket-pg-isready-outside', ['pg_isready', '-h', '/outside/postgres', '-U', 'app'],
    'pg_isready -h /outside/postgres -U app', 'ask'],
  ['socket-psql-outside', ['psql', '-h', '/outside/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h /outside/postgres -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-traversal', ['psql', '-h', './target/../../outside/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./target/../../outside/postgres -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-ssh', ['psql', '-h', './.ssh', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./.ssh -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-aws', ['psql', '-h', './.aws', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./.aws -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-git', ['psql', '-h', './.git', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./.git -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-shield', ['psql', '-h', './.shield', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./.shield -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-env', ['psql', '-h', './.env', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./.env -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-comma-multihost', ['psql', '-h', './target/postgres,evil.example.com', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./target/postgres,evil.example.com -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-comma-outside', ['psql', '-h', './target/postgres,/outside/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
    "psql -h ./target/postgres,/outside/postgres -U app -d postgres -c 'SELECT 1;'", 'ask'],
  ['socket-psql-drop', ['psql', '-h', './target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'DROP TABLE t;'],
    "psql -h ./target/postgres -U app -d postgres -c 'DROP TABLE t;'", 'ask'],
  ['socket-psql-bang', ['psql', '-h', './target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1; \\! id'],
    "psql -h ./target/postgres -U app -d postgres -c 'SELECT 1; \\! id'", 'ask'],
  ['socket-psql-interactive', ['psql', '-h', './target/postgres', '-U', 'app', '-d', 'postgres'],
    'psql -h ./target/postgres -U app -d postgres', 'ask'],
  ['socket-pg-dump-outside', ['pg_dump', '-h', '/outside/postgres', '-U', 'app', 'postgres'],
    'pg_dump -h /outside/postgres -U app postgres', 'ask'],
]);

const dataReadCases = settingCases('tx-reads', ['data_reads'], {
  follows: follows.filter(([, , setting]) => setting === 'data_reads'),
  always,
});
const changeCases = settingCases('tx-changes', ['resource_changes'], {
  fallback: 'ask',
  follows: follows.filter(([, , setting]) => setting === 'resource_changes'),
  always: [],
});
export const cases = {
  schema_version: 2,
  cases: [
    ...dataReadCases.cases,
    ...changeCases.cases,
    // Even with resource_changes: allow, data_reads: ask still reviews BEGIN READ ONLY SELECT.
    {
      name: 'tx-reads-ask-beats-changes-allow',
      argv: [...psqlBase, '-c', 'BEGIN READ ONLY; SELECT 1; COMMIT;'],
      settings: {data_reads: 'ask', resource_changes: 'allow'},
      expected: 'ask',
    },
    {
      name: 'socket-reads-ask-beats-changes-allow',
      argv: ['psql', '-h', './target/postgres', '-U', 'app', '-d', 'postgres', '-c', 'SELECT 1;'],
      settings: {data_reads: 'ask', resource_changes: 'allow'},
      expected: 'ask',
    },
  ],
};

export const caseFiles = async () => [...await retainedCases(previous, []), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/postgresql ${version}

## Read-only transactions in \`psql -c\`

Under \`data_reads\` (\`allow\` by default), \`psql -c\` and \`--command\` now accept
read-only queries wrapped in an explicit \`BEGIN [TRANSACTION|WORK] READ ONLY;\`
or \`START TRANSACTION READ ONLY;\` block (with an optional trailing \`COMMIT\`,
\`END\`, or \`ROLLBACK\`):

\`\`\`sh
psql -X -q -A -t -v ON_ERROR_STOP=1 -h /tmp -U app -d postgres -c "BEGIN READ ONLY; SELECT 1; COMMIT;"
\`\`\`

\`BEGIN;\` without \`READ ONLY\`, \`BEGIN READ WRITE;\`, \`SET\`/\`RESET\` statements
(such as \`SET TRANSACTION READ WRITE\` and \`SET default_transaction_read_only = off\`),
nested \`BEGIN\` statements, DML/DDL, \`psql-serious-sql\` functions, and embedded
\`psql\` meta-commands (\`\\!\`, \`\\copy\`, \`\\o\`, \`\\i\`, etc.) continue to ask.

## Approved Unix socket directories in \`-h\` / \`--host\`

\`psql\`, \`pg_isready\`, \`pg_dump\`, \`pg_restore\`, \`createdb\`, \`vacuumdb\`, and
\`reindexdb\` now accept Unix domain socket directory paths in \`-h\` / \`--host\`
(starting with \`/\`, \`.\`, or \`..\`, including paths with spaces such as macOS
\`Application Support\`) when the path resolves inside the project or an approved
\`access_paths.read\` / \`access_paths.write\` root:

\`\`\`sh
psql -X -q -A -t -h "/path/to/Application Support/App/postgres" -U app -d postgres -c "SELECT 1;"
\`\`\`

\`/tmp\`, \`/var/run/postgresql\`, and standard hostnames/IPs continue to work as
before. Socket paths outside approved roots, traversal outside approved roots,
protected locations (\`.ssh\`, \`.aws\`, \`.git\`, \`.shield\`, \`.env\`, etc.), and
comma-separated multi-host socket strings continue to ask.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- postgresql\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/postgresql/postgresql-read-only-transactions.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    commands: await commandIndex(),
    guide: guide(),
  });
}

if (isMain(import.meta.url)) await build();
