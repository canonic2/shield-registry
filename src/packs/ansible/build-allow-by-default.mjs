// Ansible 0.3.0: allow Ansible by default.
//
// 0.2.0 asked about every invocation of every Ansible executable, including
// `ansible-playbook --syntax-check`, `ansible-doc` and `ansible-config list`.
// Ansible's own default action runs tasks on hosts, so that form is the one to
// name. Decisions follow this order:
//
// 1. Check paths: playbooks, inventories, keys, password files, module paths,
//    configuration and outputs outside the approved folders ask.
// 2. Deny writing decrypted Vault plaintext to a file.
// 3. Ask for named medium-risk forms: playbook runs (check mode included),
//    ad-hoc modules, console and pull; Galaxy installs, removals and
//    publication; Vault view, edit, rekey and decryption to standard output.
// 4. Allow the rest: syntax checks and listings, inventory, documentation,
//    configuration, other Galaxy actions and Vault encryption.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {allowByDefaultCases} from './allow-by-default-cases.mjs';

export const version = '0.3.0';
export const previous = packDirectory('ansible', '0.2.0');
export const directory = packDirectory('ansible', version);

export const commands = ['ansible', 'ansible-playbook', 'ansible-inventory', 'ansible-galaxy',
  'ansible-vault', 'ansible-config', 'ansible-doc', 'ansible-console', 'ansible-pull'];
const executable = name => ({regex: `^(?:[^\\r\\n]*[/\\\\])?${name}(?:\\.exe|\\.cmd|\\.bat)?$`});

// Options from Ansible Core's shared CLI helpers (cli/arguments/option_helpers.py).
const verbosity = ['-v', '--verbose'];
const info = ['-h', '--help', '--version'];
const connect = {
  // Password prompts (-k, -K, -J and their long forms) take no value, so
  // unknown_options: skip passes over them; Shield 0.87 refuses some of
  // their names as credentials.
  flags: [],
  values: ['-u', '--user', '-c', '--connection', '-T', '--timeout', '--ssh-common-args', '--sftp-extra-args',
    '--scp-extra-args', '--ssh-extra-args'],
  read: ['--key-file', '--connection-password-file', '--conn-pass-file'],
  // Shield 0.87 refuses `--private-key` as a path-checked option, or followed
  // by another option name, as a credential. Grammars declare it last, so its
  // value is consumed, and leave it unchecked: syntax checks and listings never
  // connect, so they don't read the key, and runs ask anyway.
  last: ['--private-key'],
};
const runas = {flags: ['-b', '--become'], values: ['--become-method', '--become-user'],
  read: ['--become-password-file', '--become-pass-file']};
const inventory = {flags: ['--list-hosts', '--flush-cache'], values: ['-l', '--limit'],
  read: ['-i', '--inventory', '--inventory-file']};
const vaultOptions = {flags: [], values: ['--vault-id'],
  read: ['--vault-password-file', '--vault-pass-file']};
const modules = {read: ['-M', '--module-path']};
const basedir = {read: ['--playbook-dir']};
const task = {flags: ['-C', '--check', '-D', '--diff'], values: ['-e', '--extra-vars', '-f', '--forks']};

const merge = (...groups) => ({
  flags: groups.flatMap(group => group.flags ?? []),
  values: groups.flatMap(group => group.values ?? []),
  read: groups.flatMap(group => group.read ?? []),
  write: groups.flatMap(group => group.write ?? []),
  last: groups.flatMap(group => group.last ?? []),
});

