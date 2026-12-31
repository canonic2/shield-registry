import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {addedGates, addedRules, buildPack, caseFiles, changedGates, changedRules, commandIndex, directory, guide, previous, tool, version}
  from '../../../src/packs/hub/build-recreate-and-update.mjs';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-text-filters.mjs';
import {laterTools} from '../../../src/packs/hub/command-inventory.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const ids = entries => entries.map(({id}) => id);
const changed = (before, after) => before.filter((entry, index) => JSON.stringify(entry) !== JSON.stringify(after[index]));

test('the candidate only adds the commands of Hub 0.95.0 and 0.97.0 to 0.3.0', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());

  assert.deepEqual(ids(pack.rules), [...ids(old.rules), ...addedRules]);
  assert.deepEqual(ids(changed(old.rules, pack.rules)).sort(), [...changedRules].sort());
  for (const rule of old.rules) assert.equal(pack.rules.find(({id}) => id === rule.id).decision, rule.decision, rule.id);
  assert.deepEqual(ids(pack.preconditions), [...ids(old.preconditions), ...addedGates]);
  assert.deepEqual(ids(changed(old.preconditions, pack.preconditions)).sort(), [...changedGates].sort());
  assert.deepEqual(pack.rules.filter(({id, decision}) => addedRules.includes(id) && decision !== 'allow').map(({id}) => id),
    ['hook-approve', 'update', 'leading-workspace-option', 'leading-workspace-option-attached', 'leading-json-workspace-option']);

  assert.deepEqual(laterTools, [tool]);
  const {[tool]: permission, ...permissions} = pack.mcp_integrations.hub.permissions;
  assert.equal(permission, 'allow');
  assert.deepEqual(permissions, old.mcp_integrations.hub.permissions);
  const rest = ({version, rules, preconditions, mcp_integrations, ...others}) => others;
  assert.deepEqual(rest(pack), rest(old));
});

// Local releases supply Shield. CI runs the checks above.
test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY},
  () => assertShieldFixtures(directory));

test('leading -w before a subcommand names the supported option order (#182)',
  {skip: !process.env.SHIELD_BINARY || process.platform === 'win32'}, t => {
  const {decide} = scratchpad(t, [['baseline', baseline, baselineVersion], ['hub', directory, version]]);
  for (const command of [
    'hub -w acme task show --json',
    'hub -w acme status --json',
    'hub --workspace=acme task show --json',
  ]) {
    const result = decide(command);
    assert.equal(result.decision, 'ask', command);
    assert.match(`${result.reason} ${result.context}`, /Put -w after the subcommand/i, command);
  }
  assert.equal(decide('hub task show -w acme --json').decision, 'allow');
  assert.equal(decide('hub -w acme -- echo ok').decision, 'allow');
  const bare = decide('hub -w acme');
  assert.equal(bare.decision, 'ask');
  assert.doesNotMatch(`${bare.reason} ${bare.context}`, /Put -w after the subcommand/i);
});
