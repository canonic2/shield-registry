// PHP 0.3.1, #158 and #168. Let Shield resolve Composer's working folder before
// applying the same rules to the remaining command from that folder, and handle
// Laravel artisan migrate:rollback with help/--pretend allowed and a setting.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {regex, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {migrationRollbacks, rollbackCases} from './migration-rollbacks.mjs';
import {cases} from './working-directory-cases.mjs';

export const previous = packDirectory('php', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('php', version);

// Removing -d can leave global switches before the operation. Do not let
// those switches hide a review or the package_additions choice.
function composerOperations(pack, executable) {
  const leading = {flags: ['-q', '--quiet', '-v', '--verbose', '-n', '--no-interaction', '--ansi', '--no-ansi',
    '--profile', '--no-plugins', '--no-scripts', '--no-cache', '--no-progress'], values: []};
  for (const id of ['composer-global', 'composer-self-update', 'composer-exec', 'composer-add-package']) {
    const {conditions} = findEntry(pack.rules, id);
    conditions.arguments = {kind: 'prefix', values: conditions.arguments.prefix, leading};
  }
  // risk_tokens takes a literal prefix. Keep composer-credentials for a
  // leading "config" and apply its token check after global flags too.
  const credentials = findEntry(pack.rules, 'composer-credentials');
  const sensitive = credentials.conditions.arguments.any_of.map(token => token.regex ?? token).join('|');
  pack.preconditions = [{
    id: 'composer-config-after-options',
    conditions: {domain: 'argv', executable, arguments: {kind: 'prefix', values: ['config'], leading}},
    requires_any: [
      {arguments: {kind: 'prefix', values: ['config']}},
      {arguments: {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: regex(sensitive)}}}},
    ],
    on_unmet: {decision: 'ask', message: credentials.reason},
  }];
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.capabilities.push('directory-options-v1', 'prefix-leading-v1', 'preconditions-v1');
  const composer = findEntry(pack.rules, 'composer-review');
  composerOperations(pack, composer.conditions.executable);
  pack.directory_options = ['--working-dir', '-d'].map(option => ({
    executable: composer.conditions.executable, option, position: 'anywhere', paths: 'follow',
    ...(option === '-d' ? {forms: ['separate', 'attached', 'equals']} : {}),
  }));
  composer.requirements.cwd = writable.path;
  composer.on_unmet.message = 'Use an approved write folder and keep file arguments in approved folders, away from protected settings.';
  // Only fallback reviews yield to directory normalization. An absolute
  // --working-dir also matches outside-path. Both reviews still apply if
  // parsing fails or another outside option remains after normalization.
  const working = findEntry(pack.rules, 'composer-working-dir');
  working.fallback = true;
  working.reason = 'Review a Composer working folder that could not be resolved.';
  findEntry(pack.rules, 'composer-outside-path').fallback = true;
  migrationRollbacks(pack);
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const tool of ['php', 'artisan', 'sail']) {
    index.commands.find(command => command.name === tool).rule_ids.push(`${tool}-migrate-rollback`);
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

const nowAllowed = ['risk-review-composer-working-dir-detached-recommended', 'risk-review-composer-short-dir-recommended'];
const updatedDenials = {'php-artisan-delete-3-recommended': 'ask', 'artisan-delete-3-recommended': 'allow'};
export const caseFiles = async () => {
  const missing = new Set(Object.keys(updatedDenials));
  const retained = (await retainedCases(previous, nowAllowed)).map(document => ({
    ...document,
    cases: document.cases.map(row => {
      if (!Object.hasOwn(updatedDenials, row.name)) return row;
      if (row.expected !== 'deny') throw Error(`${row.name} was not denied before`);
      missing.delete(row.name);
      return {...row, expected: updatedDenials[row.name]};
    }),
  }));
  if (missing.size) throw Error(`The previous fixtures have no ${[...missing].join(', ')}`);
  return [...retained, cases, rollbackCases].map((document, index) => [caseFileName(index), document]);
};

export const guide = () => `# PHP, Composer and Laravel permissions ${version}

Composer can select an approved write folder with \`--working-dir=DIR\`,
\`--working-dir DIR\` or \`-d DIR\`. The folder can be another approved checkout.
Shield checks the rest of the command and its relative paths from that folder.

\`\`\`sh
composer --working-dir=app update vendor/package --no-install --no-scripts --dry-run
composer -d app install
\`\`\`

Missing values, repeated options and unresolved or unapproved paths ask.
Shield checks a folder that does not exist yet where it would be created.
The \`package_additions\` setting still covers \`require\` and \`create-project\`.
Global changes, credential access, self-updates and \`composer exec\` still
ask, including after global flags such as \`--no-interaction\`.

## Laravel migration rollbacks

\`migrate:rollback\` is no longer denied unconditionally, through \`php artisan\`,
\`./artisan\` or \`sail artisan\`:

- \`help migrate:rollback\`, \`migrate:rollback --help\` and \`migrate:rollback --pretend\`
  are always allowed;
- local \`migrate:rollback\` follows the \`migration_rollbacks\` setting (\`allow\` by
  default, or \`ask\` to review each rollback);
- \`--force\`, \`--env\` (attached or separate) and production environments ask with
  either value;
- \`migrate:fresh\`, \`migrate:refresh\`, \`migrate:reset\` and \`db:wipe\` stay denied.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- php\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/php/php-working-directory.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