// Options each executable declares, beside the help and verbosity flags.
export const grammars = {
  ansible: merge(connect, runas, inventory, vaultOptions, modules, basedir, task, {
    flags: ['-o', '--one-line'],
    values: ['-P', '--poll', '-B', '--background', '-t', '--tree', '--task-timeout', '-a', '--args', '-m', '--module-name'],
  }),
  'ansible-playbook': merge(connect, runas, inventory, vaultOptions, modules, task, {
    flags: ['--force-handlers', '--syntax-check', '--list-tasks', '--list-tags', '--step'],
    values: ['-t', '--tags', '--skip-tags', '--start-at-task'],
  }),
  'ansible-inventory': merge(inventory, vaultOptions, basedir, {
    flags: ['--list', '--graph', '-y', '--yaml', '--toml', '--vars', '--export'],
    values: ['--host', '-e', '--extra-vars'],
    write: ['--output'],
  }),
  'ansible-galaxy': {
    flags: ['-c', '--ignore-certs', '-f', '--force', '-i', '--ignore-errors', '-n', '--no-deps', '-U', '--upgrade',
      '-g', '--keep-scm-meta', '--offline', '--pre', '--force-with-deps', '--disable-gpg-verify', '--no-cache',
      '--clear-response-cache', '--no-wait', '--status', '--list'],
    // Shield refuses credential option names in a rule; skipping them leaves
    // their values as unchecked operands.
    values: ['-s', '--server', '--timeout', '--signature', '--required-valid-signature-count',
      '--ignore-signature-status-code', '--branch', '--role-name', '--remove', '--platforms', '--galaxy-tags',
      '--author', '--type', '--format', '--role-skeleton', '--collection-skeleton', '--import-timeout'],
    read: ['-r', '--requirements-file', '--role-file', '--keyring'],
    write: ['-p', '--roles-path', '--collections-path', '--download-path', '--init-path', '--output-path'],
  },
  'ansible-vault': merge(vaultOptions, {
    values: ['--encrypt-vault-id', '--new-vault-id', '-n', '--name', '--stdin-name'],
    flags: ['-p', '--prompt'],
    read: ['--new-vault-password-file'],
    write: ['--output'],
  }),
  'ansible-config': {flags: ['--only-changed', '--changed-only', '--disabled'], values: ['-t', '--type', '-f', '--format'],
    read: ['-c', '--config'], write: []},
  'ansible-doc': merge(modules, basedir, {
    flags: ['-l', '--list', '-F', '-s', '--snippet', '-j', '--json', '--metadata-dump',
      '--no-fail-on-errors'],
    values: ['-t', '--type', '-e', '--entry-point'],
    read: ['-r', '--roles-path'],
  }),
};

const within = root => ({path: {within: {root}}});
const options = (grammar, extra = {}) => ({kind: 'options', prefix: [],
  flags: [...verbosity, ...info, ...grammar.flags],
  values: [...grammar.values, ...grammar.read, ...grammar.write, ...grammar.last ?? []],
  operands: true, unknown_options: 'skip', ...extra});
const rule = (id, name, args, decision, reason, extra = {}) =>
  ({id, conditions: {domain: 'argv', executable: executable(name), arguments: args}, decision, reason, ...extra});

// Allow by default, with the paths each tool names checked.
function defaultRule(name, operands) {
  const grammar = grammars[name];
  const paths = {
    ...Object.fromEntries(grammar.read.map(option => [option, within('read')])),
    ...Object.fromEntries(grammar.write.map(option => [option, within('write')])),
  };
  return rule(`${name}-default`, name, {kind: 'any'}, 'allow',
    'Run Ansible. Rules for host execution, secrets and publication ask first.', {
      requirements: {cwd: within('project').path,
        argument_paths: {grammar: options(grammar), options: paths, ...(operands ? {operands: within('read')} : {})}},
      on_unmet: {decision: 'ask', message: 'A path this command names is outside the approved folders. Review it, or add its folder to access_paths.'},
    });
}

// Ansible's default action: run tasks on the selected hosts.
const inspection = {
  ansible: ['--list-hosts'],
  'ansible-playbook': ['--syntax-check', '--list-tasks', '--list-tags', '--list-hosts'],
};
const runRule = (id, name, reason) => rule(id, name,
  options(grammars[name], {forbid: [...inspection[name], ...info]}), 'ask', reason);

const leading = {flags: verbosity, values: []};
const galaxyActions = {one_of: ['install', 'remove', 'delete', 'import', 'publish', 'setup']};
const vaultAsk = {one_of: ['view', 'edit', 'rekey', 'decrypt']};
const vaultGrammar = grammars['ansible-vault'];
const decrypt = extra => ({kind: 'options', prefix: ['decrypt'], flags: [...verbosity, ...vaultGrammar.flags],
  values: [...vaultGrammar.values, ...vaultGrammar.read], operands: true, unknown_options: 'skip', ...extra});
const notStdout = {regex: '[^-].*|-.+'};

