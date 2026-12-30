// #162 and #165. Apple's security-review would still ask for the certificate lookup
// when the project also enables it in Baseline.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {signingCases, signingMetadata, signingRules, signingSettings} from '../shared/signing-metadata.mjs';

export const previous = packDirectory('apple', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('apple', version);
export const settings = signingSettings;
export const addedRules = signingRules.map(rule => rule.id);
export const changedRules = ['security-investigate-decode-profile'];
export const addedCapabilities = ['argument-path-file-kind-v1'];
export const addedGates = [];
export const changedGates = [];
export const nowAllowed = [];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // #165. The generic decoder accepts paths that do not yet exist. Leave
  // embedded profiles exclusively to the shared, file-checked rule.
  const decoder = findEntry(pack.rules, 'security-investigate-decode-profile');
  decoder.conditions.arguments.values = [{name: '-i', repeat: 'forbid',
    match: {not: regex('(?is)(?:.*/)?embedded[.]mobileprovision')}}];
  decoder.requirements.argument_paths.options['-i'].path.match = regex('.+[.]mobileprovision');
  signingMetadata(pack);
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(entry => entry.name === 'security').rule_ids.push(...addedRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = signingCases();
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Apple development permissions ${version}

Apple and Baseline share the \`signing_metadata\` setting. It defaults to
\`allow\` for these exact queries with \`security\` or \`/usr/bin/security\`.

\`\`\`sh
security find-identity -v -p codesigning
security find-certificate -a -c "Apple Development" -p
\`\`\`

Choose \`ask\` to review these lookups of developer names, team identifiers
and public certificates.

The separate \`provisioning_profiles\` setting defaults to \`allow\` for
\`security cms -D -i target/App.app/embedded.mobileprovision\`. The resolved
file must exist inside a readable app bundle. Output goes to standard output.
Choose \`ask\` to review the team and device identifiers the profile may list.
The general profile decoder accepts other \`.mobileprovision\` inputs.
Shield can verify an existing input in a pipeline only when it recognizes
the other stages as read-only.

Other identity searches, keychain operations and signing artifacts keep
their [0.3.0 rules](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- apple\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-signing-metadata.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
