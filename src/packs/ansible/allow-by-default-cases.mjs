// Independent expected decisions for Ansible 0.3.0; no imports from the builder.
//
// Ansible's default action runs tasks on hosts, so that is the named Ask:
// playbook runs (check mode included), ad-hoc modules, console and pull.
// Inspection modes and the other tools are allowed, with paths they name
// checked against the approved folders. Fixtures run from the registry root,
// the project; `/outside` is outside every approved folder.

const allow = 'allow';
const ask = 'ask';
const deny = 'deny';

const adhoc = [
  ['adhoc-ping', ['ansible', 'all', '-i', './inventory.ini', '-m', 'ansible.builtin.ping'], ask],
  ['adhoc-shell', ['ansible', 'web', '-m', 'shell', '-a', 'id'], ask],
  ['adhoc-local', ['ansible', 'localhost', '-c', 'local', '-m', 'command', '-a', 'id'], ask],
  ['adhoc-become', ['ansible', 'all', '-b', '--become-user=root', '-m', 'command', '-a', 'id'], ask],
  ['adhoc-check', ['ansible', 'all', '-C', '-D', '-m', 'shell', '-a', 'id'], ask],
  ['adhoc-default-module', ['ansible', 'all', '-a', 'uptime'], ask],
  ['adhoc-unknown-option', ['ansible', '--future-option', 'all', '-m', 'ping'], ask],
  ['adhoc-list-hosts', ['ansible', 'all', '--list-hosts'], allow],
  ['adhoc-list-hosts-inventory', ['ansible', 'all', '-i', './inventory.ini', '--list-hosts', '-l', 'web'], allow],
  ['adhoc-list-hosts-inline', ['ansible', 'all', '-i', 'host.example,', '--list-hosts'], allow],
  ['adhoc-list-hosts-outside-inventory', ['ansible', 'all', '-i', '/outside/inventory.ini', '--list-hosts'], ask],
  ['adhoc-list-hosts-outside-key-file', ['ansible', 'all', '--key-file=/outside/key', '--list-hosts'], ask],
  // A listing never connects, so it doesn't read --private-key.
  ['adhoc-list-hosts-private-key', ['ansible', 'all', '--private-key', '/outside/key', '--list-hosts'], allow],
  ['adhoc-run-private-key', ['ansible', 'all', '--private-key', '/outside/key', '-m', 'ping'], ask],
  ['adhoc-list-hosts-outside-playbook-dir', ['ansible', 'all', '--playbook-dir', '/outside/project', '--list-hosts'], ask],
  ['adhoc-version', ['ansible', '--version'], allow],
  ['adhoc-help', ['ansible', '--help'], allow],
  ['adhoc-empty', ['ansible'], allow],
];

const playbook = [
  ['playbook-run', ['ansible-playbook', '-i', './inventory.ini', './site.yml'], ask],
  ['playbook-check', ['ansible-playbook', '--check', '--diff', './site.yml'], ask],
  ['playbook-check-after', ['ansible-playbook', './site.yml', '-CD'], ask],
  ['playbook-local', ['ansible-playbook', '-c', 'local', '-i', 'localhost,', './site.yml'], ask],
  ['playbook-limit', ['ansible-playbook', './site.yml', '--limit', 'web[0]', '--tags=deploy'], ask],
  ['playbook-step', ['ansible-playbook', '--step', './site.yml'], ask],
  ['playbook-verbose', ['ansible-playbook', '-vvv', './site.yml'], ask],
  ['playbook-unknown-option', ['ansible-playbook', '--future-option', './site.yml'], ask],
  ['playbook-start-at', ['ansible-playbook', '--start-at-task', '--syntax-check', './site.yml'], ask],
  ['playbook-syntax', ['ansible-playbook', '--syntax-check', './site.yml'], allow],
  ['playbook-syntax-inventory', ['ansible-playbook', '--syntax-check', '-i', './inventory.ini', 'playbooks/site.yml'], allow],
  ['playbook-syntax-after', ['ansible-playbook', 'playbooks/site.yml', '--syntax-check'], allow],
  ['playbook-syntax-become', ['ansible-playbook', '--syntax-check', '-b', '--become-user', 'root', './site.yml'], allow],
  ['playbook-syntax-check-mode', ['ansible-playbook', '--syntax-check', '--check', './site.yml'], allow],
  ['playbook-syntax-unknown-option', ['ansible-playbook', '--syntax-check', '--future-option', './site.yml'], allow],
  ['playbook-syntax-vault-inside', ['ansible-playbook', '--syntax-check', '--vault-password-file', './vault-pass', './site.yml'], allow],
  ['playbook-list-tasks', ['ansible-playbook', '--list-tasks', './site.yml'], allow],
  ['playbook-list-tags', ['ansible-playbook', '--list-tags', './site.yml'], allow],
  ['playbook-list-hosts', ['ansible-playbook', '--list-hosts', '-i', 'host.example,', './site.yml'], allow],
  ['playbook-syntax-outside', ['ansible-playbook', '--syntax-check', '/outside/site.yml'], ask],
  ['playbook-syntax-outside-inventory', ['ansible-playbook', '--syntax-check', '-i', '/outside/inventory.ini', './site.yml'], ask],
  ['playbook-syntax-outside-vault', ['ansible-playbook', '--syntax-check', '--vault-password-file=/outside/password', './site.yml'], ask],
  ['playbook-syntax-outside-become-file', ['ansible-playbook', '--syntax-check', '--become-password-file', '/outside/password', './site.yml'], ask],
  ['playbook-syntax-outside-modules', ['ansible-playbook', '--syntax-check', '-M', '/outside/modules', './site.yml'], ask],
  ['playbook-version', ['ansible-playbook', '--version'], allow],
  ['playbook-help', ['ansible-playbook', '-h'], allow],
  ['playbook-empty', ['ansible-playbook'], allow],
];

