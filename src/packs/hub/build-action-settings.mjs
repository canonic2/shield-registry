// Hub 0.3.0: let settings decide whether removing workspaces and changing
// public routes ask, and allow `hub -- COMMAND` like `hub process exec`.
//
// Over MCP, Hub confirms a removal itself unless `approvals` in
// .hub/config.yml turns that off, so `workspace_removal: ask` covers the MCP
// tools too and Shield can be the one that asks.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, allows, asks, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('hub', '0.2.2');
export const version = '0.3.0';
export const directory = packDirectory('hub', version);

export const settings = {
  workspace_removal: actionSetting('Let the agent remove Hub workspaces, with their checkout, branches and data, without Shield asking?',
    'Whether removing a workspace asks first, through hub workspace remove or the workspace_remove MCP tool. With ask, the workspace_data_reset MCP tool asks too. Hub has its own confirmation over MCP, set by approvals in .hub/config.yml. On the command line, discarding uncommitted files and resetting data ask with either value.'),
  public_routes: actionSetting('Let the agent create and change public proxy endpoints and routes without asking?',
    'Whether creating, renaming, pausing, resuming or updating hosted proxy endpoints and routes asks first. Deleting them, signing in on the command line, connecting a workspace, and using another controller ask with either value.'),
};

const routeTools = ['proxy_endpoint_create', 'proxy_endpoint_rename', 'proxy_endpoint_pause', 'proxy_endpoint_resume', 'proxy_route_create'];
const isCreateCommand = id => /^create-command(?:-leading-\d+)?$/.test(id);
const isSeparator = id => /^separator(?:-(?:empty|leading-\d+(?:-empty)?))?$/.test(id);

export const changedRules = ['workspace-remove-confirm', 'workspace-remove-forget', 'proxy-endpoint-create', 'proxy-route-create',
  'mcp-proxy_logout', 'mcp-proxy_route_update', 'mcp-proxy_projects-controller', 'mcp-proxy_projects-controller-ca',
  'separator', 'separator-empty', ...Array.from({length: 10}, (_, index) => [`separator-leading-${index + 1}`, `separator-leading-${index + 1}-empty`]).flat()];