export function rules() {
  return [
    ...['ansible', 'ansible-playbook', 'ansible-inventory', 'ansible-galaxy', 'ansible-vault', 'ansible-config', 'ansible-doc']
      .map(name => defaultRule(name, name === 'ansible-playbook')),
    // Without a host pattern or playbook, both print their usage.
    ...['ansible', 'ansible-playbook'].map(name =>
      rule(`${name}-usage`, name, {kind: 'exact', values: []}, 'allow', 'Show usage.')),
    runRule('ansible-run', 'ansible',
      'Run a module on the selected hosts. Review the inventory, module and arguments, connection, credentials and privilege escalation.'),
    runRule('ansible-playbook-run', 'ansible-playbook',
      'Run a playbook on the selected hosts. Review the playbook, inventory, connection, credentials and privilege escalation. Check mode still runs tasks marked check_mode: false; --syntax-check and the --list options run nothing.'),
    ...['ansible-console', 'ansible-pull'].flatMap(name => [
      rule(`${name}-operation`, name, {kind: 'any'}, 'ask', name === 'ansible-console'
        ? 'An interactive console runs tasks on its selected hosts, with privilege escalation, for the whole session.'
        : 'Pull fetches a repository and runs its playbook on this machine. Review the repository, destination and cleanup.'),
      ...info.map(flag => rule(`${name}${flag}`, name, {kind: 'exact', values: [flag]}, 'allow', 'Show help or the version.')),
    ]),
    // Options grammars rank above each tool's default; a plain prefix doesn't.
    rule('ansible-galaxy-change', 'ansible-galaxy',
      options(grammars['ansible-galaxy'], {leading, prefix: [{one_of: ['role', 'collection']}, galaxyActions]}), 'ask',
      'Review roles and collections installed, removed or published, their sources and destinations, and the Galaxy server.'),
    rule('ansible-galaxy-role-change', 'ansible-galaxy',
      options(grammars['ansible-galaxy'], {leading, prefix: [galaxyActions]}), 'ask',
      'Review roles installed, removed or published, their sources and destinations, and the Galaxy server.'),
    rule('ansible-vault-plaintext', 'ansible-vault', options(vaultGrammar, {leading, prefix: [vaultAsk]}), 'ask',
      'Review exposing or changing Vault secrets: view, edit and decrypt show plaintext, rekey replaces the password.'),
    rule('ansible-vault-decrypt-in-place', 'ansible-vault',
      decrypt({values: [...vaultGrammar.values, ...vaultGrammar.read, '--output'], forbid: ['--output'], unknown_options: 'refuse',
        operands: {match: {regex: '(?s).*'}, min: 1}}), 'deny',
      'Decrypting in place leaves Vault secrets in plaintext on disk. Use ansible-vault view, or decrypt --output - for standard output.'),
    rule('ansible-vault-decrypt-to-file', 'ansible-vault',
      decrypt({values: [...vaultGrammar.values, ...vaultGrammar.read, {name: '--output', match: notStdout, repeat: 'last'}], require_all: ['--output']}), 'deny',
      'Decrypting to a file leaves Vault secrets in plaintext on disk. Use ansible-vault view, or decrypt --output - for standard output.'),
    rule('ansible-vault-file-paths', 'ansible-vault',
      {kind: 'options', prefix: [{one_of: ['encrypt', 'create']}], flags: [...verbosity, ...vaultGrammar.flags],
        values: [...vaultGrammar.values, ...vaultGrammar.read, ...vaultGrammar.write], operands: true, unknown_options: 'skip'},
      'allow', 'Encrypt or create Vault files in approved folders.', {
        requirements: {cwd: within('project').path, argument_paths: {grammar: {kind: 'options', prefix: [{one_of: ['encrypt', 'create']}],
          flags: [...verbosity, ...vaultGrammar.flags], values: [...vaultGrammar.values, ...vaultGrammar.read, ...vaultGrammar.write],
          operands: true, unknown_options: 'skip'}, operands: within('write')}},
        on_unmet: {decision: 'ask', message: 'The Vault file is outside the approved folders. Review it, or add its folder to access_paths.'},
      }),
  ];
}

