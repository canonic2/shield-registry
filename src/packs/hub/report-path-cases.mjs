// Independent expected decisions for which project `hub report` and the report
// MCP tools may read or clean up.
const id = '0123456789abcdef0123456789abcdef';
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};
const unlisted = {loose: 'allow', recommended: 'ask', strict: 'ask'};
const removal = {loose: 'allow', recommended: 'allow', strict: 'ask'};

const commands = [
  ['list', ['report', 'list'], 'allow'],
  ['list-filters', ['report', 'list', '--since', '1760000000', '--before', '1770000000', '--task', id,
    '--category', 'review', '--role', 'reviewer', '--skill', 'docs', '--agent', 'codex', '--model', 'acme-1',
    '--outcome', 'completed', '--coverage', 'partial', '--json'], 'allow'],
  ['list-agent-equals', ['report', 'list', '--agent=claude'], 'allow'],
  ['list-agent-outside', ['report', 'list', '--agent', 'claude', '--project', '/outside/acme'], 'ask'],
  ['list-page', ['report', 'list', '--limit', '10', '--cursor', 'bmV4dA'], 'allow'],
  ['show', ['report', 'show', id], 'allow'],
  ['show-selected-project', ['--project', '.', 'report', 'show', id, '--json'], 'allow'],
  ['list-relative-config', ['report', 'list', '--config', 'hub.yml', '--agent-config=.hub/config.yml'], 'allow'],
  ['malformed-limit', ['report', 'list', '--limit'], 'allow'],
  ['list-outside', ['report', 'list', '--project', '/outside/acme'], 'ask'],
  ['list-outside-equals', ['report', 'list', '--project=/outside/acme', '--json'], 'ask'],
  ['list-outside-leading', ['--project', '/outside/acme', 'report', 'list'], 'ask'],
  ['list-outside-interleaved', ['report', '--project', '/outside/acme', 'list'], 'ask'],
  ['list-parent', ['report', 'list', '--project', '../acme'], 'ask'],
  ['show-outside', ['report', 'show', id, '--project', '/outside/acme'], 'ask'],
  ['show-outside-config', ['report', 'show', id, '--config', '/outside/hub.yml'], 'ask'],
  ['list-protected-config', ['report', 'list', '--config', '.env'], 'ask'],
  ['list-protected-agent-config', ['report', 'list', '--agent-config', '.claude/settings.json'], 'ask'],
  ['delete-preview', ['report', 'delete', id], 'allow'],
  ['delete-confirmed', ['report', 'delete', id, '--yes'], removal],
  ['prune-preview', ['report', 'prune'], 'allow'],
  ['prune-confirmed', ['report', 'prune', '--yes', '--json'], removal],
  ['delete-preview-outside', ['report', 'delete', id, '--project', '/outside/acme'], 'ask'],
  ['delete-confirmed-outside', ['report', 'delete', id, '--yes', '--project', '/outside/acme'], 'ask'],
  ['prune-confirmed-outside', ['--project=/outside/acme', 'report', 'prune', '--yes'], 'ask'],
  ['unsupported-command', ['report', 'export', id], unlisted],
  ['neighbor', ['reports', 'list'], unlisted],
];
const tools = [
  ['report_list', 'all', {}, 'allow'],
  ['report_list', 'filters', {since: 1760000000, before: 1770000000, task: id, category: 'review', role: 'reviewer',
    skill: 'docs', agent: 'codex', model: 'acme-1', outcome: 'completed', coverage: 'partial'}, 'allow'],
  ['report_list', 'page', {limit: 10, cursor: 'bmV4dA'}, 'allow'],
  ['report_list', 'server-project', {project: '.'}, 'allow'],
  ['report_show', 'id', {id}, 'allow'],
  ['report_list', 'malformed', {limit: 'ten'}, 'allow'],
  ['report_list', 'outside', {project: '/outside/acme'}, 'ask'],
  ['report_show', 'outside', {id, project: '/outside/acme'}, 'ask'],
  // Hub resolves a relative path from its own folder, which Shield can't see.
  ['report_list', 'relative', {project: '../acme'}, 'ask'],
  // Hub's MCP server has no deletion tool.
  ['report_delete', 'unlisted', {id}, unlisted],
];

const expand = (commandRows, toolRows) => ({schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile => {
  const decide = expected => typeof expected === 'string' ? expected : expected[profile];
  return [
    ...commandRows.map(([name, args, expected]) => ({name: `cli-report-path-${name}-${profile}`, profile,
      argv: ['hub', ...args], expected: decide(expected)})),
    ...toolRows.map(([tool, name, args, expected]) => ({name: `mcp-${tool}-path-${name}-${profile}`, profile,
      mcp: {hub: connection}, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}},
      expected: decide(expected)})),
  ];
})});

export const reportPathCases = expand(commands, tools);

// Absolute paths in a project that exists, so these run in a test-owned folder.
export const projectCases = root => expand([
  ['absolute-project', ['report', 'list', '--project', root], 'allow'],
  ['absolute-subfolder', ['report', 'show', id, '--project', `${root}/app`], 'allow'],
  ['absolute-delete', ['report', 'delete', id, '--yes', '--project', root], removal],
  ['absolute-protected', ['report', 'list', '--project', `${root}/.git`], 'ask'],
  ['link-outside', ['report', 'list', '--project', 'elsewhere'], 'ask'],
], [
  ['report_list', 'absolute-project', {project: root}, 'allow'],
  ['report_show', 'absolute-subfolder', {id, project: `${root}/app`}, 'allow'],
  ['report_list', 'absolute-protected', {project: `${root}/.git`}, 'ask'],
  ['report_list', 'link-outside', {project: `${root}/elsewhere`}, 'ask'],
]);
