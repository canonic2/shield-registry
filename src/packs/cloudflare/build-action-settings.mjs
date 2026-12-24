// Cloudflare 0.3.0: allow local work and account metadata, and let the settings
// shared with AWS decide about remote changes and stored data.
//
// The published pack has one review for each way to run a CLI, and refusals. The
// Allows name their commands and check paths themselves. They outrank both, so
// none may start with a refused command, such as `preview`.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases} from '../shared/action-settings.mjs';
import {regex, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, retainedAllows} from './action-setting-cases.mjs';

export {cases};
export const previous = packDirectory('cloudflare', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('cloudflare', version);
export const settings = {resource_changes: remoteSettings.resource_changes, data_reads: remoteSettings.data_reads};
export const askByDefault = ['resource_changes'];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

const any = (...values) => ({one_of: values});
const words = text => text.split(' ');
/** Commands by effect. Each row is the words of a command, with alternatives. */
const wrangler = {
  local: [[any('types', 'docs', 'complete', 'build', 'whoami')], [any('check', 'telemetry'), any('startup', 'status')], ['d1', 'migrations', 'create'],
    ['pages', any('functions', 'project'), any('build', 'optimize-routes', 'validate')]],
  // No command here returns a secret: \`secret list\` prints names.
  metadata: [
    [any(...words('deployments versions secret queues d1 vectorize hyperdrive containers dispatch-namespace workflows pipelines ai-search cert mtls-certificate')),
      any(...words('list get info view status describe insights stats'))],
    [any(...words('kv artifacts queues r2 d1 pages versions flagship ai ai-search agent-memory containers pipelines k2 vpc')),
      any(...words('namespace namespaces repos subscription consumer bucket migrations time-travel project deployment secret apps flags models finetune jobs images streams sinks service')),
      any(...words('list ls get info'))],
    ['r2', 'bucket', any(...words('domain lifecycle cors lock notification dev-url')), any('list', 'get')]],
  data: [['kv', any('key', 'bulk'), any('get', 'list')], [any('vectorize', 'ai-search', 'd1'), any('query', 'get-vectors', 'list-vectors', 'search', 'export')],
    [any('r2', 'workflows'), any('object', 'instances'), any('get', 'list', 'describe')]],
  change: [[any('deploy', 'publish', 'rollback')], [any('versions', 'pages', 'triggers', 'containers'), any('upload', 'deploy', 'publish', 'build', 'push')],
    [any('d1', 'queues', 'vectorize', 'ai-search', 'pipelines', 'dispatch-namespace'),
      any('create', 'update', 'pause-delivery', 'resume-delivery', 'insert', 'upsert', 'create-metadata-index')],
    [any('kv', 'r2', 'pages'), any('namespace', 'bucket', 'project', 'deployment'), any('create', 'rename', 'update')],
    ['kv', any('key', 'bulk'), 'put'], ['r2', any('object', 'bulk'), 'put'], ['d1', 'migrations', 'apply'],
    ['workflows', 'instances', any('pause', 'resume', 'restart')],
    ['flagship', any('apps', 'flags'), any('create', 'update', 'set', 'enable', 'disable', 'split', 'rollout')]],
};
// A separate option value is checked as a word. These can also be attached.
const pathOptions = ['--config', '-c', '--cwd', '--env-file', '--file', '--outdir', '--output', '--persist-to'];
// `--env` is named so that it is not read as short for `--env-file`.
const checked = wordCheck({values: [...pathOptions, '--env', '-e'], options: Object.fromEntries(pathOptions.map(name => [name, writable])), words: writable});
const loopback = any('127.0.0.1', 'localhost', '::1');

function build() {
  const added = [];
  const allow = (id, conditions, args, reason, setting) => added.push({id, ...(setting ? {when: allows(setting)} : {}), decision: 'allow', reason,
    conditions: {domain: 'argv', executable: structuredClone(conditions.executable), arguments: args, cwd: {within: {root: 'write'}}}, ...structuredClone(checked)});
  // Another registry or cache decides which program runs, so those options ask.
  const trusted = leading => ({...structuredClone(leading), values: leading.values.filter(name => !['--registry', '--cache'].includes(name))});
  const optionsOf = (leading, prefix, rest) => ({kind: 'options', leading, prefix, flags: [], values: [], ...(rest.operands ? {} : {operands: true, unknown_options: 'skip'}), ...rest});
  // One rule covers the runners that take the package in the same place.
  const routes = (pattern, name) => {
    const reviews = old.rules.filter(({id}) => pattern.test(id)).map(({conditions}) => conditions);
    const executable = list => ({one_of: [...new Set(list.flatMap(conditions => conditions.executable.one_of))]});
    const values = conditions => conditions.arguments.values ?? [];
    const at = length => reviews.filter(conditions => values(conditions).length === length);
    const verbs = [...new Set(at(2).map(conditions => values(conditions)[0]))];
    return [[`${name}-direct`, at(0), []], [`${name}-runner`, at(1), [values(at(1)[0])[0]]],
      [`${name}-runner-command`, at(2), [any(...verbs), values(at(2)[0])[1]]], [`${name}-runner-separator`, at(3), values(at(3)[0])]]
      .map(([route, list, runner]) => ({route, runner, conditions: {executable: executable(list)}}));
  };

  const wranglerLeading = trusted(findEntry(old.rules, 'wrangler-route-1-review').conditions.arguments.leading);
  for (const {route, runner, conditions} of routes(/^wrangler-route-\d+-review$/, 'wrangler')) {
    const group = (kind, reason, setting) => wrangler[kind].forEach((command, index) =>
      allow(`${route}-${kind}-${index}`, conditions, {kind: 'prefix', leading: wranglerLeading, values: [...runner, ...command]}, reason, setting));
    group('local', 'Build, check or describe the project locally.');
    group('metadata', 'Read account metadata.');
    group('data', 'Read stored data.', 'data_reads');
    group('change', 'Deploy or change remote resources.', 'resource_changes');
    // Only named options and one path: what follows `--` would run as a command.
    for (const [name, command] of [['dev', ['dev']], ['pages-dev', ['pages', 'dev']]])
      allow(`${route}-${name}`, conditions, optionsOf(wranglerLeading, [...runner, ...command], {
        flags: ['--local', '--live-reload', '--test-scheduled', '--minify', '--no-bundle', '--show-interactive-dev-session', '--latest'],
        values: [{name: '--ip', match: loopback, repeat: 'last'}, '--port', '--inspector-port', '--env', '-e', '--config', '-c', '--persist-to', '--compatibility-date',
          '--compatibility-flags', '--compatibility-flag', '--log-level', '--assets', '--var', '--define', '--env-file', '--binding', '--kv', '--d1', '--r2'],
        operands: {match: regex('[^-].*'), min: 0, max: 1}}), 'Run the project on this computer.');
    allow(`${route}-dry-run`, conditions, optionsOf(wranglerLeading, [...runner, 'deploy'], {flags: ['--dry-run'], require_any: ['--dry-run']}), 'Build without deploying.');
    for (const [index, command] of [['d1', 'execute'], ['d1', 'migrations', 'apply'], ['kv', any('key', 'bulk'), any('get', 'list', 'put')], ['r2', 'object', any('get', 'put')]].entries())
      allow(`${route}-local-store-${index}`, conditions, optionsOf(wranglerLeading, [...runner, ...command], {flags: ['--local', '--remote'], require_any: ['--local'], forbid: ['--remote']}),
        'Use the local copy of the project\'s storage.');
    allow(`${route}-execute`, conditions, optionsOf(wranglerLeading, [...runner, 'd1', 'execute'], {
      values: [{name: '--command', match: {not: regex(String.raw`(?is).*\b(?:drop|delete|truncate)\b.*`)}, repeat: 'last'}]}), 'Run SQL that does not delete data.', 'resource_changes');
  }

  // Generated commands end in a verb. Their other words must not name secrets,
  // access or protection.
  const product = {not: regex('-.*|.*(?:secret|token|credential|password|auth|access|key|cert|ssl|tunnel|member|role|account|user|firewall|waf|registrar|security).*')};
  const cfLeading = trusted(findEntry(old.rules, 'cf-route-1-review').conditions.arguments.leading);
  for (const {route, runner, conditions} of routes(/^cf-route-\d+-review$/, 'cf')) {
    const command = (name, values, reason, setting) => allow(`${route}-${name}`, conditions, {kind: 'prefix', leading: cfLeading, values: [...runner, ...values]}, reason, setting);
    command('build', ['build'], 'Build the project.');
    command('deploy', ['deploy'], 'Deploy the project.', 'resource_changes');
    allow(`${route}-dev`, conditions, optionsOf(cfLeading, [...runner, 'dev'], {flags: ['--remote', '--tunnel'],
      values: ['--ip', '--host'].map(name => ({name, match: loopback, repeat: 'last'})), forbid: ['--remote', '--tunnel']}), 'Run the project on this computer.');
    for (const depth of [1, 2, 3]) {
      const products = Array(depth).fill(product);
      command(`read-${depth}`, [...products, any('list', 'get')], 'Read account resources.', 'data_reads');
      command(`change-${depth}`, [...products, any('create', 'update', 'edit', 'put', 'upload', 'copy')], 'Create or change remote resources.', 'resource_changes');
    }
  }

  const cloudflared = findEntry(old.rules, 'cloudflared-review').conditions;
  for (const [index, values] of [['tunnel', any('list', 'info')], ['tunnel', 'route', 'ip', any('show', 'list', 'get')], ['tunnel', 'vnet', 'list'], ['tunnel', 'ingress', any('validate', 'rule')]].entries())
    allow(`cloudflared-read-${index}`, cloudflared, {kind: 'prefix', leading: {flags: [], values: ['--config'], interleaved: true}, values}, 'Read tunnel metadata or check local configuration.');
  return added;
}
const added = build();
export const addedRules = added.map(({id}) => id);
export const removedRules = [];
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];
export const addedCapabilities = ['requirements-v1', 'argument-paths-v1', 'access-paths-v1', 'location-v1', 'negated-selectors-v1', 'unknown-options-v1'];

