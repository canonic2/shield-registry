// Independent expected decisions for Ansible 0.4.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

const names = ['resource_changes', 'package_additions', 'package_publishing'];
const runs = settingCases('runs', names, {fallback: 'ask', follows: bothForms([
  ['playbook', 'ansible-playbook site.yml', 'resource_changes'],
  ['inventory', 'ansible-playbook -i inventory.ini playbooks/site.yml', 'resource_changes'],
  ['check', 'ansible-playbook --check --diff site.yml', 'resource_changes'],
  ['limit', 'ansible-playbook site.yml --limit web --tags=deploy -vvv', 'resource_changes'],
  ['become', 'ansible-playbook -b --become-user root site.yml', 'resource_changes'],
  ['variables', 'ansible-playbook -e release=1.2.3 -e @vars/example.yml site.yml', 'resource_changes'],
  ['environment', './.venv/bin/ansible-playbook site.yml', 'resource_changes'],
]), always: bothForms([
  ['syntax', 'ansible-playbook --syntax-check site.yml', 'allow'],
  ['syntax-vault', 'ansible-playbook --syntax-check --vault-password-file vault-pass site.yml', 'allow'],
  ['tasks', 'ansible-playbook --list-tasks site.yml', 'allow'],
  ['inventory-list', 'ansible-inventory -i inventory.ini --list', 'allow'],
  // Hosts and code that no playbook in the project names.
  ['module', 'ansible all -i inventory.ini -m ping', 'ask'],
  ['console', 'ansible-console all', 'ask'],
  ['pull', 'ansible-pull -U https://example.test/automation.git', 'ask'],
  // Keys, passwords and SSH options.
  ['key', 'ansible-playbook --private-key keys/deploy site.yml', 'ask'],
  ['key-attached', 'ansible-playbook --private-key=/outside/deploy site.yml', 'ask'],
  ['key-abbreviated', 'ansible-playbook --priv /outside/deploy site.yml', 'ask'],
  ['key-alias', 'ansible-playbook --key-file=/outside/deploy site.yml', 'ask'],
  ['prompt', 'ansible-playbook -K site.yml', 'ask'],
  ['prompt-cluster', 'ansible-playbook -bK site.yml', 'ask'],
  ['prompt-long', 'ansible-playbook --ask-become-pass site.yml', 'ask'],
  ['vault', 'ansible-playbook --vault-password-file vault-pass site.yml', 'ask'],
  ['vault-id', 'ansible-playbook --vault-id dev@vault-pass site.yml', 'ask'],
  ['become-file', 'ansible-playbook --become-password-file pass site.yml', 'ask'],
  ['ssh', 'ansible-playbook --ssh-common-args=-oProxyCommand=example site.yml', 'ask'],
  // Files elsewhere.
  ['outside', 'ansible-playbook /outside/site.yml', 'ask'],
  ['outside-inventory', 'ansible-playbook -i /outside/inventory.ini site.yml', 'ask'],
  ['outside-inventory-abbreviated', 'ansible-playbook --inv=/outside/inventory.ini site.yml', 'ask'],
  ['outside-modules', 'ansible-playbook -M ../modules site.yml', 'ask'],
  ['outside-variables', 'ansible-playbook -e @/outside/vars.yml site.yml', 'ask'],
  ['outside-variables-attached', 'ansible-playbook --extra-vars=@../vars.yml site.yml', 'ask'],
  ['variables-environment', 'ansible-playbook -e @.env site.yml', 'ask'],
  ['vault-view', 'ansible-vault view secrets.yml', 'ask'],
  ['vault-decrypt', 'ansible-vault decrypt secrets.yml', 'deny'],
])});

const packages = settingCases('packages', names, {follows: bothForms([
  ['install', 'ansible-galaxy install example.role', 'package_additions'],
  ['role', 'ansible-galaxy role install example.role -p roles', 'package_additions'],
  ['collection', 'ansible-galaxy -v collection install example.collection', 'package_additions'],
  ['publish', 'ansible-galaxy collection publish build/example.tar.gz', 'package_publishing'],
  ['import', 'ansible-galaxy role import example role', 'package_publishing'],
]), always: bothForms([
  ['requirements', 'ansible-galaxy install -r requirements.yml', 'allow'],
  ['collection-requirements', 'ansible-galaxy collection install -r requirements.yml', 'allow'],
  ['list', 'ansible-galaxy collection list', 'allow'],
  ['remove', 'ansible-galaxy role remove example.role', 'ask'],
  ['delete', 'ansible-galaxy role delete example role', 'ask'],
  ['url', 'ansible-galaxy collection install https://example.test/example.tar.gz', 'ask'],
  ['git', 'ansible-galaxy role install git+https://example.test/role.git', 'ask'],
  ['git-verbose', 'ansible-galaxy -vv collection install git+https://example.test/role.git', 'ask'],
  ['git-ssh', 'ansible-galaxy collection install git@example.test:acme/role.git', 'ask'],
  ['server', 'ansible-galaxy collection install example.collection --server https://example.test', 'ask'],
  ['server-short', 'ansible-galaxy collection install -s https://example.test example.collection', 'ask'],
  ['certificates', 'ansible-galaxy collection install --ignore-certs example.collection', 'ask'],
  ['signatures', 'ansible-galaxy collection install --disable-gpg-verify example.collection', 'ask'],
  ['token', 'ansible-galaxy collection publish build/example.tar.gz --token example', 'ask'],
  ['archive-outside', 'ansible-galaxy collection install /outside/example.tar.gz', 'ask'],
  ['publish-outside', 'ansible-galaxy collection publish ../example.tar.gz', 'ask'],
  ['requirements-outside', 'ansible-galaxy install -r /outside/requirements.yml', 'ask'],
  ['destination-outside', 'ansible-galaxy role install example.role -p /outside/roles', 'ask'],
])});

export const actionSettingCases = {schema_version: 2, cases: [...runs.cases, ...packages.cases]};

/** Retained cases that are now allowed. */
export const nowAllowed = ['galaxy-install', 'galaxy-role-install', 'galaxy-collection-install', 'galaxy-verbose-install', 'galaxy-role-import'];
