// Ansible 0.4.0: settings for playbook runs, `ask` by default, and for Galaxy
// installs and publishing. The default rules already check the paths a command
// names, so a request allowed here is still limited to the approved folders.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {asks, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {contains, outsideValue, regex, rule} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';
import {commandInventory} from './build-allow-by-default.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('ansible', '0.3.0');
export const version = '0.4.0';
export const directory = packDirectory('ansible', version);
export const settings = {resource_changes: remoteSettings.resource_changes, ...pickSettings('package_additions', 'package_publishing')};
export const askByDefault = ['resource_changes'];
const galaxy = ['ansible-galaxy-change', 'ansible-galaxy-role-change'];
export const changedRules = ['ansible-playbook-run', ...galaxy];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const addedCapabilities = ['risk-token-exceptions-v1'];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

const elsewhere = String.raw`(?:/|~|(?:[^\s]*/)?\.\.(?:/|$)|(?:[^\s]*/)?\.(?:git|shield|ssh|aws|env|mcp\.json|codex|claude)(?:/|$))`;
const remoteSource = regex(String.raw`(?s)(?:https?|git|git\+[a-z]+|ssh|file):.*|[\w.-]+@[\w.-]+:.*`);

function build() {
  const rules = structuredClone(old.rules);
  reviewWhen(rules, 'resource_changes', ['ansible-playbook-run']);

  // Runs asked in 0.3.0, so it left these options unchecked. Abbreviations of
  // a long option count too. An inspection option runs nothing, so a command
  // with one keeps its 0.3.0 decision.
  const {executable: playbook, arguments: run} = findEntry(old.rules, 'ansible-playbook-run').conditions;
  const {forbid: inspection, unknown_options: _, ...known} = run;
  const added = [rule('ansible-playbook-credentials', playbook, {...contains([
    regex('-[vbCDh]*[kKJ].*'), regex('--a[a-z-]*'), regex('(?s)--(?:p|k|va)[a-z-]*(?:=.*)?'),
    regex('(?s)--(?:become-p|conn-p|connection-p)[a-z-]*(?:=.*)?'), regex('(?s)--(?:ss|sf|sc)[a-z-]*(?:=.*)?'),
    regex(`(?s)(?:-e|--e[a-z-]*=)?@${elsewhere}.*`), outsideValue,
  ]), except_options: inspection.map(name => ({...structuredClone(known), flags: [...known.flags, '-k', '-K', '-J'], require_any: [name]}))},
  {reason: 'Run a playbook with a named key, password, SSH option, or a file outside the project.'})];

  const verbs = ['install', 'publish', 'import'];
  for (const id of galaxy) {
    const entry = findEntry(rules, id);
    const name = id.replace('-change', '');
    const {executable} = entry.conditions;
    const split = names => {
      const conditions = structuredClone(entry.conditions);
      conditions.arguments.prefix.splice(-1, 1, {one_of: names});
      return conditions;
    };
    // Installing what a requirements file declares does not ask.
    const install = split(['install']);
    install.arguments.forbid = ['-r', '--requirements-file', '--role-file'];
    added.push({id: `${name}-install`, when: asks('package_additions'), decision: 'ask', reason: 'Install a role or collection.', conditions: install},
      {id: `${name}-publish`, when: asks('package_publishing'), decision: 'ask', reason: 'Publish a role or collection to Galaxy.', conditions: split(['publish', 'import'])});
    const actions = entry.conditions.arguments.prefix.at(-1);
    actions.one_of = actions.one_of.filter(verb => !verbs.includes(verb));
    const type = id === 'ansible-galaxy-change' ? [{one_of: ['role', 'collection']}] : [];
    for (const [suffix, lead] of [['', []], ['-verbose', [regex('-v+|--verbose')]]])
      added.push(rule(`${name}-source${suffix}`, executable, contains(['-s', regex('(?s)-s.+'), regex('(?s)--serv.*'),
        '-c', '--ignore-certs', '--disable-gpg-verify', regex('(?s)--(?:to|api-)[a-z-]*(?:=.*)?'),
        remoteSource, regex(`(?s)${elsewhere}.*`), outsideValue], [...lead, ...type, {one_of: verbs}]),
      {reason: 'Install from or publish to another source, without its checks, or with a file outside the project.'}));
  }
  return {rules: [...rules, ...added], addedRules: added.map(({id}) => id)};
}
const built = build();
export const {addedRules} = built;

export async function buildPack() {
  return structuredClone({...old, version, settings,
    capabilities: [...new Set([...old.capabilities, 'settings-v1', ...addedCapabilities])], rules: built.rules});
}
export const commandIndex = async () => `${JSON.stringify(commandInventory(await buildPack()), null, 2)}\n`;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/ansible ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Adds three settings to
[0.3.0](../0.3.0/README.md). Syntax checks, listings, inventory, documentation
and configuration stay allowed.

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | \`ansible-playbook\` runs, \`--check\` included |
| \`package_additions\` | \`allow\` | \`ansible-galaxy install ROLE\`, \`role install\` and \`collection install\`. Installing from a requirements file does not ask with either value |
| \`package_publishing\` | \`allow\` | \`ansible-galaxy collection publish\` and \`role import\` |

With \`resource_changes: allow\`, a playbook can change or delete anything its
tasks name, on every host in its inventory and on this computer. Shield checks
the paths in the command and does not read playbooks.

## Asks with any setting

- One-off modules with \`ansible PATTERN\`, \`ansible-console\` and
  \`ansible-pull\`;
- playbook runs that name a private key, a password or Vault option, or extra
  SSH arguments. Configure those in the inventory or \`ansible.cfg\` instead;
- playbooks, inventories and \`-e @FILE\` outside the approved folders;
- Galaxy installs from a URL, Git or another server, without certificate or
  signature checks, or with a token;
- Galaxy \`remove\`, \`delete\` and \`setup\`;
- \`ansible-vault\` view, edit, rekey and decryption to standard output.

Decrypting a Vault file in place or to a file stays refused.

Regenerate with \`npm run build:pack -- ansible\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
