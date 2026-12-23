// The fixture runner approves only its project, so these requests go through
// the agent hook, which also approves the agent's temporary folders.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-sort-output.mjs';
import {hookRows as sortRows} from '../../../src/packs/baseline/sort-output-cases.mjs';
import {directory as node, version as nodeVersion} from '../../../src/packs/node/build-working-scripts.mjs';
import {hookRows as nodeRows} from '../../../src/packs/node/working-script-cases.mjs';
import {directory as prisma, version as prismaVersion} from '../../../src/packs/prisma/build-schema-checks.mjs';
import {hookRows as prismaRows} from '../../../src/packs/prisma/schema-check-cases.mjs';

const packs = [['baseline', baseline, baselineVersion], ['node', node, nodeVersion], ['prisma', prisma, prismaVersion]];
// Any file outside the temporary folders and the fixture project.
const outside = fileURLToPath(new URL('../../../scripts/build-pack.mjs', import.meta.url));

test('Baseline, Node and Prisma together decide commands in the session scratchpad',
  {skip: !process.env.SHIELD_BINARY || process.platform === 'win32'}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-scratchpad-')));
  // Shield approves no temporary folder that contains the home folder.
  const home = mkdtempSync(fileURLToPath(new URL('../../../node_modules/.shield-home-', import.meta.url)));
  t.after(() => [root, home].forEach(folder => rmSync(folder, {recursive: true, force: true})));
  const [project, scratch] = ['project', 'scratch'].map(name => join(root, name));
  for (const folder of [join(project, '.shield'), join(project, 'tools'), scratch]) mkdirSync(folder, {recursive: true});
  for (const [name, directory] of packs) copyFileSync(new URL('pack.yml', directory), join(project, `.shield/${name}.yml`));
  writeFileSync(join(project, '.shield/config.yml'), JSON.stringify({schema_version: 2,
    packs: packs.map(([name, , version]) => ({id: `canonic/${name}`, version, path: `${name}.yml`}))}));
  writeFileSync(join(project, 'tools/check.mjs'), '');
  for (const file of ['scan.mjs', 'in.txt', 'schema.prisma', 'a.prisma', 'b.prisma']) writeFileSync(join(scratch, file), '');
  symlinkSync(outside, join(scratch, 'link.mjs'));

  const env = {...process.env, HOME: home, XDG_CACHE_HOME: join(home, 'cache')};
  delete env.NODE_OPTIONS;
  const shield = (args, input) => execFileSync(process.env.SHIELD_BINARY, args, {encoding: 'utf8', env, input, timeout: 60_000});
  shield(['init', '--project', project, '--no-setup', '--no-baseline', '--cache-dir', join(project, '.shield/cache'), '--json']);
  const decide = command => {
    const reply = JSON.parse(shield(['__internal', 'native-hook', '--project', project, '--agent', 'claude', '--event', 'PreToolUse'],
      JSON.stringify({hook_event_name: 'PreToolUse', tool_name: 'Bash', cwd: project, session_id: 'acme-scratchpad',
        tool_use_id: 'acme-command', tool_input: {command}})));
    const {permissionDecision = 'allow', permissionDecisionReason} = reply.hookSpecificOutput ?? {};
    return {decision: permissionDecision, reason: permissionDecisionReason};
  };
  const rows = [sortRows, nodeRows, prismaRows].flatMap(cases => cases({scratch, outside}));
  const unexpected = rows.map(([command, expected]) => ({command, expected, ...decide(command)}))
    .filter(({expected, decision}) => decision !== expected);
  assert.deepEqual(unexpected, []);
});
