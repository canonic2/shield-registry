// SSH 0.3.0: let a setting name the hosts agents may copy files to and from,
// and allow local copies and read-only key commands.
//
// `ssh` itself keeps asking. Shield 0.92 reviews it in every shell command,
// whatever a pack allows, because the host runs code Shield cannot inspect.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {retainedCases} from '../shared/action-settings.mjs';
import {readable, regex, rule, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export {nowAllowed};
export const previous = packDirectory('ssh', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('ssh', version);
export const settings = {};
export const listSettings = {
  ssh_hosts: {
    type: 'list', items: {type: 'string', match: {regex: '(?:[A-Za-z0-9_][A-Za-z0-9._-]*@)?[A-Za-z0-9][A-Za-z0-9.-]*'}, max_length: 255}, max_items: 16,
    description: 'Hosts agents may copy project files to and from with scp and rsync, written as in the command: a host name, a name from your SSH configuration, or user@host. Other hosts ask. Running commands on a host with ssh always asks.',
    setup: {question: 'Let agents copy files to and from specific SSH hosts?', unset: 'Ask for every host', value: 'These hosts', placeholder: 'staging.example.com, deploy@app.example.com'},
  },
};
export const addedCapabilities = ['access-paths-v1', 'argument-path-indices-v1', 'argument-paths-v1', 'location-v1', 'preconditions-v1', 'requirements-v1', 'setting-list-branches-v1',
  'setting-prefixes-v1', 'unknown-options-v1'];
export const changedRules = [];
export const changedGates = [];
export const addedGates = ['scp-listed-host', 'rsync-listed-host'];
export const removedRules = [];
export const packFields = {};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const program = name => ({one_of: [name, `/usr/bin/${name}`, `/usr/local/bin/${name}`, `/opt/homebrew/bin/${name}`]});
const host = {setting: 'ssh_hosts'};
// A copy names one remote path, and no other word in it has a colon. So the
// gate can require any word that starts with a listed host.
const remote = regex('(?s)[^-:/][^:/]*:.*');
const local = regex('[^:-][^:]*');
const when = [{setting: 'ssh_hosts', set: true}];
const gates = ['scp', 'rsync'].map(name => ({
  id: `${name}-listed-host`, when, reason: 'Copy files only to and from listed hosts.',
  conditions: {domain: 'argv', executable: program(name), arguments: {kind: 'risk_tokens', prefix: [], any_of: [remote]}},
  requires_any: [{arguments: {kind: 'risk_tokens', prefix: [], any_of: [{prefix: [host, ':']}]}}],
  on_unmet: {decision: 'ask', message: 'The ssh_hosts setting does not list this host.'},
}));
/** Every order of up to `most` options, each a single word or a word with a value. */
function optionLeads(single, pairs, most) {
  const kinds = [[single], ...pairs];
  let last = [[]];
  const all = [[]];
  for (let count = 0; count < most; count += 1) {
    last = last.flatMap(lead => kinds.map(kind => [...lead, ...kind]));
    all.push(...last);
  }
  return all;
}

function newRules() {
  const none = {kind: 'none'};
  /** Check the operand at each index as a path. */
  const paths = (indices, words, values = []) => ({
    requirements: {argument_paths: {grammar: {kind: 'options', prefix: [], flags: [], values, operands: true, unknown_options: 'skip', short_clusters: false},
      operand_indices: indices, operands: words}},
    on_unmet: {decision: 'ask', message: 'Name files inside the approved folders, away from protected settings.'},
  });
  const allow = (id, name, prefix, rest, reason, extra) => ({...rule(id, program(name), {kind: 'sequence', prefix, rest}, {decision: 'allow', reason}), ...extra});

  const scpLeads = optionLeads(regex('-[rpqCv346]+'), [['-P', regex('[0-9]{1,5}')]], 2);
  const rsyncSingle = regex('-[avzhrtnPcCiuxSWpgoDHAX46lqm]+|--(?:archive|verbose|compress|progress|partial|stats|human-readable|dry-run|checksum|itemize-changes|update|ignore-existing|size-only|mkpath|recursive|times|links|perms|quiet)|--(?:exclude|include|info|bwlimit|max-size|min-size)=[^/~:][^:]*');
  const rsyncLeads = optionLeads(rsyncSingle, [[{one_of: ['--exclude', '--include']}, regex('[^:-][^:]*')]], 3);

  // A local copy has no host to find, so one grammar takes any number of
  // options and sources and checks every operand. It refuses other options.
  const localCopy = {kind: 'options', prefix: [],
    flags: [...[...'avzhrtnPcCiuxSWpgoDHAX46lqm'].map(letter => `-${letter}`), ...['archive', 'verbose', 'compress', 'progress', 'partial', 'stats',
      'human-readable', 'dry-run', 'checksum', 'itemize-changes', 'update', 'ignore-existing', 'size-only', 'mkpath', 'recursive', 'times', 'links',
      'perms', 'quiet'].map(name => `--${name}`)],
    values: ['--exclude', '--include', '--info', '--bwlimit', '--max-size', '--min-size'],
    operands: {match: regex('[^:-][^:]*'), min: 2, max: 64}};
  const rsyncLocal = {...rule('rsync-local', program('rsync'), localCopy, {decision: 'allow', reason: 'Copy files inside the project.'}),
    requirements: {argument_paths: {grammar: localCopy, operands: writable}},
    on_unmet: {decision: 'ask', message: 'Name files inside the approved folders, away from protected settings.'}};

  const copies = (name, leads, values) => leads.flatMap((lead, index) => [
    ...(name === 'rsync' ? [] : [allow(`${name}-local-${index}`, name, [...lead, local, local], none, 'Copy files inside the project.', paths([0, 1], writable, values))]),
    {...allow(`${name}-upload-${index}`, name, [...lead, local, remote], none, 'Copy project files to a listed host.', paths([0], readable, values)), when},
    {...allow(`${name}-upload-two-${index}`, name, [...lead, local, local, remote], none, 'Copy project files to a listed host.', paths([0, 1], readable, values)), when},
    {...allow(`${name}-download-${index}`, name, [...lead, remote, local], none, 'Copy files from a listed host into the project.', paths([1], writable, values)), when},
  ]);
  return [
    ...copies('scp', scpLeads, ['-P']),
    ...copies('rsync', rsyncLeads, ['--exclude', '--include']),
    rsyncLocal,
    allow('ssh-keygen-fingerprint', 'ssh-keygen', [{one_of: ['-lf', '-lvf']}, regex('[^-].*')], none, 'Show a key\'s fingerprint.', paths([0], readable)),
    allow('ssh-keygen-fingerprint-split', 'ssh-keygen', ['-l', '-f', regex('[^-].*')], none, 'Show a key\'s fingerprint.', paths([0], readable)),
    allow('ssh-keygen-find-host', 'ssh-keygen', ['-F', regex('[^-].*')], none, 'Look up a known host.'),
    allow('ssh-keygen-find-host-file', 'ssh-keygen', ['-F', regex('[^-].*'), '-f', regex('[^-].*')], none, 'Look up a known host.', paths([1], readable)),
    allow('ssh-add-list', 'ssh-add', [{one_of: ['-l', '-L']}], none, 'List the public keys the agent holds.'),
  ];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  pack.settings = structuredClone(listSettings);
  pack.capabilities = [...new Set([...pack.capabilities, 'settings-v1', ...addedCapabilities])];
  pack.preconditions = structuredClone(gates);
  pack.rules.push(...structuredClone(built));
  return pack;
}

/** The command index, with each new rule beside the review of its tool. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const owner = id => index.commands.map(({name}) => name).filter(name => id.startsWith(`${name}-`)).sort((a, b) => b.length - a.length)[0];
  for (const command of index.commands) command.rule_ids.push(...addedRules.filter(id => owner(id) === command.name));
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# SSH permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Hosts

Copying to or from a host asks until \`ssh_hosts\` names it. List each one as
commands write it: \`staging.example.com\`, a name from your SSH configuration,
or \`deploy@app.example.com\`. A listed \`host\` does not cover
\`root@host\`. With a host listed, these run without asking:

\`\`\`sh
scp dist/acme.tar.gz staging.example.com:/srv/acme/
rsync -avz --exclude node_modules dist/ staging.example.com:/srv/acme/
rsync -a staging.example.com:/srv/acme/logs/ build/logs/
\`\`\`

An upload can replace files on the host, and Shield does not check which.
Uploading a folder sends everything in it, including a file such as \`.env\`
that would ask if named itself.

## Allowed without a setting

Copies between project folders with \`scp\` and \`rsync\`, the latter from any
number of sources and with any number of the options above, key fingerprints,
known-host lookups, and listing the keys an agent holds.

## Always asks

- \`ssh\`, for any host and command: Shield cannot inspect what runs there;
- other options, such as \`-e\`, \`-i\`, \`-F\` and \`-o\`. Put a host's key and
  proxy in your SSH configuration instead;
- files outside the approved folders, or a protected one such as \`.env\`;
- \`rsync --delete\` and \`--remove-source-files\`, and following symbolic links;
- \`sftp\`, creating or changing keys, and changing the agent's keys.

Regenerate with \`npm run build:pack -- ssh\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/ssh/ssh-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
