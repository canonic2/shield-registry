// PHP 0.3.0: let settings decide whether adding Composer packages, running
// Laravel Tinker and sharing a Sail site ask. The tools' fallback already
// allows, so each review only gains a condition.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('php', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('php', version);

export const settings = {
  ...pickSettings('package_additions'),
  tinker_sessions: actionSetting('Let the agent run code through Laravel Tinker without asking?',
    'Whether php artisan tinker asks first, through PHP, Artisan or Sail. Tinker runs PHP code in the application, with its database. Naming a production environment asks with either value.'),
  public_sharing: actionSetting('Let the agent publish a local Laravel site at a public URL without asking?',
    'Whether sail share asks first.'),
};

const reviews = {
  package_additions: ['composer-add-package'],
  tinker_sessions: ['php-tinker', 'artisan-tinker', 'sail-tinker'],
  public_sharing: ['sail-share'],
};
export const changedRules = Object.values(reviews).flat();
export const changedGates = [];
export const addedRules = [];
export const addedGates = [];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.settings = {...pack.settings, ...settings};
  if (!pack.capabilities.includes('settings-v1')) pack.capabilities.push('settings-v1');
  for (const [setting, ids] of Object.entries(reviews)) reviewWhen(pack.rules, setting, ids);
  return pack;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# PHP, Composer and Laravel permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Three settings decide whether common actions ask. Each is \`allow\` by default;
choose \`ask\` to review every request, as 0.2.0 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`package_additions\` | \`composer require\` and \`create-project\` | \`composer global\`, \`composer exec\`, another working folder |
| \`tinker_sessions\` | \`artisan tinker\`, through PHP, Artisan or Sail | \`--env\`, \`--force\` or a \`production\` argument |
| \`public_sharing\` | \`sail share\` | None |

\`package_additions\` has the same name in the Go, Node and Python packs.
Composer plugins and scripts run when a package is installed. Destructive
Artisan commands such as \`migrate:fresh\` stay refused.

Everything else carries forward from [0.2.0](../0.2.0/README.md).

Regenerate with \`npm run build:pack -- php\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/php/php-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
