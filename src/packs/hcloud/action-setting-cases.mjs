// Independent expected decisions for Hetzner Cloud 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

const server = 'hcloud server create --name worker-1 --type cax11 --image ubuntu-24.04';
const changes = settingCases('changes', ['resource_changes'], {fallback: 'ask', follows: bothForms([
  ['server', `${server} --ssh-key deploy-key`, 'resource_changes'],
  ['server-key-file', `${server} --ssh-key ./keys/deploy.pub`, 'resource_changes'],
  ['server-user-data', `hcloud servers create --name worker-1 --type cax11 --image ubuntu-24.04 --ssh-key=deploy-key --user-data-from-file ./cloud-init.yaml`, 'resource_changes'],
  ['server-context', `hcloud --context acme-ci server create --name worker-1 --type cax11 --image ubuntu-24.04 --ssh-key deploy-key`, 'resource_changes'],
  ['reboot', 'hcloud server reboot worker-1', 'resource_changes'],
  ['resize', 'hcloud server change-type worker-1 cax21', 'resource_changes'],
  ['backup', 'hcloud server enable-backup worker-1', 'resource_changes'],
  ['interleaved', 'hcloud server --quiet shutdown worker-1', 'resource_changes'],
  ['firewall', 'hcloud firewall create --name worker-fw --rules-file ./rules.json', 'resource_changes'],
  ['firewall-apply', 'hcloud firewall apply-to-resource worker-fw --type server --server worker-1', 'resource_changes'],
  ['image', 'hcloud image enable-protection 12345 delete', 'resource_changes'],
  ['network', 'hcloud network add-subnet private-net --network-zone eu-central --type cloud --ip-range 10.0.1.0/24', 'resource_changes'],
  ['key-label', 'hcloud ssh-key add-label deploy-key team=infra', 'resource_changes'],
  ['primary-ip', 'hcloud primary-ip assign worker-ip worker-1', 'resource_changes'],
  ['floating-ip', 'hcloud floating-ip assign edge-ip worker-1', 'resource_changes'],
  ['volume', 'hcloud volume create --name data-vol --size 20 --location fsn1', 'resource_changes'],
  ['balancer', 'hcloud loadbalancer create --name app-lb --type lb11 --location fsn1', 'resource_changes'],
  ['certificate', 'hcloud certificate create --name app-cert --type managed --domain example.org', 'resource_changes'],
  ['placement', 'hcloud placement-group create --name spread-1 --type spread', 'resource_changes'],
  ['box-snapshot', 'hcloud storage-box snapshot create box-1', 'resource_changes'],
  ['box-label', 'hcloud storage-box add-label box-1 env=ci', 'resource_changes'],
  ['subaccount-label', 'hcloud storage-box subaccount add-label box-1 sub-1 env=ci', 'resource_changes'],
  ['zone', 'hcloud zone create --name example.org', 'resource_changes'],
  ['record', 'hcloud zone rrset create --name www --type A --record 192.0.2.1 example.org', 'resource_changes'],
]), always: bothForms([
  ['list', 'hcloud server list', 'allow'],
  ['describe', 'hcloud volume describe data-vol', 'allow'],
  ['completion', 'hcloud completion zsh', 'allow'],
  // Secrets: a server without a key prints its root password.
  ['server-no-key', server, 'ask'],
  ['certificate-key', 'hcloud certificate create --name app-cert --type uploaded --cert-file ./cert.pem --key-file ./key.pem', 'ask'],
  ['certificate-key-attached', 'hcloud certificate create --name app-cert --type uploaded --cert-file=./cert.pem --key-file=./key.pem', 'ask'],
  ['box', 'hcloud storage-box create --name box-1 --type bx11 --location fsn1 --password placeholder', 'ask'],
  ['subaccount', 'hcloud storage-box subaccount create box-1 --password placeholder', 'ask'],
  ['token-update', 'hcloud inference token update --name tok-2 tok-1', 'ask'],
  // Access and protection.
  ['firewall-rule', 'hcloud firewall add-rule worker-fw --direction in --protocol tcp --port 22 --source-ips 0.0.0.0/0', 'ask'],
  ['firewall-replace', 'hcloud firewall replace-rules --rules-file ./rules.json worker-fw', 'ask'],
  ['firewall-remove', 'hcloud firewall remove-from-resource worker-fw --type server --server worker-1', 'ask'],
  ['key', 'hcloud ssh-key create --name deploy-key --public-key-from-file ./deploy.pub', 'ask'],
  ['protection', 'hcloud server disable-protection worker-1 delete', 'ask'],
  ['protection-interleaved', 'hcloud volume --quiet disable-protection data-vol delete', 'ask'],
  ['backup-off', 'hcloud server disable-backup worker-1', 'ask'],
  ['box-access', 'hcloud storage-box update-access-settings --enable-ssh box-1', 'ask'],
  ['balancer-public', 'hcloud load-balancer enable-public-interface app-lb', 'ask'],
  // Deleting and replacing.
  ['delete', 'hcloud server delete worker-1', 'ask'],
  ['rebuild', 'hcloud server rebuild --image ubuntu-24.04 worker-1', 'ask'],
  ['volume-delete', 'hcloud volume delete data-vol', 'ask'],
  ['rollback', 'hcloud storage-box rollback-snapshot box-1 snap-1', 'ask'],
  ['subnet', 'hcloud network remove-subnet private-net --ip-range 10.0.1.0/24', 'ask'],
  ['records-remove', 'hcloud zone rrset remove-records --record 192.0.2.1 example.org www A', 'ask'],
  ['zone-import', 'hcloud zone import-zonefile --zonefile ./example.zone example.org', 'ask'],
  ['service', 'hcloud load-balancer delete-service app-lb --listen-port 443', 'ask'],
  // Requests and input Shield cannot check.
  ['api', 'hcloud api -X POST /servers', 'ask'],
  ['context', 'hcloud context use acme-ci', 'ask'],
  ['config', 'hcloud config set quiet true', 'ask'],
  ['endpoint', 'hcloud volume create --name data-vol --size 20 --endpoint https://example.invalid/v1', 'ask'],
  ['server-endpoint', `${server} --ssh-key deploy-key --endpoint=https://example.invalid/v1`, 'ask'],
  ['server-debug', `hcloud --debug server create --name worker-1 --type cax11 --image ubuntu-24.04 --ssh-key deploy-key`, 'ask'],
  ['rules-stdin', 'hcloud firewall create --name worker-fw --rules-file -', 'ask'],
  ['zone-stdin', 'hcloud zone create --name example.org --zonefile=-', 'ask'],
  ['user-data-stdin', `${server} --ssh-key deploy-key --user-data-from-file -`, 'ask'],
  ['unknown', 'hcloud future create', 'ask'],
  // Refusals.
  ['password', 'hcloud server reset-password worker-1', 'deny'],
  ['rescue', 'hcloud server enable-rescue --ssh-key deploy-key worker-1', 'deny'],
  ['token', 'hcloud inference token create --name tok-1 --type usage', 'deny'],
  ['sensitive', 'hcloud context list --allow-sensitive', 'deny'],
  ['key-outside', `${server} --ssh-key /outside/key.pub`, 'deny'],
  ['key-second-outside', `${server} --ssh-key deploy-key,/outside/key.pub`, 'deny'],
  ['user-data-outside', `${server} --ssh-key deploy-key --user-data-from-file /outside/init.yaml`, 'deny'],
  ['rules-environment', 'hcloud firewall create --name worker-fw --rules-file .env', 'deny'],
  ['zone-outside', 'hcloud zone create --name example.org --zonefile /outside/example.zone', 'deny'],
])});

export const actionSettingCases = {schema_version: 2, cases: [...changes.cases,
  // Context restrictions still refuse.
  ...[['listed', '--context acme-ci', 'allow'], ['other', '--context acme-prod', 'deny'], ['none', '', 'deny']].map(([name, option, expected]) => ({name: `context-${name}`,
    argv: `hcloud volume create --name data-vol --size 20 ${option}`.trim().split(' '), settings: {allowed_contexts: ['acme-ci'], resource_changes: 'allow'}, expected})),
]};

/** Retained cases that are now allowed. */
export const nowAllowed = ['completion-bash-recommended'];
