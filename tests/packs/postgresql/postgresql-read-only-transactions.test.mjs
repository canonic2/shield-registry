import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-shell-scripts.mjs';
import {
  addedRules, buildPack, caseFiles, changedRules, commandIndex, directory, guide, previous, version,
} from '../../../src/packs/postgresql/build-read-only-transactions.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('PostgreSQL 0.3.1 updates the four psql rules and adds Unix socket path rules', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  assert.equal(pack.version, version);
  const changed = new Set(changedRules);
  assert.deepEqual(
    pack.rules.slice(0, old.rules.length).filter(rule => !changed.has(rule.id)),
    old.rules.filter(rule => !changed.has(rule.id)),
  );
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), addedRules);
});

test('Shield decides every PostgreSQL 0.3.1 fixture', {skip}, () => assertShieldFixtures(directory));

test('PostgreSQL 0.3.1 rules hold with Baseline 0.21.33 installed', {skip}, async () => {
  const [file, document] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(
    process.env.SHIELD_BINARY,
    fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))],
    {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]},
  );
  assert.equal(count, document.cases.length);
});

test('PostgreSQL 0.3.1 allows approved read/write Unix socket dirs with spaces and asks outside/protected dirs', {skip}, t => {
  const base = realpathSync(mkdtempSync(fileURLToPath(new URL('../../../node_modules/.shield-pg-socket-', import.meta.url))));
  t.after(() => rmSync(base, {recursive: true, force: true}));

  const home = join(base, 'home');
  const project = join(base, 'project');
  const readApp = join(base, 'Library', 'Application Support', 'ReadApp');
  const readSock = join(readApp, 'Manager', 'postgres');
  const writeApp = join(base, 'Library', 'Application Support', 'WriteApp');
  const writeSock = join(writeApp, 'Manager', 'postgres');
  const outsideSock = join(base, 'outside', 'postgres');
  for (const dir of [
    join(project, '.shield'),
    join(project, 'target', 'postgres'),
    readSock,
    join(readApp, '.ssh'),
    writeSock,
    outsideSock,
    home,
  ]) mkdirSync(dir, {recursive: true});

  copyFileSync(new URL('pack.yml', baseline), join(project, '.shield/baseline.yml'));
  copyFileSync(new URL('pack.yml', directory), join(project, '.shield/postgresql.yml'));

  const writeConfig = (pgSettings = {}) => writeFileSync(join(project, '.shield/config.yml'), JSON.stringify({
    schema_version: 2,
    access_paths: {read: [readApp], write: [writeApp]},
    packs: [
      {id: 'canonic/baseline', version: baselineVersion, path: 'baseline.yml'},
      {id: 'canonic/postgresql', version, path: 'postgresql.yml', ...(Object.keys(pgSettings).length ? {settings: pgSettings} : {})},
    ],
  }));

  const env = {...process.env, HOME: home, XDG_CACHE_HOME: join(home, 'cache')};
  delete env.NODE_OPTIONS;
  const shield = (args, input) => execFileSync(process.env.SHIELD_BINARY, args, {encoding: 'utf8', env, input, timeout: 60_000});
  writeConfig();
  shield(['init', '--project', project, '--no-setup', '--no-baseline', '--cache-dir', join(project, '.shield/cache'), '--json']);

  const decide = command => {
    const reply = JSON.parse(shield(
      ['__internal', 'native-hook', '--project', project, '--agent', 'claude', '--event', 'PreToolUse'],
      JSON.stringify({
        hook_event_name: 'PreToolUse',
        tool_name: 'Bash',
        cwd: project,
        session_id: 'pg-socket',
        tool_use_id: 'pg-cmd',
        tool_input: {command},
      }),
    ));
    return reply.hookSpecificOutput?.permissionDecision ?? 'allow';
  };

  assert.equal(decide(`psql -X -q -A -t -v ON_ERROR_STOP=1 -h "${readSock}" -U app -d postgres -c "SELECT 1;"`), 'allow');
  assert.equal(decide(`psql -X -q -A -t --host "${writeSock}" -U app -d postgres -c "SELECT 1;"`), 'allow');
  assert.equal(decide(`psql -h "${readSock}" -U app -d postgres -c "BEGIN READ ONLY; SELECT 1; COMMIT;"`), 'allow');
  assert.equal(decide(`psql -h ./target/postgres -U app -d postgres -c "SELECT 1;"`), 'allow');
  assert.equal(decide(`pg_isready -h "${readSock}" -U app`), 'allow');
  assert.equal(decide(`pg_dump -h "${readSock}" -U app postgres`), 'allow');

  // Negative boundaries: outside root, traversal, protected subdirs, comma smuggling, writes, serious SQL
  assert.equal(decide(`psql -h "${outsideSock}" -U app -d postgres -c "SELECT 1;"`), 'ask');
  assert.equal(decide(`psql -h "${readSock}/../../../../outside/postgres" -U app -d postgres -c "SELECT 1;"`), 'ask');
  assert.equal(decide(`psql -h "${join(readApp, '.ssh')}" -U app -d postgres -c "SELECT 1;"`), 'ask');
  assert.equal(decide(`psql -h "${readSock},${outsideSock}" -U app -d postgres -c "SELECT 1;"`), 'ask');
  assert.equal(decide(`psql -h "${readSock}" -U app -d postgres -c "INSERT INTO t VALUES (1);"`), 'ask');
  assert.equal(decide(`psql -h "${readSock}" -U app -d postgres -c "DROP TABLE t;"`), 'ask');
  assert.equal(decide(`psql -h "${readSock}" -U app -d postgres -c "SELECT 1; \\! id"`), 'ask');
  assert.equal(decide(`pg_isready -h "${outsideSock}" -U app`), 'ask');
  assert.equal(decide(`pg_dump -h "${outsideSock}" -U app postgres`), 'ask');

  // With data_reads: ask, approved socket reads still ask
  writeConfig({data_reads: 'ask'});
  assert.equal(decide(`psql -h "${readSock}" -U app -d postgres -c "SELECT 1;"`), 'ask');
});
