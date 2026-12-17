// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {diffRepositoryPathRevision, gateStashRevision, gatePublicSelectors, gitGateStashFixtureCases,
  gitGateStashPack} from '../../../src/packs/git/build-allow-by-default.mjs';
import {caseFileNames, splitCaseFiles} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(gateStashRevision);
const previous = directory(diffRepositoryPathRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));
const rule = 'gate-public-stash-apply';

test('Git Gate stash exports one literal Codex prefix and keeps the prior policy', async () => {
  const pack = read(current, 'pack.yml');
  assert.deepEqual(pack, await gitGateStashPack());
  const old = read(previous, 'pack.yml');
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, -2)}, old);
  const [stash, gitfile] = pack.rules.slice(-2);
  assert.deepEqual([stash.id, gitfile.id], [rule, `${rule}-gitfile`]);
  // Shield writes the prefix only where the rule allows: Loose and Recommended.
  assert.deepEqual(stash.agents.codex.prefixes, [['git', ...gatePublicSelectors, 'stash', 'apply']]);
  assert.deepEqual(stash.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'});
  assert.deepEqual(gitfile.decision, {loose: 'ask', recommended: 'ask', strict: 'ask'});
  assert.equal(gitfile.agents, undefined);
  assert.deepEqual(Object.fromEntries(pack.rules.filter(entry => entry.agents).map(entry => [entry.id, entry.agents.codex.prefixes])), {
    'gate-public-rebase-onto': [['git', '-C', '.gate/repos/public', 'rebase', '--onto']],
    [rule]: [['git', ...gatePublicSelectors, 'stash', 'apply']],
  });
  const all = gitGateStashFixtureCases();
  const fixtures = splitCaseFiles({schema_version: 1, cases: all});
  assert.deepEqual(await caseFileNames(current), fixtures.map(([file]) => file));
  for (const [file, document] of fixtures)
    assert.equal(readFileSync(new URL(file, current), 'utf8'), JSON.stringify(document, null, 2) + '\n', file);
  const previousCases = (await caseFileNames(previous)).flatMap(file => read(previous, file).cases);
  assert.deepEqual(all.slice(0, previousCases.length), previousCases);
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  const validate = schemaValidator(schema);
  for (const document of [pack, ...fixtures.map(([, document]) => document)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${gateStashRevision}/pack.yml`).length, 1);
});

function evaluate(cases, cwd, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', new URL('pack.yml', current).pathname, '--cases', cases, ...details],
  {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
  return report;
}

test('Production Shield decides the Gate stash and retained cases across profiles',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    for (const file of await caseFileNames(current))
      evaluate(new URL(file, current).pathname, new URL('../../..', import.meta.url).pathname);
  });

// A real Gate checkout keeps the public repository's Git directory inside the
// project. The prefix rule must still decide there, and a Git file, a link out
// of the project or another working directory must ask.
test('Production Shield checks the Gate stash in real checkout layouts',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const fixture = realpathSync(mkdtempSync(join(tmpdir(), 'shield-git-gate-stash-')));
    t.after(() => rmSync(fixture, {recursive: true, force: true}));
    const outside = join(fixture, 'outside');
    mkdirSync(join(outside, '.git'), {recursive: true});
    const command = [...gatePublicSelectors, 'stash', 'apply'];
    const layouts = [
      ['directory', root => mkdirSync(join(root, '.gate', 'repos', 'public', '.git'), {recursive: true}), [
        ['object-id', [...command, '4f3c2b1'], 'allow', true],
        ['index', [...command, '--index', 'stash@{0}'], 'allow', true],
        ['extra-option', [...command, '--3way', 'stash@{0}'], 'ask', true],
        ['strict', [...command, '4f3c2b1'], 'ask', true, 'strict'],
      ]],
      ['gitfile', root => {
        mkdirSync(join(root, '.gate', 'repos', 'public'), {recursive: true});
        writeFileSync(join(root, '.gate', 'repos', 'public', '.git'), `gitdir: ${join(outside, '.git')}\n`);
      }, [['object-id', [...command, '4f3c2b1'], 'ask', false]]],
      ['outside-link', root => {
        mkdirSync(join(root, '.gate', 'repos'), {recursive: true});
        symlinkSync(outside, join(root, '.gate', 'repos', 'public'), 'junction');
      }, [['object-id', [...command, '4f3c2b1'], 'ask', false]]],
    ];
    for (const [layout, prepare, rows] of layouts) {
      const project = join(fixture, layout);
      mkdirSync(join(project, 'scripts'), {recursive: true});
      prepare(project);
      const cases = rows.map(([name, args, expected, , profile = 'recommended']) => ({
        name: `${layout}-${name}`, profile, argv: ['git', ...args], expected}));
      if (layout === 'directory') cases.push({name: 'directory-other-cwd', profile: 'recommended', expected: 'ask',
        input: {kind: 'shell', dialect: 'posix', dialect_version: null, original_input: {},
          source: `cd scripts && git ${[...command, '4f3c2b1'].join(' ')}`}});
      const file = join(fixture, `${layout}.json`);
      writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
      const report = evaluate(file, project, ['--details']);
      for (const [name, , , applies] of rows) {
        if (!applies) continue;
        const row = report.cases.find(entry => entry.name === `${layout}-${name}`);
        const matches = (row.evaluation.explanation ?? row.evaluation).matches;
        assert.ok(matches.some(match => match.applied && match.rule_id === rule),
          `${row.name}: ${JSON.stringify(matches.filter(match => match.applied))}`);
      }
    }
  });