export const removedRules = ['create-command', ...Array.from({length: 26}, (_, index) => `create-command-leading-${index + 1}`)];
const cliRules = ['proxy-endpoint-change', 'proxy-route-change', 'separator-workspace-short', 'separator-workspace', 'separator-workspace-attached'];
export const addedRules = [...cliRules, 'mcp-public-routes', 'mcp-public-routes-review'];
export const changedGates = [];
export const addedGates = ['mcp-workspace-removal-review'];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  Object.assign(pack.settings, settings);
  // `workspace create` is allowed, with or without a command after `--`.
  pack.rules = pack.rules.filter(({id}) => !isCreateCommand(id));
  const {rules} = pack;

  reviewWhen(rules, 'workspace_removal', ['workspace-remove-confirm', 'workspace-remove-forget']);
  pack.preconditions.push({
    id: 'mcp-workspace-removal-review', when: asks('workspace_removal'),
    conditions: {domain: 'mcp', server: 'hub', tool: {one_of: ['workspace_remove', 'workspace_data_reset']}},
    requires_any: [{fields: {'/dry_run': {exact: true}}}],
    on_unmet: {decision: 'ask', message: 'Delete the checkout, branches or data of a workspace. Use workspace_remove_preview to inspect a removal first.'},
  });

  // `proxy endpoint` and `proxy route` keep their own Ask, which covers
  // deletion, unlisted options and other controllers.
  reviewWhen(rules, 'public_routes', ['proxy-endpoint-create', 'proxy-route-create', 'mcp-proxy_route_update']);
  const {domain, executable, arguments: {leading}} = findEntry(rules, 'proxy-endpoint').conditions;
  const controller = {name: '--controller', match: {one_of: ['https://app.canonic.sh', 'https://app.canonic.sh/']}, repeat: 'forbid'};
  const change = (id, group, commands, flags, values) => ({
    id, when: allows('public_routes'), decision: 'allow', reason: 'Create or change a public endpoint or route on the default Canonic controller.',
    conditions: {domain, executable, arguments: {kind: 'options', leading: {...leading, values: [...leading.values, '--remote-project']},
      prefix: ['proxy', group, {one_of: commands}], flags: ['--json', ...flags],
      values: [...leading.values, '--remote-project', '--revision', '--request-id', '--method', '--path', ...values, controller], operands: true}},
  });
  const routes = [change('proxy-endpoint-change', 'endpoint', ['create', 'rename', 'pause', 'resume'], [], ['--name']),
    change('proxy-route-change', 'route', ['create', 'update'], ['--unassign'], ['--connector', '--service', '--enabled'])];

  const logout = findEntry(rules, 'mcp-proxy_logout').conditions.tool;
  logout.one_of = logout.one_of.filter(tool => !routeTools.includes(tool));
  for (const id of ['mcp-proxy_projects-controller', 'mcp-proxy_projects-controller-ca'])
    findEntry(rules, id).conditions.tool.one_of.push(...routeTools, 'proxy_route_update');
  const tools = one_of => ({domain: 'mcp', server: 'hub', tool: {one_of}});
  const reason = 'Create or change a public endpoint or route.';

  // Hub runs the words after `--` as `hub process exec` does, which is allowed.
  for (const rule of rules.filter(({id}) => isSeparator(id))) {
    rule.decision = 'allow';
    if (rule.conditions.arguments.kind === 'risk_tokens')
      rule.conditions.arguments = {kind: 'prefix', values: rule.conditions.arguments.prefix};
  }
  const separator = findEntry(rules, 'separator');
  const word = {not: {exact: ''}};
  const workspaces = [['separator-workspace-short', ['-w', word, '--']], ['separator-workspace', ['--workspace', word, '--']],
    ['separator-workspace-attached', [{prefix: '--workspace='}, '--']]]
    .map(([id, values]) => ({...separator, id, conditions: {...separator.conditions, arguments: {kind: 'prefix', values}}}));

  rules.push(...routes, ...workspaces,
    {id: 'mcp-public-routes', when: allows('public_routes'), decision: 'allow', conditions: tools([...routeTools, 'proxy_route_update']), reason},
    {id: 'mcp-public-routes-review', when: asks('public_routes'), decision: 'ask', conditions: tools(routeTools), reason});
  return pack;
}

/** The command index with the new CLI rules and without the removed ones. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands)
    command.rule_ids = [...command.rule_ids.filter(id => !isCreateCommand(id)), ...cliRules];
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# canonic/hub ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Two new settings decide whether common Hub actions ask. Each is \`allow\` by
default; choose \`ask\` to review every request.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`workspace_removal\` | \`hub workspace remove\` with \`--confirm\` or \`--forget\`, and the \`workspace_remove\` MCP tool. With \`ask\`, also the \`workspace_data_reset\` MCP tool | \`--discard-changes\` and \`hub workspace data-reset --confirm\` on the command line |
| \`public_routes\` | Creating, renaming, pausing, resuming and updating proxy endpoints and routes, from the CLI and over MCP | Deleting them, connecting and revoking, and any controller other than Canonic's |

Removing a workspace deletes its checkout, merged branches and data unless you
keep them. Reviews and previews never ask.

Over MCP, Hub also asks for its own confirmation before it deletes anything. To
let Shield be the only one that asks, set \`workspace_removal: ask\` here and turn
Hub's confirmation off in \`.hub/config.yml\`:

\`\`\`yaml
approvals:
  workspace_remove: allow
  workspace_data_reset: allow
\`\`\`

With both at \`allow\`, the MCP tools delete without any prompt, including
uncommitted files with \`discard_changes\`.

\`hub -- COMMAND\`, with an optional \`--project\` or \`-w\`, and
\`hub workspace create NAME -- COMMAND\` no longer ask. They run a program the way
\`hub process exec\` does, which was already allowed.

${executablePrefixGuide(['hub', 'hub.exe'])}

Everything else carries forward from [0.2.2](../0.2.2/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