// The request that prompted this release, and other ways to name the executable.
const executables = [
  ['reported', ['/workspace/acme/infra/.venv/bin/ansible-playbook', '--syntax-check', 'playbooks/site.yml'], allow],
  ['venv-syntax', ['./.venv/bin/ansible-playbook', '--syntax-check', './site.yml'], allow],
  ['venv-run', ['./.venv/bin/ansible-playbook', './site.yml'], ask],
  ['windows-syntax', ['C:\\example\\ansible-playbook.cmd', '--syntax-check', './site.yml'], allow],
  ['windows-run', ['C:\\example\\ansible-playbook.cmd', './site.yml'], ask],
  ['absolute-inventory', ['/opt/ansible/bin/ansible-inventory', '--list'], allow],
];

const inventory = [
  ['inventory-list', ['ansible-inventory', '-i', './inventory.ini', '--list'], allow],
  ['inventory-script', ['ansible-inventory', '-i', './inventory.py', '--list'], allow],
  ['inventory-graph', ['ansible-inventory', '-i', './cloud.yml', '--graph', '--vars'], allow],
  ['inventory-host', ['ansible-inventory', '--host', 'host.example'], allow],
  ['inventory-flush-cache', ['ansible-inventory', '--flush-cache', '--list'], allow],
  ['inventory-unknown-option', ['ansible-inventory', '--future-option', '--list'], allow],
  ['inventory-export-inside', ['ansible-inventory', '--list', '--export', '--output', './inventory.json'], allow],
  ['inventory-export-outside', ['ansible-inventory', '--list', '--export', '--output=/outside/inventory.json'], ask],
  ['inventory-outside', ['ansible-inventory', '-i', '/outside/inventory.ini', '--list'], ask],
  ['inventory-outside-playbook-dir', ['ansible-inventory', '--playbook-dir=/outside/project', '--list'], ask],
  ['inventory-outside-vault', ['ansible-inventory', '--vault-password-file', '/outside/password', '--list'], ask],
];

const galaxy = [
  ['galaxy-install', ['ansible-galaxy', 'install', '-r', './requirements.yml'], ask],
  ['galaxy-role-install', ['ansible-galaxy', 'role', 'install', 'example.role'], ask],
  ['galaxy-collection-install', ['ansible-galaxy', 'collection', 'install', 'example.collection'], ask],
  ['galaxy-verbose-install', ['ansible-galaxy', '-v', 'collection', 'install', 'example.collection'], ask],
  ['galaxy-collection-publish', ['ansible-galaxy', 'collection', 'publish', './collection.tar.gz', '--token=example-token'], ask],
  ['galaxy-role-import', ['ansible-galaxy', 'role', 'import', 'example', 'role'], ask],
  ['galaxy-role-delete', ['ansible-galaxy', 'role', 'delete', 'example', 'role'], ask],
  ['galaxy-role-remove', ['ansible-galaxy', 'role', 'remove', 'example.role'], ask],
  ['galaxy-remove', ['ansible-galaxy', 'remove', 'example.role'], ask],
  ['galaxy-role-setup', ['ansible-galaxy', 'role', 'setup', '--list'], ask],
  ['galaxy-collection-list', ['ansible-galaxy', 'collection', 'list'], allow],
  ['galaxy-role-search', ['ansible-galaxy', 'role', 'search', 'example'], allow],
  ['galaxy-role-info', ['ansible-galaxy', 'role', 'info', 'example.role'], allow],
  ['galaxy-collection-verify', ['ansible-galaxy', 'collection', 'verify', 'example.collection'], allow],
  ['galaxy-collection-init', ['ansible-galaxy', 'collection', 'init', 'example.collection'], allow],
  ['galaxy-role-init-inside', ['ansible-galaxy', 'role', 'init', 'example', '--init-path', './roles'], allow],
  ['galaxy-collection-build', ['ansible-galaxy', 'collection', 'build', './collection'], allow],
  ['galaxy-collection-download', ['ansible-galaxy', 'collection', 'download', 'example.collection', '-p', './downloads'], allow],
  ['galaxy-unknown-action', ['ansible-galaxy', 'collection', 'future-action'], allow],
  ['galaxy-init-outside', ['ansible-galaxy', 'role', 'init', 'example', '--init-path=/outside'], ask],
  ['galaxy-build-outside', ['ansible-galaxy', 'collection', 'build', './collection', '--output-path=/outside'], ask],
  ['galaxy-download-outside', ['ansible-galaxy', 'collection', 'download', 'example.collection', '--download-path', '/outside/downloads'], ask],
  ['galaxy-verify-outside', ['ansible-galaxy', 'collection', 'verify', '-r', '/outside/requirements.yml'], ask],
];

