import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {addedGates, addedRules, buildPack, caseFiles, changedRules, commandIndex, directory, guide, previous, tool}
  from '../../../src/packs/hub/build-recreate-and-update.mjs';
import {laterTools} from '../../../src/packs/hub/command-inventory.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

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
  assert.deepEqual(changed(old.preconditions, pack.preconditions), []);
  assert.deepEqual(pack.rules.filter(({id, decision}) => addedRules.includes(id) && decision !== 'allow').map(({id}) => id),
    ['hook-approve', 'update']);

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
