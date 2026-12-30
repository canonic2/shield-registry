# Ansible permissions 0.4.1

With `resource_changes: allow`, a playbook can name this exact pair of SSH
options once, with an optional inventory selected by `-i`:

```sh
ansible-playbook -i inventory.yml status.yml --ssh-extra-args '-o StrictHostKeyChecking=yes -o KexAlgorithms=sntrup761x25519-sha512@openssh.com'
```

The default setting still asks before running a playbook. Shield checks both
paths. Other SSH arguments, repeated options and commands that also supply
credentials still need review.

Other decisions follow [0.4.0](../0.4.0/README.md).

Regenerate with `npm run build:pack -- ansible`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-host-verification.test.mjs`.
