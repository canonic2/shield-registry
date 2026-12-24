// Docker 0.4.0: let settings decide whether publishing images and removing
// named volumes ask.
//
// Compose uses -v for two things: `down -v` deletes volumes, and `run -v`
// mounts a host folder. Only a plain `down` leaves the scan that asks for -v.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, allows, asks, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('docker', '0.3.2');
export const version = '0.4.0';
export const directory = packDirectory('docker', version);

export const settings = {
  image_pushes: actionSetting('Let the agent push images to a registry without asking?',
    'Whether publishing images, manifests or a Compose application to a registry asks first, including builds with --push. Signing images, publishing environment values and logging in ask with either value.'),
  volume_removal: actionSetting('Let the agent delete named Docker volumes without asking?',
    'Whether volume rm and compose down -v ask first. This permanently deletes the data in those volumes. Pruning volumes asks with either value, since it reaches other projects.'),
};

const pushes = ['push', 'image-push', 'manifest-create', 'manifest-annotate', 'manifest-push', 'buildx-imagetools-create'];
const removals = ['volume-rm', 'volume-remove'];
const withContext = ids => ids.flatMap(id => [id, `${id}-context`]);
const scans = ['publish', 'compose-publish', 'compose-publish-context', 'compose-publish-context-2', 'docker-compose-publish'];
const files = ['compose-files', 'compose-files-context', 'compose-files-context-2', 'docker-compose-files'];
const replaced = id => id.replace('-files', '-volumes');
const published = id => id.replace('-publish', '-publish-env');

// Build rules that left --push to the unlisted review.
const builds = ['build', 'buildx-build', 'buildx-b', 'builder-build', 'image-build', 'bake', 'buildx-bake', 'buildx-f'];
export const changedRules = [...withContext(builds), ...withContext(pushes), ...withContext(removals), ...scans, ...files];
export const changedGates = [];
export const addedRules = [
  ...[...withContext(pushes), ...withContext(removals)].map(id => `${id}-allowed`),
  ...files.map(replaced), ...scans.slice(1).map(published)];
export const addedGates = [];
export const addedCapabilities = ['risk-token-exceptions-v1', 'unknown-options-v1'];

// `down` as the only word, with Compose's own options and those of `down`.
const down = prefix => ({kind: 'options', prefix,
  flags: ['-v', '--volumes', '--remove-orphans', '--all-resources', '--compatibility', '--dry-run'],
  values: ['--ansi', '--env-file', '-f', '--file', '--parallel', '--profile', '--progress', '--project-directory', '-p',
    '--project-name', '-t', '--timeout', '--rmi'],
  operands: {match: {one_of: ['down']}, min: 1, max: 1}, parse: 'intermixed'});

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  Object.assign(pack.settings, settings);
  pack.capabilities.push(...addedCapabilities);
  const {rules} = pack;
  const added = [];
  // `unlisted` asks for every command without a rule, so the default needs an Allow.
  const allowed = (ids, setting, reason, forbid) => {
    for (const id of withContext(ids)) {
      const {conditions} = findEntry(rules, id);
      const {values: prefix, leading} = conditions.arguments;
      added.push({id: `${id}-allowed`, when: allows(setting), decision: 'allow', reason, conditions: {...conditions,
        arguments: {kind: 'options', prefix, ...(leading ? {leading} : {}), flags: [], values: forbid ?? [], operands: true,
          unknown_options: 'skip', ...(forbid ? {forbid} : {})}}});
    }
  };
  allowed(pushes, 'image_pushes', 'Publish images to a registry.', ['-f', '--file', '--metadata-file']);
  allowed(removals, 'volume_removal', 'Delete the named volumes.');
  for (const id of files) {
    const rule = findEntry(rules, id);
    const {prefix} = rule.conditions.arguments;
    added.push({id: replaced(id), when: asks('volume_removal'), decision: 'ask', reason: 'Delete the application\'s volumes.',
      conditions: {...rule.conditions, arguments: {kind: 'risk_tokens', prefix, any_of: ['-v', '--volumes']}}});
    rule.conditions.arguments.except_options = [down(prefix)];
  }
  for (const id of scans.slice(1)) {
    const {conditions} = findEntry(rules, id);
    added.push({id: published(id), decision: 'ask', reason: 'Publish environment values with the application.',
      conditions: {...conditions, arguments: {...conditions.arguments, any_of: ['--with-env']}}});
  }
  for (const id of withContext(builds)) {
    const {conditions, requirements} = findEntry(rules, id);
    for (const grammar of [conditions.arguments, requirements?.argument_paths?.grammar])
      if (grammar?.forbid) grammar.forbid = grammar.forbid.filter(name => name !== '--push');
  }
  reviewWhen(rules, 'image_pushes', [...withContext(pushes), ...scans]);
  reviewWhen(rules, 'volume_removal', withContext(removals));
  rules.push(...added);
  return pack;
}

/** The command index with the new rules. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) {
    const compose = command.name === 'docker-compose';
    command.rule_ids.push(...addedRules.filter(id => id.startsWith('docker-compose') === compose));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# Docker permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Two settings decide whether common actions ask. Each is \`allow\` by default;
choose \`ask\` to review every request, as 0.3.2 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`image_pushes\` | \`push\`, \`image push\`, \`manifest\` create, annotate and push, \`buildx imagetools create\`, builds with \`--push\`, and Compose \`push\` and \`publish\` | \`login\`, image signing, plugin pushes, \`imagetools create\` with \`-f\` or \`--metadata-file\`, \`compose publish --with-env\`, and builds that already asked |
| \`volume_removal\` | \`volume rm\` and \`compose down -v\` for the whole application | \`volume prune\`, \`system prune\`, and Compose \`-v\` on any other command |

Deleting a volume permanently deletes its data. On \`compose run\`, \`-v\` mounts a
host folder instead, so it still asks. So do \`compose rm -v\` and \`compose down
-v SERVICE\`.

Everything else carries forward from [0.3.2](../0.3.2/README.md).

Regenerate with \`npm run build:pack -- docker\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/docker/docker-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
