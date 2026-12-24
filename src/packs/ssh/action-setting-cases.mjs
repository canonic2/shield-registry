// Independent expected decisions for SSH 0.3.0.
import {bothForms, shell} from '../shared/allow-by-default.mjs';

/** Retained cases that are now allowed without any setting. Every other one still asks. */
export const nowAllowed = [
  'scp-local', 'rsync-local', 'keygen-fingerprint', 'keygen-find-host', 'agent-list', 'agent-public-list',
].map(name => `${name}-recommended`);

const hosts = {ssh_hosts: ['host.example', 'deploy@app.example']};

// Allowed for a listed host, and reviewed without the setting.
const listed = [...bothForms([
  ['scp-upload', 'scp dist/acme.tar.gz host.example:/srv/acme/'],
  ['scp-upload-port', 'scp -P 2222 dist/acme.tar.gz deploy@app.example:/srv/acme/'],
  ['scp-upload-two', 'scp dist/a.txt dist/b.txt host.example:/srv/acme/'],
  ['scp-download', 'scp -r host.example:/srv/acme/logs build/logs'],
  ['rsync-upload', 'rsync -avz dist/ host.example:/srv/acme/'],
  ['rsync-upload-exclude', 'rsync -avz --exclude node_modules --progress ./ deploy@app.example:/srv/acme/'],
  ['rsync-dry-run', 'rsync -avn dist/ host.example:/srv/acme/'],
  ['rsync-download', 'rsync -a host.example:/srv/acme/logs/ build/logs/'],
]),
];

// Reviewed even with hosts listed.
const always = [...bothForms([
  ['command', 'ssh host.example uptime'],
  ['command-user', 'ssh deploy@app.example docker compose ps'],
  ['other-host', 'ssh other.example uptime'],
  ['other-user', 'ssh root@host.example uptime'],
  ['interactive', 'ssh host.example'],
  ['proxy', 'ssh -o ProxyCommand=./helper host.example uptime'],
  ['forward', 'ssh -N -L 8080:localhost:80 host.example'],
  ['agent-forward', 'ssh -A host.example uptime'],
  ['host-key-check', 'ssh -o StrictHostKeyChecking=no host.example uptime'],
  ['scp-other', 'scp dist/a.txt other.example:/srv/'],
  ['scp-other-user', 'scp dist/a.txt root@host.example:/srv/'],
  ['scp-secret', 'scp .env host.example:/srv/acme/'],
  ['scp-secret-second', 'scp dist/a.txt .env host.example:/srv/acme/'],
  ['scp-outside', 'scp /outside/a.txt host.example:/srv/acme/'],
  ['scp-download-outside', 'scp host.example:/srv/a /outside/a'],
  ['scp-download-hidden', 'scp host.example:/srv/a .git/config'],
  ['scp-between', 'scp host.example:/srv/a other.example:/srv/a'],
  ['scp-helper', 'scp -S ./helper dist/a.txt host.example:/srv/'],
  ['scp-local-outside', 'scp dist/a.txt /outside/a.txt'],
  ['rsync-other', 'rsync -a dist/ other.example:/srv/'],
  ['rsync-other-exclude', 'rsync -a --exclude host.example:x dist/ other.example:/srv/'],
  ['rsync-other-exclude-attached', 'rsync -a --exclude=host.example:x dist/ other.example:/srv/'],
  ['scp-host-suffix', 'scp dist/a.txt host.example.evil.example:/srv/'],
  ['rsync-daemon-other', 'rsync -a dist/ other.example::acme/'],
  ['rsync-uri', 'rsync -a dist/ rsync://other.example/acme/'],
  ['rsync-delete', 'rsync -a --delete dist/ host.example:/srv/acme/'],
  ['rsync-delete-local', 'rsync -a --delete dist/ build/'],
  ['rsync-remove-source', 'rsync -a --remove-source-files dist/ host.example:/srv/acme/'],
  ['rsync-shell', 'rsync -e ./helper dist/ host.example:/srv/acme/'],
  ['rsync-shell-attached', 'rsync -ave./helper dist/ host.example:/srv/acme/'],
  ['rsync-path', 'rsync --rsync-path=./helper dist/ host.example:/srv/acme/'],
  ['rsync-links', 'rsync -aL dist/ host.example:/srv/acme/'],
  ['rsync-outside', 'rsync -a /outside/ host.example:/srv/acme/'],
  ['rsync-outside-exclude', 'rsync -a --exclude node_modules /outside/ host.example:/srv/acme/'],
  ['rsync-download-outside', 'rsync -a host.example:/srv/ /outside/'],
  ['rsync-local-outside', 'rsync -a dist/ /outside/'],
  ['rsync-local-outside-source', 'rsync -a --exclude a --exclude b --exclude c --exclude d dist/ /outside/ build/'],
  ['rsync-local-secret', 'rsync -a src/ .env build/'],
  ['rsync-local-protected', 'rsync -a src/ .git/'],
  ['rsync-many-other-host', 'rsync -a --exclude a --exclude b --exclude c --exclude d dist/ src/ other.example:/srv/'],
  ['rsync-many-delete', 'rsync -a --exclude a --exclude b --exclude c --delete dist/ src/ build/'],
  ['rsync-many-shell', 'rsync -a --exclude a --exclude b --exclude c -e ./helper dist/ src/ build/'],
  ['rsync-local-log', 'rsync -a --log-file=/outside/log dist/ build/'],
  ['rsync-local-files-from', 'rsync -a --files-from=list dist/ build/'],
  ['sftp', 'sftp host.example'],
  ['key-create', 'ssh-keygen -t ed25519 -f deploy_key'],
  ['key-fingerprint-outside', 'ssh-keygen -lf /outside/key.pub'],
  ['key-public', 'ssh-keygen -y -f deploy_key'],
  ['known-host-remove', 'ssh-keygen -R host.example'],
  ['agent-add', 'ssh-add deploy_key'],
  ['agent-clear', 'ssh-add -D'],
  ['other-program', '/outside/bin/ssh host.example uptime'],
]),
['chained-remove', shell("ssh host.example 'cd /srv/acme && rm -rf data'")],
['chained-sudo', shell('ssh host.example "cd /srv/acme; sudo reboot"')],
];

// Allowed with or without hosts.
const free = bothForms([
  ['scp-local', 'scp -r fixtures/a build/a'],
  ['rsync-local', 'rsync -av --exclude=node_modules src/ build/src/'],
  ['rsync-local-many', 'rsync -a --exclude target --exclude design --exclude specs --exclude .env* --exclude node_modules --exclude labs --exclude .DS_Store packages/a packages/b packages/c build/packages/'],
  ['rsync-local-long', 'rsync --archive --verbose --stats --include=*.rs --exclude=*.log src/ build/src/'],
  ['fingerprint', 'ssh-keygen -lf deploy_key.pub'],
  ['known-host', 'ssh-keygen -F host.example'],
  ['agent-list', 'ssh-add -l'],
]);

const row = (kind, [name, request], settings, expected) => ({name: `hosts-${kind}-${name}`, ...request, ...(settings ? {settings} : {}), expected});
export const actionSettingCases = {schema_version: 2, cases: [
  ...listed.flatMap(entry => [row('listed', entry, hosts, 'allow'), row('unset', entry, null, 'ask')]),
  ...always.flatMap(entry => [row('always', entry, hosts, 'ask'), row('always-unset', entry, null, 'ask')]),
  ...free.flatMap(entry => [row('free', entry, hosts, 'allow'), row('free-unset', entry, null, 'allow')]),
]};
