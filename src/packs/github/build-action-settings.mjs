// GitHub 0.11.30: let settings decide whether merging a pull request,
// submitting a review and publishing a release ask, and allow workflow artifact
// downloads into approved folders. See action-settings.mjs.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionsNowAllowed, actionSettingCases} from './action-setting-cases.mjs';
import {actionSettingsInventory, addActionSettings} from './action-settings.mjs';

export const previous = packDirectory('github', '0.11.29');
export const version = '0.11.30';
export const directory = packDirectory('github', version);

export async function actionSettingsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  addActionSettings(pack);
  return pack;
}

export const commandIndex = async () =>
  actionSettingsInventory(JSON.parse(await readFile(new URL('commands.json', previous))));

/** The retained fixtures, with the actions now allowed, then the new cases. */
export async function caseFiles() {
  const retained = (await caseDocuments(previous)).map(document => ({...document,
    cases: document.cases.map(row => ({...row, expected: actionsNowAllowed.includes(row.name) ? 'allow' : row.expected}))}));
  return [...retained, actionSettingCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/github ${version}

Three new settings decide whether common pull request and release actions ask.
Each is \`allow\` by default. Choose \`ask\` to review every request, as 0.11.29
did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`pull_request_merges\` | \`gh pr merge\`, including \`--auto\` and \`--delete-branch\`, and the MCP merge tool | \`--admin\`, and merges through \`gh api\` |
| \`pull_request_reviews\` | \`gh pr review\`, and a plain review submission through \`gh api\` | Deleting or dismissing a review, and \`-F name=@path\` |
| \`releases\` | \`gh release create\` (and its alias \`new\`), \`edit\` and \`upload\` | \`--clobber\`, and deleting a release or asset |

An approval submitted by the agent can count towards a repository's required
reviews. With the \`repository\` setting, requests for other repositories are
still refused.

These commands can send local files to GitHub. A release asset, notes file, body
file or \`--input\` file outside the approved read folders, or in \`.git\`, agent
settings or a credential file such as \`.env\`, asks with either value. So does an
asset written with a quoted wildcard.

\`gh run download\` no longer asks: its repository and destination folder were
already checked, and other destinations are still refused.

Everything else carries forward from [0.11.29](../0.11.29/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await actionSettingsPack(), cases: await caseFiles(), guide: guide(),
    commands: JSON.stringify(await commandIndex()) + '\n'});
}

if (isMain(import.meta.url)) await build();
