// Supabase 0.3.0: allow local development, and let the settings it shares with
// AWS decide about changing a hosted project and reading its data.
//
// Each command-line Allow is an `options` rule, which outranks the plain review
// of the same command. The reviews and refusals stay as they are: a form that an
// Allow forbids falls back to them.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {contains, outsideValue, regex, rule, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('supabase', '0.2.2');
export const version = '0.3.0';
export const directory = packDirectory('supabase', version);
export const settings = {resource_changes: remoteSettings.resource_changes, data_reads: remoteSettings.data_reads};
export const askByDefault = ['resource_changes'];

const hosted = ['--linked', '--remote', '--project-ref'];
// Commands by group, with the options that keep the review they had.
const local = {
  init: ['--force'], start: [], stop: ['--no-backup', '--all'], status: [], services: [], whoami: [], completion: [],
  'db start': [], 'functions new': [], 'functions serve': [], 'test new': [], 'gen types': [], 'test db': hosted,
  'stack start': [], 'stack stop': ['--no-backup', '--all'], 'stack restart': [], 'stack status': [], 'stack list': [], 'stack outdated': [],
  // Reads the schema and metadata of a project.
  'db diff': [], 'db advisors': [], inspect: [], 'migration list': [], 'functions list': [], 'branches list': [], 'storage ls': [],
  'config diff': [], 'config validate': [],
};
const changes = {
  // 0.2.2 refuses `db push` with an explicit hosted target.
  'db push': [...hosted, '--include-roles'], 'db pull': [], 'migration up': [], 'config push': [],
  'functions deploy': ['--no-verify-jwt', '--prune'], 'branches create': [], 'branches update': [], 'branches unpause': [],
  'seed buckets': [], 'storage cp': [], 'storage mv': [], 'notebooks push': [],
};
const reads = {logs: [], 'stack logs': [], 'db dump': []};
const always = ['--profile', '--debug', '--create-ticket', '--db-url', '--network-id', '--dns-resolver'];

const mcpAccount = ['list_projects', 'get_project', 'list_organizations', 'get_organization', 'get_cost'].map(name => `mcp-${name}`);
const mcpChanges = ['apply_migration', 'deploy_edge_function', 'update_storage_config', 'create_branch', 'merge_branch', 'rebase_branch', 'create_notebook'].map(name => `mcp-${name}`);
const mcpReads = ['get_logs', 'query_logs', 'get_edge_function', 'get_notebook'].map(name => `mcp-${name}`);
export const changedRules = [...mcpAccount, ...mcpChanges, ...mcpReads, 'test-db-local'];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const addedCapabilities = ['requirements-v1', 'argument-paths-v1', 'access-paths-v1', 'location-v1'];
export const packFields = {codex_executable_prefixes: [['bunx'], ['npx'], ['supabase']]};
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

function build() {
  const rules = structuredClone(old.rules);
  const {executable, arguments: {leading}} = findEntry(old.rules, 'start').conditions;
  const values = [...leading.values, '--db-url', '--project-ref'];
  const routes = [
    {suffix: '', command: executable, words: [], leading},
    {suffix: '-runner', command: {one_of: ['npx', 'bunx']}, words: [regex('supabase(?:@[0-9A-Za-z.^~-]+)?')], leading: {flags: ['-y'], values: [], optional_values: ['--yes']}},
  ];
  const added = [];
  for (const {suffix, command, words, leading: before} of routes) {
    for (const [group, reason, setting] of [[local, 'Work on the local project, or read metadata.'],
      [changes, 'Change the selected Supabase project.', 'resource_changes'], [reads, 'Read logs or data.', 'data_reads']]) {
      for (const [name, forbid] of Object.entries(group)) {
        const prefix = [...words, ...name.split(' ')];
        added.push({id: `${name.replace(' ', '-')}-allowed${suffix}`, ...(setting ? {when: allows(setting)} : {}), decision: 'allow', reason,
          conditions: {domain: 'argv', executable: structuredClone(command), cwd: {within: {root: 'write'}},
            arguments: {kind: 'options', prefix, leading: before, values, optional_values: [...leading.optional_values, '--remote'],
              flags: ['--linked', ...forbid.filter(option => !hosted.includes(option))],
              operands: true, unknown_options: 'skip', forbid: [...always, ...forbid]}},
          ...wordCheck({words: writable, values: ['--workdir'], options: {'--workdir': writable}})});
      }
    }
    // The word check skips a value attached to an option.
    const named = Object.keys({...local, ...changes, ...reads}).map(name => name.split(' '));
    for (const [id, lead] of [['one-word', [{one_of: named.filter(parts => parts.length === 1).map(([word]) => word)}]],
      ...[...new Set(named.filter(parts => parts.length === 2).map(([word]) => word))]
        .map(word => [word, [word, {one_of: named.filter(parts => parts.length === 2 && parts[0] === word).map(parts => parts[1])}]])])
      added.push(rule(`${id}-review${suffix}`, command, contains([outsideValue, regex('--(?:db-)?pass[a-z]*(?:=.*)?'), '-p', '0.0.0.0'], [...words, ...lead]),
        {reason: 'Review a file outside the project or a password.'}));
  }

  // The file review outranks `db-push-hosted`, so the refusal is repeated in its form.
  for (const {suffix, command, words} of routes)
    added.push(rule(`db-push-hosted-target${suffix}`, command, contains([regex('--(?:linked|remote|project-ref|db-url)(?:=.*)?')], [...words, 'db', 'push']),
      {decision: 'deny', reason: findEntry(old.rules, 'db-push-hosted').reason}));

  // Other packs may allow a package runner, so review and refuse here too.
  const runner = routes[1];
  added.push(rule('supabase-runner', runner.command, {kind: 'prefix', leading: runner.leading, values: runner.words}, {reason: 'Review the Supabase command.'}));
  for (const {id, conditions, decision, reason} of old.rules.filter(entry => entry.conditions.domain === 'argv'
    && (entry.decision === 'deny' || ['version', 'help', 'help-short'].includes(entry.id)))) {
    let args = structuredClone(conditions.arguments);
    // `exact` takes only literal words.
    if (args.kind === 'exact') args = {kind: 'sequence', prefix: [...runner.words, ...args.values], rest: {kind: 'none'}};
    else if (args.leading) args.leading = runner.leading;
    if (args.kind === 'options') args.prefix.unshift(...runner.words);
    if (args.kind === 'prefix') args.values.unshift(...runner.words);
    added.push(rule(`${id}-runner`, runner.command, args, {decision, reason}));
  }

  for (const id of mcpAccount) Object.assign(findEntry(rules, id), {decision: 'allow', reason: 'Read account metadata.'});
  Object.assign(findEntry(rules, 'test-db-local'), {decision: 'allow', reason: 'Run the project’s database tests on the local database.'});
  for (const [ids, setting, reason] of [[mcpChanges, 'resource_changes', 'Change the configured Supabase project.'], [mcpReads, 'data_reads', 'Read logs or stored content.']]) {
    reviewWhen(rules, setting, ids);
    added.push(...ids.map(id => ({id: `${id}-allowed`, when: allows(setting), decision: 'allow', reason, conditions: structuredClone(findEntry(old.rules, id).conditions)})));
  }
  const deploy = structuredClone(findEntry(old.rules, 'mcp-deploy_edge_function').conditions);
  added.push({id: 'mcp-deploy-public-function', decision: 'ask', reason: 'Deploy a function that anyone can call.',
    conditions: {...deploy, fields: {'/verify_jwt': {exact: false}}}});
  return {rules: [...rules, ...added], addedRules: added.map(({id}) => id)};
}
const built = build();
export const {addedRules} = built;