/** A retained command without its package runner. */
const plain = argv => argv.join(' ').replace(/^(?:npx(?: -y)?|npm exec(?: --)?|pnpm(?: exec| dlx)?|yarn(?: exec| dlx)?|bunx|bun x) /, '').replace(/^\/\S+\/(?=wrangler |cloudflared )/, '');
export const nowAllowed = (await caseDocuments(previous)).flatMap(document => document.cases)
  .filter(row => row.expected === 'ask' && row.argv && !row.argv[0].startsWith('/outside') && retainedAllows.has(plain(row.argv))).map(({name}) => name);

export async function buildPack() {
  return structuredClone({...old, version, settings, capabilities: [...new Set([...old.capabilities, 'settings-v1', ...addedCapabilities])], rules: [...old.rules, ...added]});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands)
    command.rule_ids.push(...added.filter(({conditions}) => conditions.executable.one_of.includes(command.name)).map(({id}) => id));
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/cloudflare ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Decisions are the same through \`npx\`,
\`npm exec\`, \`pnpm\`, \`yarn\`, \`bunx\` and \`bun x\`.

## Allowed by default

- Local work in the approved write folders: \`wrangler dev\`, \`pages dev\`,
  \`types\`, \`deploy --dry-run\`, D1, KV and R2 commands with \`--local\`,
  \`cf dev\` and \`cf build\`.
- Account metadata, such as \`wrangler deployments list\`, \`whoami\` and
  \`secret list\`, which prints names only.
- \`cloudflared tunnel list\` and \`info\`, and checking ingress rules.

## Settings

The AWS pack has the same settings, so one answer covers both.

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | Deploying and rolling back Workers and Pages; creating and writing to KV, R2, D1, Queues, Vectorize and similar; \`cf deploy\` and \`cf\` commands that create or update |
| \`data_reads\` | \`allow\` | KV values, R2 objects, D1 exports, Vectorize queries, workflow instances, and \`cf\` commands that list or get |

With \`resource_changes: allow\`, D1 migrations and SQL files can delete data.
Shield does not read them. It does ask about \`d1 execute --command\` when the SQL
says drop, delete or truncate.

## Asks with any setting

- Secrets, tokens, signing in, certificates and Hyperdrive connections;
- public access: tunnels, \`r2 bucket dev-url\`, domains, \`dev --remote\`,
  \`dev --tunnel\` and a development server that listens on the network;
- \`wrangler tail\`, which does not end on its own;
- \`bun x\` in a shell command, because Shield reviews what \`bun\` runs. Use
  \`bunx\` instead;
- \`npm exec wrangler\` with the Node pack installed, which reviews \`npm\` forms it
  does not name. Use \`npx\` instead;
- files outside the approved folders, protected files, another package
  registry, and commands this pack does not name.

Commands that delete, purge or restore resources stay refused.

If you also use Cloud Foundry, whose CLI is named \`cf\` too, see
[0.1.2](../0.1.2/README.md).

Regenerate with \`npm run build:pack -- cloudflare\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare/cloudflare-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
