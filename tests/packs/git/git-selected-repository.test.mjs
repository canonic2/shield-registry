// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const path = relative => fileURLToPath(new URL(relative, new URL('../../', import.meta.url)));
test('Git preserves ordinary decisions for commands selecting an in-project repository', { skip: !process.env.SHIELD_BINARY }, t => {
  const fixture = mkdtempSync(join(tmpdir(), 'shield-git-selected-'));
  t.after(() => rmSync(fixture, { recursive: true, force: true }));
  const project = join(fixture, 'project');
  const outside = join(fixture, 'outside');
  mkdirSync(join(project, 'meta', 'acme', '.git'), { recursive: true });
  mkdirSync(join(project, 'src'));
  mkdirSync(outside);
  writeFileSync(join(project, 'src', 'app.js'), 'export const value = 1;\n');
  writeFileSync(join(project, 'gitfile'), `gitdir: ${outside}\n`);
  symlinkSync(outside, join(project, 'linked-git-dir'), 'junction');
  const selectors = ['--git-dir=meta/acme/.git', '--work-tree=.'];
  const allow = ['allow', 'allow', 'allow'];
  const routine = ['allow', 'allow', 'ask'];
  const review = ['ask', 'ask', 'ask'];
  const commands = [
    ['revision', ['rev-parse', 'HEAD'], allow],
    ['blob', ['rev-parse', 'HEAD:src/app.js'], allow],
    ['hash', ['hash-object', 'src/app.js'], allow],
    ['hash-write', ['hash-object', '-w', 'src/app.js'], routine],
    ['diff', ['diff', '--name-status', 'HEAD...refs/remotes/origin/main', '--', 'src/'], allow],
    ['rebase', ['rebase', 'refs/remotes/origin/main'], routine],
    ['rebase-continue', ['rebase', '--continue'], routine],
    ['rebase-abort', ['rebase', '--abort'], routine],
    ['rebase-exec', ['rebase', '--exec', 'true', 'origin/main'], review],
    ['diff-external', ['diff', '--ext-diff', 'HEAD'], review],
  ];
  const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
    commands.flatMap(([name, args, decisions]) => [
      ['plain', []], ['selected', selectors], ['separate', ['--git-dir', 'meta/acme/.git', '--work-tree', '.']],
    ].flatMap(([label, prefix]) => {
      const argv = ['git', ...prefix, ...args];
      const row = { profile, expected: decisions[index] };
      return [{ ...row, name: `${label}-${name}-${profile}-argv`, argv },
        { ...row, name: `${label}-${name}-${profile}-shell`,
          input: { kind: 'shell', dialect: 'bash', original_input: {}, source: argv.join(' ') } }];
    })));
  const unresolved = [
    ['gitfile', ['--git-dir=gitfile', '--work-tree=.']],
    ['outside', [`--git-dir=${outside}`, '--work-tree=.']],
    ['linked-outside', ['--git-dir=linked-git-dir', '--work-tree=.']],
    ['missing', ['--git-dir=missing/.git', '--work-tree=.']],
    ['other-work-tree', ['--git-dir=meta/acme/.git', '--work-tree=src']],
    ['repeated', ['--git-dir=gitfile', ...selectors]],
  ];
  for (const [name, prefix] of unresolved) {
    cases.push({ name: `unresolved-${name}`, profile: 'recommended', expected: 'deny',
      argv: ['git', ...prefix, 'rev-parse', 'HEAD'] });
  }
  const file = join(project, 'cases.json');
  writeFileSync(file, JSON.stringify({ schema_version: 1, cases }));
  for (const [gitVersion, baselineVersion] of [['0.13.0', '0.21.5'], ['0.13.1', '0.21.9']]) {
    const pack = path(`../packs/canonic/git/${gitVersion}/pack.yml`);
    const baseline = path(`../packs/canonic/baseline/${baselineVersion}/pack.yml`);
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack,
      '--with-pack', baseline, '--cases', file, '--details'], { cwd: project, encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    const failures = report.cases?.filter(row => !row.passed).map(({ name, actual, expected, evaluation }) =>
      ({ name, actual, expected, matches: evaluation?.matches.map(match => match.rule_id) }));
    assert.equal(result.status, 0, `Git ${gitVersion}: ${JSON.stringify(failures ?? report)}${result.stderr}`);
  }
});
