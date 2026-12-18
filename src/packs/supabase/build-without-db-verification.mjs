import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {compatibilityCases} from './without-db-verification-cases.mjs';
export const previous = packDirectory('supabase', '0.2.0');
export const directory = packDirectory('supabase', '0.2.1');
export async function release() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.2.1';
  pack.engines.shield = '>=0.88.0, <1.0.0';
  pack.capabilities = pack.capabilities.filter(name => name !== 'supabase-test-db-v1');
  delete pack.settings.test_db_container;
  const rule = pack.rules.find(rule => rule.id === 'test-db-local');
  delete rule.when;
  delete rule.requirements;
  delete rule.on_unmet;
  rule.decision = 'ask';
  rule.reason = 'Review database code execution by checkout pgTAP tests.';
  const cases = (await caseDocuments(previous)).map((document, index) => [`cases${index ? `-${index + 1}` : ''}.json`, document]);
  cases.push([`cases-${cases.length + 1}.json`, compatibilityCases()]);
  return {pack, cases, guide: `# Supabase permissions 0.2.1

Requires Shield \`>=0.88.0, <1.0.0\`. Shield no longer supports local
database verification through \`supabase-test-db-v1\` or
\`supabase_test_db\`. This pack has no \`test_db_container\` setting.
When updating from 0.2.0, remove that setting from local pack configuration.
\`supabase test db\` asks because it executes database code; a previously
reviewed container ID no longer grants automatic permission. Options, selected
paths and remote database forms continue to ask through the existing CLI rules.

Other policy, hosted read-only SQL configuration, inventory and retained CLI/MCP
compatibility follow [0.2.0](../0.2.0/README.md). No Supabase interface is retired;
the three subsequent published feature release retention window is unchanged.
The verifier removal is a Shield compatibility migration, not CLI retirement.

Regenerate with \`npm run build:pack -- supabase\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs\`.
`};
}
export async function build() { await writeRelease(directory, previous, await release()); }
if (isMain(import.meta.url)) await build();