export async function allowByDefaultPack() {
  const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const capabilities = new Set([...old.capabilities, 'access-paths-v1', 'argument-paths-v1', 'location-v1',
    'requirements-v1', 'unknown-options-v1']);
  return {...old, version, capabilities: [...capabilities].sort(), rules: rules()};
}

export function commandInventory(pack) {
  return {schema_version: 1, commands: commands.map(name => ({name,
    rule_ids: pack.rules.filter(row => new RegExp(row.conditions.executable.regex).test(name)).map(row => row.id)}))};
}

export const caseFiles = () => [[caseFileName(0), allowByDefaultCases]];

export const guide = () => `# canonic/ansible ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Ansible is allowed by default. 0.2.0
asked about every invocation, including \`ansible-playbook --syntax-check\`,
\`ansible-doc\` and \`ansible-config list\`. Ansible's default action runs tasks on
hosts, so that is the form this release names and asks about.

| Request | 0.2.0 | ${version} |
| --- | --- | --- |
| \`ansible-playbook\` runs, \`--check\` and \`--diff\` included | Ask | Ask |
| \`ansible PATTERN -m/-a\` ad-hoc modules | Ask | Ask |
| \`ansible-console\`, \`ansible-pull\` | Ask | Ask (help and version Allow) |
| \`ansible-playbook --syntax-check\`, \`--list-tasks\`, \`--list-tags\`, \`--list-hosts\`; \`ansible PATTERN --list-hosts\` | Ask | Allow |
| \`ansible-inventory\`, \`ansible-doc\`, \`ansible-config\` | Ask | Allow |
| \`ansible-galaxy\` install, remove, delete, import, publish, setup | Ask | Ask |
| Other \`ansible-galaxy\` actions: list, search, info, verify, init, build, download | Ask | Allow |
| \`ansible-vault\` view, edit, rekey, \`decrypt --output -\` | Ask | Ask |
| \`ansible-vault decrypt\` in place or to a file | Ask | Deny |
| \`ansible-vault\` encrypt, create, encrypt_string | Ask | Allow |
| A named path outside the approved folders | Ask | Ask |
| Help, version and unknown options or subcommands | Ask | Allow, except on a run |

An inspection option decides a playbook command: \`--syntax-check\` with
\`--become\` or \`--check\` runs nothing and is allowed. Without one, a playbook
command is a run and asks, whatever other options it has. Ansible never executes
tasks in syntax or listing modes. Those modes still load \`ansible.cfg\`,
inventory scripts and plugins: they are project files, so the paths are checked
instead.

## Paths

Each tool's path options are checked against the approved folders: playbooks,
\`-i\` inventories, \`--private-key\`, connection, become and vault password
files, \`-M\` module paths, \`--playbook-dir\`, \`ansible-config -c\`,
\`ansible-doc -r\`, Galaxy requirement files and keyrings are read paths;
\`ansible-inventory --output\`, \`ansible-vault --output\`, the files Vault
encrypts or creates and Galaxy's install, init, build and download paths are
write paths. One outside them asks, and so does a command started outside the
project. An inline host list such as \`-i host1,\` is checked as a path in the
project and passes. \`-e @FILE\` isn't checked. Shield 0.87 refuses
\`--private-key\` in a path check, so it isn't checked either: syntax checks and
listings don't connect, so they don't read the key, and runs ask. Its alias
\`--key-file\` is checked.

## Secrets

Vault view, edit and decryption to standard output ask, since they show your
secrets. Decrypting in place or with \`--output FILE\` is denied: it leaves the
plaintext on disk, where it can be committed. The last \`--output\` is the one
Ansible uses. Project custom rules can change any of these decisions.

Everything else carries forward from [0.2.0](../0.2.0/README.md), whose
review notes still describe Ansible's startup, plugin and host boundaries.

${executablePrefixGuide(commands.flatMap(name => [name, `${name}.bat`, `${name}.cmd`, `${name}.exe`]).sort())}

Regenerate with \`npm run build:pack -- ansible\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-allow-by-default.test.mjs\`.
`;

export async function build() {
  const pack = await allowByDefaultPack();
  await writeRelease(directory, previous, {pack, cases: caseFiles(), guide: guide(),
    commands: JSON.stringify(commandInventory(pack), null, 2) + '\n'});
}

if (isMain(import.meta.url)) await build();
