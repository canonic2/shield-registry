// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {currentDirectory} from '../../../src/packs/shared/build-current-tool-packs.mjs';

// A Gate MCP project outside the approved roots, typically a worktree beside
// the main checkout, and one inside a protected folder each get the message
// for their own unmet condition. The decisions stay the same.
test('Gate MCP project refusals name the unmet condition and the next step', {skip: !process.env.SHIELD_BINARY}, () => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), 'gate-guidance-')));
  const sibling = realpathSync(mkdtempSync(join(tmpdir(), 'gate-guidance-feature-')));
  try {
    mkdirSync(join(project, '.shield'));
    mkdirSync(join(project, '.gate', 'worktrees', 'feature'), {recursive: true});
    const binding = {gate: {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'},
      agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};
    const outside = 'outside the approved roots';
    const protectedFolder = 'inside a protected folder';
    const rows = [
      ['project-root', project, 'allow', []],
      ['nested-worktree', join(project, '.gate', 'worktrees', 'feature'), 'allow', []],
      ['sibling-worktree', sibling, 'ask', [outside]],
      ['protected-folder', join(project, '.shield'), 'ask', [protectedFolder]],
    ];
    const cases = rows.map(([name, path, expected]) => ({name, profile: 'recommended', mcp: binding, expected,
      input: {kind: 'mcp', server: 'gate', tool: 'status', arguments: {project: path}, original_input: {}}}));
    const file = join(project, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--details',
      '--pack', new URL('pack.yml', currentDirectory('gate')).pathname, '--cases', file],
    {cwd: project, encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024});
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    for (const [name, , , messages] of rows) {
      const text = JSON.stringify(report.cases.find(row => row.name === name).evaluation);
      for (const message of [outside, protectedFolder])
        assert.equal(text.includes(message), messages.includes(message), `${name}: ${message}`);
    }
  } finally {
    rmSync(project, {recursive: true, force: true});
    rmSync(sibling, {recursive: true, force: true});
  }
});