const vault = [
  ['vault-view', ['ansible-vault', 'view', './secrets.yml'], ask],
  ['vault-view-password-file', ['ansible-vault', 'view', '--vault-password-file', './password-client', './secrets.yml'], ask],
  ['vault-edit', ['ansible-vault', 'edit', './secrets.yml'], ask],
  ['vault-rekey', ['ansible-vault', 'rekey', './secrets.yml'], ask],
  ['vault-decrypt-stdout', ['ansible-vault', 'decrypt', '--output', '-', './secrets.yml'], ask],
  ['vault-decrypt-stdout-joined', ['ansible-vault', 'decrypt', '--output=-', './secrets.yml'], ask],
  ['vault-decrypt-stdin', ['ansible-vault', 'decrypt'], ask],
  ['vault-decrypt-in-place', ['ansible-vault', 'decrypt', './secrets.yml'], deny],
  ['vault-decrypt-to-file', ['ansible-vault', 'decrypt', '--output', './plain.yml', './secrets.yml'], deny],
  ['vault-decrypt-to-outside', ['ansible-vault', 'decrypt', '--output=/outside/plain.yml', './secrets.yml'], deny],
  ['vault-decrypt-last-output', ['ansible-vault', 'decrypt', '--output', '-', '--output', './plain.yml', './secrets.yml'], deny],
  ['vault-encrypt', ['ansible-vault', 'encrypt', './vars.yml'], allow],
  ['vault-create', ['ansible-vault', 'create', './secrets.yml'], allow],
  ['vault-encrypt-string', ['ansible-vault', 'encrypt_string', '--stdin-name', 'example'], allow],
  ['vault-encrypt-string-value', ['ansible-vault', 'encrypt_string', 'value', '--name', 'example'], allow],
  ['vault-encrypt-outside', ['ansible-vault', 'encrypt', '/outside/vars.yml'], ask],
  ['vault-create-outside', ['ansible-vault', 'create', '/outside/secrets.yml'], ask],
  ['vault-encrypt-outside-password', ['ansible-vault', 'encrypt', '--vault-password-file', '/outside/password', './vars.yml'], ask],
  ['vault-encrypt-outside-output', ['ansible-vault', 'encrypt', '--output', '/outside/vars.yml', './vars.yml'], ask],
];

const config = [
  ['config-list', ['ansible-config', 'list'], allow],
  ['config-dump', ['ansible-config', 'dump', '--only-changed'], allow],
  ['config-init', ['ansible-config', 'init', '--disabled', '-t', 'all'], allow],
  ['config-validate', ['ansible-config', 'validate', '-c', './ansible.cfg'], allow],
  ['config-view-outside', ['ansible-config', 'view', '-c', '/outside/ansible.cfg'], ask],
];

const doc = [
  ['doc-module', ['ansible-doc', 'ansible.builtin.copy'], allow],
  ['doc-list', ['ansible-doc', '-l'], allow],
  ['doc-metadata', ['ansible-doc', '--metadata-dump'], allow],
  ['doc-type', ['ansible-doc', '-t', 'become', '-l'], allow],
  ['doc-outside-path', ['ansible-doc', '-M', '/outside/plugins', 'example'], ask],
];

const consolePull = [
  ['console', ['ansible-console', 'all', '-i', './inventory.ini'], ask],
  ['console-check', ['ansible-console', '-C', '-b', 'all'], ask],
  ['console-help', ['ansible-console', '--help'], allow],
  ['pull', ['ansible-pull', '-U', 'https://example.com/automation.git', './local.yml'], ask],
  ['pull-check', ['ansible-pull', '--check', '-U', 'https://example.com/automation.git'], ask],
  ['pull-cleanup', ['ansible-pull', '-U', 'https://example.com/automation.git', '--purge', '--clean'], ask],
  ['pull-version', ['ansible-pull', '--version'], allow],
];

const rows = [...adhoc, ...playbook, ...executables, ...inventory, ...galaxy, ...vault, ...config, ...doc, ...consolePull];

export const allowByDefaultCases = {
  schema_version: 2,
  cases: [
    ...rows.map(([name, argv, expected]) => ({name, argv, expected})),
    {name: 'unknown-cli', argv: ['ansible-unknown', '--version'], expected: ask},
    {name: 'mcp', input: {kind: 'mcp', server: 'ansible', tool: 'run', arguments: {}, original_input: {}}, expected: ask},
  ],
};
