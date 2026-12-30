// Issue #152. The exception only lifts the SSH review. The playbook setting
// and the default rule's inventory and playbook path checks still apply.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases} from './host-verification-cases.mjs';

export const previous = packDirectory('ansible', '0.4.0');
export const version = '0.4.1';
export const directory = packDirectory('ansible', version);
const verification = '-o StrictHostKeyChecking=yes -o KexAlgorithms=sntrup761x25519-sha512@openssh.com';

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const review = findEntry(pack.rules, 'ansible-playbook-credentials');
  const file = {regex: '[^-@].*'};
  review.conditions.arguments.except_options.push({
    kind: 'options', prefix: [], flags: [], short_attached: false,
    values: [
      {name: '-i', match: file, repeat: 'forbid'},
      {name: '--ssh-extra-args', match: {exact: verification}, repeat: 'forbid'},
    ],
    operands: {match: file, min: 1, max: 1}, require_all: ['--ssh-extra-args'],
  });
  return pack;
}

export const caseFiles = async () => [...await caseDocuments(previous), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = `# Ansible permissions ${version}

With \`resource_changes: allow\`, a playbook can name this exact pair of SSH
options once, with an optional inventory selected by \`-i\`:

\`\`\`sh
ansible-playbook -i inventory.yml status.yml --ssh-extra-args '${verification}'
\`\`\`

The default setting still asks before running a playbook. Shield checks both
paths. Other SSH arguments, repeated options and commands that also supply
credentials still need review.

Other decisions follow [0.4.0](../0.4.0/README.md).

Regenerate with \`npm run build:pack -- ansible\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-host-verification.test.mjs\`.
`;

if (isMain(import.meta.url))
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide});
