import assert from 'node:assert/strict';
import test from 'node:test';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {remoteSettings} from '../../../src/packs/shared/remote-settings.mjs';
import {compareVersions} from '../../../src/registry/catalog-history.mjs';
import {json} from '../../../test-support/pack-release.mjs';

const root = new URL('../../../', import.meta.url);
const latest = new Map();
for (const path of json('release.json', root).packs) {
  const [, owner, name, version] = path.split('/');
  const id = `${owner}/${name}`;
  if (!latest.has(id) || compareVersions(version, latest.get(id).version) > 0)
    latest.set(id, {version, directory: new URL('./', new URL(path, root))});
}

// Match the same operation with the setting omitted and with either answer.
// A declaration alone doesn't prove the default reaches the intended rule.
function hasExample(rows, name, fallback, permissive) {
  const variants = new Map();
  for (const {name: _, settings = {}, expected, ...request} of rows) {
    const {[name]: value, ...other} = settings;
    if (Object.keys(other).length) continue;
    const key = JSON.stringify(request);
    if (!variants.has(key)) variants.set(key, new Map());
    variants.get(key).set(value, expected);
  }
  return [...variants.values()].some(row => row.get(undefined) === fallback
    && row.get(permissive) === 'allow' && row.get('ask') === 'ask');
}

for (const [id, {directory}] of latest) {
  test(`${id} defaults to loose unless an action changes remote resources`, async () => {
    const pack = json('pack.yml', directory);
    if (!pack.settings) return;
    const rows = (await caseDocuments(directory)).flatMap(document => document.cases);
    for (const [name, setting] of Object.entries(pack.settings)) {
      const key = `${id}.${name}`;
      // These can widen an explicit repository boundary. Without a list
      // there is no boundary and none of these questions applies.
      if (id === 'canonic/github' && ['repository_writes', 'unlisted_reads', 'read_all_repositories'].includes(name)) {
        assert.deepEqual(setting.setup.ask_when, [{setting: 'repository', set: true}], key);
        assert.equal(setting.default, name === 'repository_writes' ? undefined : false, key);
      } else if (key === 'canonic/opensearch-elasticsearch.local_http') {
        // Port 9200 alone doesn't identify the service listening there.
        assert.equal(setting.default, false, key);
      } else if (setting.type !== 'choice' || name.startsWith('codex_host_')
          || ['host_node_tests', 'package_manager'].includes(name)) {
        // Don't preselect a profile, path, manager or extra host permission.
        assert.equal(setting.default, undefined, key);
      } else {
        // Node keeps 'enabled' so saved project_node_tests answers still work.
        const permissive = key === 'canonic/node.project_node_tests' ? 'enabled' : 'allow';
        const expected = name === 'resource_changes' ? 'ask' : 'allow';
        if (name === 'resource_changes') assert.deepEqual(setting, remoteSettings.resource_changes, key);
        assert.equal(setting.default, expected === 'allow' ? permissive : 'ask', key);
        assert.ok(hasExample(rows, name, expected, permissive), `${key} needs matching default, allow and ask fixtures`);
      }
    }
  });
}
