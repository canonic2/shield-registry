import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/gate/build-leased-destination.mjs';
import {cases, cli, push} from '../../../src/packs/gate/leased-destination-cases.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings({
  ...builder,
  cases,
  settings: {},
  nowAllowed: [],
  changedRules: ['push-force-with-lease', 'mcp-push-force-with-lease-destination'],
  addedRules: [],
  changedGates: ['mcp-push-force-with-lease-destination-project-boundary', 'mcp-push-force-with-lease-target'],
  addedGates: ['leased-push-target'],
});

test('a leased push from a nested worktree can name just the remote destination',
  {skip: !process.env.SHIELD_BINARY}, () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'gate-lease-')));
    try {
      const project = join(root, '.gate', 'worktrees', 'review');
      mkdirSync(project, {recursive: true});
      const protectedFolder = join(root, '.shield');
      mkdirSync(protectedFolder);
      const file = join(root, 'cases.json');
      const cliRequest = cli('--project', project, 'origin', '--destination', 'ACME-389-Update-Counts');
      for (const [directory, expected] of [[builder.previous, 'ask'], [builder.directory, 'allow']]) {
        writeFileSync(file, JSON.stringify({schema_version: 2, cases: [
          {name: 'cli-worktree', ...cliRequest, expected},
          {name: 'cli-worktree-review', ...cliRequest, settings: {force_pushes: 'ask'}, expected: 'ask'},
          {name: 'cli-worktree-protected', ...cli('--project', project, 'origin', '--destination', 'main'), expected: 'ask'},
          {name: 'cli-protected-folder', ...cli('--project', protectedFolder, 'origin', '--destination', 'review'), expected: 'ask'},
        ]}));
        runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file], {cwd: root});
      }
      const mcpRequest = push({project, destination_branch: 'ACME-389-Update-Counts'});
      writeFileSync(file, JSON.stringify({schema_version: 2, cases: [
        {name: 'mcp-worktree', ...mcpRequest, expected: 'allow'},
        {name: 'mcp-worktree-review', ...mcpRequest, settings: {force_pushes: 'ask'}, expected: 'ask'},
        {name: 'mcp-worktree-protected', ...push({project, destination_branch: 'main'}), expected: 'ask'},
        {name: 'mcp-protected-folder', ...push({project: protectedFolder, destination_branch: 'review'}), expected: 'ask'},
      ]}));
      runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', builder.directory)), [file], {cwd: root});
    } finally {
      rmSync(root, {recursive: true, force: true});
    }
  });
