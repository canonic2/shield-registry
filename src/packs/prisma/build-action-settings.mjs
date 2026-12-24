// Prisma 0.4.0: allow local work, and let the setting that remote packs share
// decide about changing a database. The command does not show which database
// that is, so it counts as remote.
//
// Like 0.3.0, each Allow lists the options it accepts. Any other form keeps the
// review or refusal it had.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, asks, retainedCases} from '../shared/action-settings.mjs';
import {readable, regex, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('prisma', '0.3.0');
export const version = '0.4.0';
export const directory = packDirectory('prisma', version);
export const settings = {resource_changes: remoteSettings.resource_changes};
export const askByDefault = ['resource_changes'];
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const addedCapabilities = ['negated-selectors-v1'];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

const schema = {'--schema': writable};
const local = {
  init: {flags: ['--with-model'], values: ['--datasource-provider', '--generator-provider', '--preview-feature'], paths: {'--output': writable}},
  generate: {flags: ['--no-hints', '--no-engine', '--allow-no-models', '--sql'], values: ['--generator'], paths: schema},
  validate: {paths: {'--schema': readable}},
  format: {flags: ['--check'], paths: schema},
  version: {flags: ['--json']},
  'migrate status': {paths: {'--schema': readable}},
  // Reads the structure of the database and rewrites the schema file.
  'db pull': {flags: ['--print', '--force'], values: ['--composite-type-depth'], paths: schema},
  'contract emit': {}, 'contract format': {},
  'migration plan': {}, 'migration status': {}, 'migration list': {}, 'migration log': {}, 'migration graph': {},
};
const changes = {
  'migrate deploy': {paths: schema},
  'migrate dev': {flags: ['--create-only', '--skip-seed', '--skip-generate'], values: ['-n', '--name'], paths: schema},
  'db push': {flags: ['--skip-generate'], paths: schema},
  'db seed': {},
};
const runnerFlags = ['--yes', '-y', '--no-install', '--offline', '--silent'];

function build() {
  // `dlx` always downloads the package, so it keeps its review.
  const routes = old.rules.filter(({id, conditions}) => id.endsWith('-review') && !conditions.arguments.values?.includes('dlx'));
  if (routes.length !== 11) throw Error('Prisma 0.3.0 routes changed');
  const added = [];
  for (const {id, conditions: {executable, arguments: route}} of routes) {
    const name = id.replace(/-review$/, '');
    const runner = route.kind === 'prefix' ? [...route.values.slice(0, -1), {one_of: ['prisma', 'prisma7']}] : [];
    const leading = runner.length ? {leading: {flags: runnerFlags, values: []}} : {};
    const push = (suffix, args, rest) => added.push(structuredClone({id: `${name}-${suffix}`, ...rest,
      conditions: {domain: 'argv', executable, ...(rest.decision === 'allow' ? {cwd: {within: {root: 'write'}}} : {}), arguments: args,
        ...(rest.paths ? {argument_paths: {grammar: args, options: rest.paths}} : {})}, paths: undefined}));
    for (const [commands, setting, reason] of [[local, undefined, 'Work on the local project, or read database structure.'],
      [changes, 'resource_changes', 'Change the database this project is configured to use.']]) {
      for (const [command, {flags = [], values = [], paths = {}}] of Object.entries(commands)) {
        const checked = {...paths, '--config': writable};
        push(`${command.replace(' ', '-')}-allowed`, {kind: 'options', prefix: [...runner, ...command.split(' ')], ...leading, flags,
          values: [...values, ...Object.keys(checked)], operands: false},
        {...(setting ? {when: allows(setting)} : {}), decision: 'allow', reason, paths: checked});
        // Another pack may allow a package runner, which outranks the fallback review.
        if (setting) push(`${command.replace(' ', '-')}-review`, {kind: 'prefix', values: [...runner, ...command.split(' ')], ...leading},
          {when: asks(setting), decision: 'ask', reason});
      }
    }
    push('help', {kind: 'options', prefix: runner, ...leading, flags: ['--help', '-h'], values: [], short_clusters: false, require_any: ['--help', '-h'],
      // The refusals of 0.3.0 cover their help too.
      operands: {match: {not: regex('(?s)-.*|.*[^a-z0-9-].*|reset|delete')}, min: 0, max: 3}}, {decision: 'allow', reason: 'Show help.'});
    push('version-option', {kind: 'options', prefix: runner, ...leading, flags: ['--version', '-v', '--json'], values: [], short_clusters: false,
      require_any: ['--version', '-v'], operands: false}, {decision: 'allow', reason: 'Show the version.'});
  }
  return {rules: [...structuredClone(old.rules), ...added.map(rule => JSON.parse(JSON.stringify(rule)))], addedRules: added.map(({id}) => id)};
}
const built = build();
export const {addedRules} = built;

export async function buildPack() {
  return structuredClone({...old, version, settings,
    capabilities: [...new Set([...old.capabilities, 'settings-v1', ...addedCapabilities])], rules: built.rules});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const added = built.rules.filter(({id}) => addedRules.includes(id));
  for (const command of index.commands)
    command.rule_ids.push(...added.filter(({conditions}) => conditions.executable.one_of.includes(command.name)).map(({id}) => id));
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/prisma ${version}

Requires Shield \`${old.engines.shield}\`. Local work no longer asks, and one
setting decides about changing a database. The refusals are those of
[0.3.0](../0.3.0/README.md).

## Allowed by default

\`prisma generate\`, \`validate\`, \`format\`, \`init\`, \`migrate status\`,
\`db pull\`, \`migrate diff\` between schema files, help and version, with files in
the approved folders. \`generate\` runs the generators that the schema names, and
Prisma runs the project's \`prisma.config.ts\`. \`db pull\` rewrites the schema file.

This covers \`prisma\` and \`prisma7\` directly and through \`npx\`, \`npm exec\`,
\`pnpm\`, \`pnpm exec\`, \`yarn\`, \`yarn exec\`, \`bunx\` and \`bun x\`.

## Setting

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | \`migrate dev\`, \`migrate deploy\`, \`db push\` and \`db seed\` |

These change the database that the project's configuration or \`DATABASE_URL\`
selects, which can be local or production. The command does not show which, so
\`allow\` covers both. A migration can drop tables, and Shield does not read
migrations.

## Asks with any setting

- \`db execute\`, which runs any SQL, and \`migrate resolve\`;
- \`--url\` and other options that name a database;
- \`studio\`, \`dev\` and other commands that keep running;
- Prisma's hosted services, such as \`project\`, \`postgres\` and \`deploy\`;
- a named version, such as \`npx prisma@7\`, and \`pnpm dlx\` or \`yarn dlx\`,
  because they can download another release;
- \`npm exec prisma\` and \`pnpm exec prisma\` with the Node pack installed, which
  reviews \`exec\` forms it does not name. Use \`npx prisma\` or \`pnpm prisma\`;
- files outside the approved folders, protected files, and unknown commands or
  options.

\`migrate reset\`, \`--force-reset\`, \`--accept-data-loss\` and deleting hosted
resources stay refused.

Regenerate with \`npm run build:pack -- prisma\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/prisma/prisma-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
