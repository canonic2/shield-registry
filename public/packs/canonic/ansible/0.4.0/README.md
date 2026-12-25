# canonic/ansible 0.4.0

Requires Shield `>=0.87.0, <1.0.0`. Adds three settings to
[0.3.0](../0.3.0/README.md). Syntax checks, listings, inventory, documentation
and configuration stay allowed.

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | `ansible-playbook` runs, `--check` included |
| `package_additions` | `allow` | `ansible-galaxy install ROLE`, `role install` and `collection install`. Installing from a requirements file does not ask with either value |
| `package_publishing` | `allow` | `ansible-galaxy collection publish` and `role import` |

With `resource_changes: allow`, a playbook can change or delete anything its
tasks name, on every host in its inventory and on this computer. Shield checks
the paths in the command and does not read playbooks.

## Asks with any setting

- One-off modules with `ansible PATTERN`, `ansible-console` and
  `ansible-pull`;
- playbook runs that name a private key, a password or Vault option, or extra
  SSH arguments. Configure those in the inventory or `ansible.cfg` instead;
- playbooks, inventories and `-e @FILE` outside the approved folders;
- Galaxy installs from a URL, Git or another server, without certificate or
  signature checks, or with a token;
- Galaxy `remove`, `delete` and `setup`;
- `ansible-vault` view, edit, rekey and decryption to standard output.

Decrypting a Vault file in place or to a file stays refused.

Regenerate with `npm run build:pack -- ansible`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-action-settings.test.mjs`.