export async function buildPack() {
  return structuredClone({...old, ...packFields, version, settings: {...old.settings, ...settings},
    capabilities: [...new Set([...old.capabilities, ...addedCapabilities])], rules: built.rules});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const command = addedRules.filter(id => !id.startsWith('mcp-'));
  index.commands[0].rule_ids.push(...command.filter(id => !id.endsWith('-runner')));
  index.commands.push(...['npx', 'bunx'].map(name => ({name, rule_ids: command.filter(id => id.endsWith('-runner'))})));
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/supabase ${version}

Requires Shield \`${old.engines.shield}\`. The MCP connection setup, the
\`read_only_sql\` and \`lint_db_url\` settings and the refusals are those of
[0.2.2](../0.2.2/README.md).

## Allowed by default

Local development runs in the approved write folders without asking, directly
or through \`npx\` and \`bunx\`: \`supabase init\`, \`start\`, \`stop\`, \`status\`,
\`functions serve\`, \`functions new\`, \`test db\`, \`gen types\`, \`db diff\` and
\`migration new\`. So does reading metadata of a hosted project, such as
\`migration list\`, \`functions list\`, \`storage ls\` and \`inspect\`, and the MCP
account tools. \`start\` and \`status\` print the keys of the local stack.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | \`db push\`, \`db pull\`, \`migration up\`, \`config push\`, \`functions deploy\`, creating and updating branches, \`seed buckets\`, \`storage cp\` and \`mv\`, \`notebooks push\`; the MCP tools \`apply_migration\`, \`deploy_edge_function\`, \`update_storage_config\`, \`create_branch\`, \`merge_branch\`, \`rebase_branch\` and \`create_notebook\` |
| \`data_reads\` | \`allow\` | \`logs\`, \`stack logs\` and \`db dump\`; the MCP tools \`get_logs\`, \`query_logs\`, \`get_edge_function\` and \`get_notebook\` |

With \`resource_changes: allow\`, \`db push\` and \`apply_migration\` can drop tables
when a migration says so. Shield does not read migrations. \`db push\` uses the
linked project, which can be production. Naming a hosted target with
\`--linked\`, \`--remote\` or \`--project-ref\` stays refused.

## Asks with any setting

- \`db query\` and the MCP tool \`execute_sql\`, except on a connection in
  \`read_only_sql\`;
- \`db reset\`, \`stop --no-backup\`, \`migration down\`, \`repair\` and \`squash\`;
- \`db lint\`, except on \`lint_db_url\`;
- \`functions deploy\` with \`--no-verify-jwt\` or \`--prune\`, and \`storage rm\`;
- creating projects and organizations, confirming costs, and running notebooks;
- \`branches get\` and \`gen keys\`, which show credentials;
- \`link\`, \`bootstrap\`, and other commands that replace project files;
- \`--db-url\`, passwords, \`--profile\` and \`--debug\`;
- files outside the approved folders, protected files, and unknown commands.

Regenerate with \`npm run build:pack -- supabase\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/supabase/supabase-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
