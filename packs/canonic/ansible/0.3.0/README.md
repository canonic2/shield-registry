# canonic/ansible 0.3.0

Requires Shield `>=0.87.0, <1.0.0`. Ansible is allowed by default. 0.2.0
asked about every invocation, including `ansible-playbook --syntax-check`,
`ansible-doc` and `ansible-config list`. Ansible's default action runs tasks on
hosts, so that is the form this release names and asks about.

| Request | 0.2.0 | 0.3.0 |
| --- | --- | --- |
| `ansible-playbook` runs, `--check` and `--diff` included | Ask | Ask |
| `ansible PATTERN -m/-a` ad-hoc modules | Ask | Ask |
| `ansible-console`, `ansible-pull` | Ask | Ask (help and version Allow) |
| `ansible-playbook --syntax-check`, `--list-tasks`, `--list-tags`, `--list-hosts`; `ansible PATTERN --list-hosts` | Ask | Allow |
| `ansible-inventory`, `ansible-doc`, `ansible-config` | Ask | Allow |
| `ansible-galaxy` install, remove, delete, import, publish, setup | Ask | Ask |
| Other `ansible-galaxy` actions: list, search, info, verify, init, build, download | Ask | Allow |
| `ansible-vault` view, edit, rekey, `decrypt --output -` | Ask | Ask |
| `ansible-vault decrypt` in place or to a file | Ask | Deny |
| `ansible-vault` encrypt, create, encrypt_string | Ask | Allow |
| A named path outside the approved folders | Ask | Ask |
| Help, version and unknown options or subcommands | Ask | Allow, except on a run |

An inspection option decides a playbook command: `--syntax-check` with
`--become` or `--check` runs nothing and is allowed. Without one, a playbook
command is a run and asks, whatever other options it has. Ansible never executes
tasks in syntax or listing modes. Those modes still load `ansible.cfg`,
inventory scripts and plugins: they are project files, so the paths are checked
instead.

## Paths

Each tool's path options are checked against the approved folders: playbooks,
`-i` inventories, `--private-key`, connection, become and vault password
files, `-M` module paths, `--playbook-dir`, `ansible-config -c`,
`ansible-doc -r`, Galaxy requirement files and keyrings are read paths;
`ansible-inventory --output`, `ansible-vault --output`, the files Vault
encrypts or creates and Galaxy's install, init, build and download paths are
write paths. One outside them asks, and so does a command started outside the
project. An inline host list such as `-i host1,` is checked as a path in the
project and passes. `-e @FILE` isn't checked. Shield 0.87 refuses
`--private-key` in a path check, so it isn't checked either: syntax checks and
listings don't connect, so they don't read the key, and runs ask. Its alias
`--key-file` is checked.

## Secrets

Vault view, edit and decryption to standard output ask, since they show your
secrets. Decrypting in place or with `--output FILE` is denied: it leaves the
plaintext on disk, where it can be committed. The last `--output` is the one
Ansible uses. Project custom rules can change any of these decisions.

Everything else carries forward from [0.2.0](../0.2.0/README.md), whose
review notes still describe Ansible's startup, plugin and host boundaries.

Shield publishes the Codex executable prefixes `["ansible"]`, `["ansible-config"]`, `["ansible-config.bat"]`, `["ansible-config.cmd"]`, `["ansible-config.exe"]`, `["ansible-console"]`, `["ansible-console.bat"]`, `["ansible-console.cmd"]`, `["ansible-console.exe"]`, `["ansible-doc"]`, `["ansible-doc.bat"]`, `["ansible-doc.cmd"]`, `["ansible-doc.exe"]`, `["ansible-galaxy"]`, `["ansible-galaxy.bat"]`, `["ansible-galaxy.cmd"]`, `["ansible-galaxy.exe"]`, `["ansible-inventory"]`, `["ansible-inventory.bat"]`, `["ansible-inventory.cmd"]`, `["ansible-inventory.exe"]`, `["ansible-playbook"]`, `["ansible-playbook.bat"]`, `["ansible-playbook.cmd"]`, `["ansible-playbook.exe"]`, `["ansible-pull"]`, `["ansible-pull.bat"]`, `["ansible-pull.cmd"]`, `["ansible-pull.exe"]`, `["ansible-vault"]`, `["ansible-vault.bat"]`, `["ansible-vault.cmd"]`, `["ansible-vault.exe"]`, `["ansible.bat"]`, `["ansible.cmd"]`, `["ansible.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- ansible`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-allow-by-default.test.mjs`.
