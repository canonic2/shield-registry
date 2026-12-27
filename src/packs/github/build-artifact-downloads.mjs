// The repository list is optional for downloads, as it is for release assets.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases, nowAllowed} from './artifact-download-cases.mjs';

export const previous = packDirectory('github', '0.11.30');
export const version = '0.11.31';
export const directory = packDirectory('github', version);
const removed = 'run-download-repository-unconfigured';
const read = async file => JSON.parse(await readFile(new URL(file, previous)));

export async function buildPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.rules = pack.rules.filter(rule => rule.id !== removed);
  const download = findEntry(pack.rules, 'run-download');
  delete download.when;
  download.reason = 'Download workflow artifacts from a named repository into an approved writable folder.';

  // With no list, still require an explicit OWNER/REPO, never a host override.
  // The existing cli-repository check additionally enforces a configured list.
  const gate = findEntry(pack.preconditions, 'cli-run-download-repo');
  const grammar = gate.requires_any[0].arguments;
  const check = name => ({name, match: pack.settings.repository.items.match});
  grammar.leading.values = grammar.leading.values.map(check);
  grammar.values = grammar.values.map(name => grammar.require_any.includes(name) ? check(name) : name);
  gate.on_unmet.message = 'For gh run download, pass -R or --repo with OWNER/REPO. If a repository list is configured, choose a listed repository.';
  return pack;
}

export async function commandIndex() {
  const index = await read('commands.json');
  const gh = index.commands.find(command => command.name === 'gh');
  gh.rule_ids = gh.rule_ids.filter(id => id !== removed);
  return JSON.stringify(index, null, 2) + '\n';
}

export async function caseFiles() {
  const retained = await caseDocuments(previous);
  for (const row of retained.flatMap(document => document.cases))
    if (nowAllowed.includes(row.name)) row.expected = 'allow';
  return [...retained, cases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/github ${version}

You can download workflow artifacts without configuring the optional
\`repository\` list. Name the repository and a numbered run, for example

\`\`\`sh
gh run download 123456789 -R acme/web --dir evidence
\`\`\`

If you set \`repository\`, downloads still require a listed repository. Use
\`OWNER/REPO\` without a hostname. Downloads extract files, so choose an approved
writable subfolder away from Git, Shield and agent settings. To select a single
artifact, pass its exact name with \`--name\` and a destination with \`--dir\`.

All other decisions follow [0.11.30](../0.11.30/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-artifact-downloads.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
