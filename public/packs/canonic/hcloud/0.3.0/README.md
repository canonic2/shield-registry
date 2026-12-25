# canonic/hcloud 0.3.0

Requires Shield `>=0.87.0, <1.0.0`. Adds one setting to
[0.2.0](../0.2.0/README.md). Reading stays allowed, and the context and file
checks are unchanged.

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | Creating, updating, attaching, resizing, labeling, starting and stopping resources, and adding DNS records |

`server create` follows the setting only with `--ssh-key`. Without a key,
`hcloud` prints the root password, so it asks.

With `resource_changes: allow`, changes can still cost money or interrupt a
service: `server reset`, `poweroff` and `change-type` are included.

## Asks with any setting

- Deleting resources, `server rebuild` and restoring a storage box snapshot;
- changing firewall rules, detaching a firewall, adding an SSH key, and storage
  box access;
- turning off protection, backups or snapshot plans;
- removing or replacing DNS records, name servers, routes, subnets and load
  balancer services, and importing a zone file;
- private keys, passwords and standard input;
- inference tokens, `hcloud api`, screenshots, and changing the CLI's own
  context or configuration;
- custom endpoints, configuration files and debug output;
- commands the pack does not name.

Commands that print passwords or tokens, and files outside the approved
folders, stay refused.

Regenerate with `npm run build:pack -- hcloud`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hcloud/hcloud-action-settings.test.mjs`.
