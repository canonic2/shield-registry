// These requests use the agent's temporary folders, so they go through the hook.
import assert from 'node:assert/strict';
import {mkdirSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-sort-output.mjs';
import {hookRows as sortRows} from '../../../src/packs/baseline/sort-output-cases.mjs';
import {directory as node, version as nodeVersion} from '../../../src/packs/node/build-working-scripts.mjs';
import {hookRows as nodeRows} from '../../../src/packs/node/working-script-cases.mjs';
import {directory as prisma, version as prismaVersion} from '../../../src/packs/prisma/build-schema-checks.mjs';
import {hookRows as prismaRows} from '../../../src/packs/prisma/schema-check-cases.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const packs = [['baseline', baseline, baselineVersion], ['node', node, nodeVersion], ['prisma', prisma, prismaVersion]];
// Any file outside the temporary folders and the fixture project.
const outside = fileURLToPath(new URL('../../../scripts/build-pack.mjs', import.meta.url));

test('Baseline, Node and Prisma together decide commands in the session scratchpad',
  {skip: !process.env.SHIELD_BINARY || process.platform === 'win32'}, t => {
  const {project, scratch, decide} = scratchpad(t, packs);
  mkdirSync(join(project, 'tools'));
  writeFileSync(join(project, 'tools/check.mjs'), '');
  for (const file of ['scan.mjs', 'in.txt', 'schema.prisma', 'a.prisma', 'b.prisma']) writeFileSync(join(scratch, file), '');
  symlinkSync(outside, join(scratch, 'link.mjs'));

  const rows = [sortRows, nodeRows, prismaRows].flatMap(cases => cases({scratch, outside}));
  const unexpected = rows.map(([command, expected]) => ({command, expected, ...decide(command)}))
    .filter(({expected, decision}) => decision !== expected);
  assert.deepEqual(unexpected, []);
});
