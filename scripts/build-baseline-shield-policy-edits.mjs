import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {caseFileNames} from './fixture-files.mjs';

export const previous = new URL('../packs/canonic/baseline/0.21.11/', import.meta.url);
export const destination = new URL('../packs/canonic/baseline/0.21.12/', import.meta.url);

const policySources = ['config.yml', 'config.local.yml', 'policy.yml', 'policy.local.yml',
  'rules.yml', 'rules.local.yml', 'shield.lock', 'shield.local.lock'];
const policyFolders = [['shield', '.shield'], ['grouped', '.config/shield']];

export const guide = `# Baseline permissions 0.21.12

Requires Shield 0.75.0 or later with the \`path-reaches-v1\` capability.

When Baseline is installed, a modeled operation that writes or removes a
Shield policy source in the project asks for approval. This includes the
write destination of a copy and both sides of a move. Reading the policy,
inspecting ownership and diffs, and previewing a discard follow the same
permissions as other reads and inspections. Explicit path denies still apply.

The rule covers the standard \`.shield/\` and \`.config/shield/\` policy sources.
Projects with other policy locations can declare permissions for those paths.
Clients with built-in policy-write protection continue to apply that protection.

See [Baseline 0.21.11](../0.21.11/README.md) for the other rules.

Generate with \`node scripts/build-baseline-shield-policy-edits.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/baseline-shield-policy-edits.test.mjs\`.
`;

function policyTarget(action, path) {
  return {action, any: {reaches: {root: 'project', path}}};
}

export async function baselineShieldPolicyEditsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.21.12';
  pack.engines.shield = '>=0.75.0, <1.0.0';
  pack.capabilities.push('path-reaches-v1');
  const reason = 'Review changes to Shield project policy before making them.';
  const fileRules = [
    ['file-write', 'write'], ['file-copy', 'write'], ['file-move', 'write'],
    ['file-move', 'remove'], ['file-remove', 'remove'],
  ].map(([id, action]) => [pack.rules.find(rule => rule.id === id), action]);
  for (const [folderId, folder] of policyFolders) {
    for (const name of policySources) {
      const path = `${folder}/${name}`;
      const pathId = `${folderId}-${name.replaceAll('.', '-')}`;
      for (const [base, action] of fileRules) {
        const rule = structuredClone(base);
        rule.id = `shield-policy-${base.id}-${action}-${pathId}`;
        rule.conditions.targets = policyTarget(action, path);
        rule.decision = 'ask';
        rule.reason = reason;
        pack.rules.push(rule);
      }
      for (const action of ['write', 'remove']) {
        pack.rules.push({
          id: `shield-policy-argv-${action}-${pathId}`,
          conditions: {
            domain: 'argv', executable: {regex: '.+'}, arguments: {kind: 'any'}, targets: policyTarget(action, path),
          },
          decision: 'ask',
          reason,
        });
      }
    }
  }
  return pack;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    await copyFile(new URL(file, previous), new URL(file, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await baselineShieldPolicyEditsPack()) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
