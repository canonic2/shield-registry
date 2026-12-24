// Hetzner Cloud 0.3.0: a setting for changes, `ask` by default. Reads were
// already allowed. Each review of changes gets an Allow in the same form, and
// commands that affect access, protection, secrets or stored data keep asking.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('hcloud', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('hcloud', version);
export const settings = {resource_changes: remoteSettings.resource_changes};
export const askByDefault = ['resource_changes'];

// The verbs of each review that ask with either value.
const always = {
  'mutate-server-power': [],
  'mutate-server': ['disable-protection', 'disable-backup'],
  'mutate-firewall': ['add-rule', 'delete-rule', 'replace-rules', 'remove-from-resource'],
  'mutate-image': ['disable-protection'],
  'mutate-network': ['remove-route', 'remove-subnet', 'expose-routes-to-vswitch', 'disable-protection'],
  'mutate-ssh-key': ['create'],
  'mutate-primary-ip': ['disable-protection'],
  'mutate-floating-ip': ['disable-protection'],
  'mutate-volume': ['disable-protection'],
  'mutate-load-balancer': ['delete-service', 'enable-public-interface', 'disable-protection'],
  'mutate-certificate': [],
  'mutate-placement-group': [],
  // Creating a storage box or subaccount takes a password.
  'mutate-storage-box': ['create', 'update-access-settings', 'disable-snapshot-plan', 'disable-protection'],
  'mutate-storage-box-snapshot': [],
  'mutate-storage-box-subaccount': ['create', 'change-home-directory', 'update-access-settings'],
  'mutate-zone': ['remove-records', 'set-records', 'change-primary-nameservers', 'import-zonefile', 'disable-protection'],
  'mutate-zone-rrset': ['remove-records', 'set-records', 'disable-protection'],
};
const reviews = Object.keys(always);
export const changedRules = [...reviews, 'mutate-completion'];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const addedCapabilities = [];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

function build() {
  const rules = structuredClone(old.rules);
  Object.assign(findEntry(rules, 'mutate-completion'), {decision: 'allow', reason: 'Print a shell completion script.'});
  const {executable} = findEntry(old.rules, 'mutate-server').conditions;
  const added = [];
  for (const [id, kept] of Object.entries(always)) {
    const verbs = findEntry(old.rules, id).conditions.arguments.values.at(-1).one_of;
    const missing = kept.filter(verb => !verbs.includes(verb));
    if (missing.length) throw Error(`${id} has no ${missing.join(', ')}`);
    const limited = names => {
      const conditions = structuredClone(findEntry(old.rules, id).conditions);
      conditions.arguments.values.splice(-1, 1, {one_of: names});
      return conditions;
    };
    added.push({id: `${id}-allowed`, when: allows('resource_changes'), decision: 'allow', reason: 'Create or change Hetzner Cloud resources.',
      conditions: limited(verbs.filter(verb => !kept.includes(verb)))});
    if (kept.length) added.push({id: `${id}-always`, decision: 'ask', reason: 'Change access or protection, or remove configuration or records.', conditions: limited(kept)});
  }
  reviewWhen(rules, 'resource_changes', reviews);
  // Without an SSH key, creating a server prints its root password.
  const create = structuredClone(findEntry(old.preconditions, 'server-create-ssh-key-path').conditions);
  create.arguments.forbid = ['--config', '--debug', '--debug-file', '--endpoint', '--hetzner-endpoint'];
  added.push({id: 'server-create-with-key', when: allows('resource_changes'), decision: 'allow', reason: 'Create a server that uses an SSH key.', conditions: create});
  added.push({id: 'unseen-input', decision: 'ask', reason: 'Send a private key or standard input that Shield cannot check.',
    conditions: {domain: 'argv', executable, arguments: {kind: 'risk_tokens', prefix: [],
      any_of: ['--key-file', {regex: '(?s)--key-file=.*'}, '-', {regex: '--[a-z-]+-file=-|--zonefile=-'}]}}});
  return {rules: [...rules, ...added], addedRules: added.map(({id}) => id)};
}
const built = build();
export const {addedRules} = built;

export async function buildPack() {
  return structuredClone({...old, version, settings: {...old.settings, ...settings}, rules: built.rules});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands[0].rule_ids.push(...addedRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/hcloud ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Adds one setting to
[0.2.0](../0.2.0/README.md). Reading stays allowed, and the context and file
checks are unchanged.

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | Creating, updating, attaching, resizing, labeling, starting and stopping resources, and adding DNS records |

\`server create\` follows the setting only with \`--ssh-key\`. Without a key,
\`hcloud\` prints the root password, so it asks.

With \`resource_changes: allow\`, changes can still cost money or interrupt a
service: \`server reset\`, \`poweroff\` and \`change-type\` are included.

## Asks with any setting

- Deleting resources, \`server rebuild\` and restoring a storage box snapshot;
- changing firewall rules, detaching a firewall, adding an SSH key, and storage
  box access;
- turning off protection, backups or snapshot plans;
- removing or replacing DNS records, name servers, routes, subnets and load
  balancer services, and importing a zone file;
- private keys, passwords and standard input;
- inference tokens, \`hcloud api\`, screenshots, and changing the CLI's own
  context or configuration;
- custom endpoints, configuration files and debug output;
- commands the pack does not name.

Commands that print passwords or tokens, and files outside the approved
folders, stay refused.

Regenerate with \`npm run build:pack -- hcloud\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hcloud/hcloud-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
