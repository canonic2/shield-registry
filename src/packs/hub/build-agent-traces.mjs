// Extend the one pending Hub candidate; this is a transform, not another
// version or standalone builder. Retain lint, attachment and older decisions.
export const traceTools = ['trace_list', 'trace_show'];
export const traceCommands = ['list', 'show', 'prune', 'help'];
export const traceRuleIds = ['mcp-trace_list', 'trace-inspect', 'trace-all-projects',
  'trace-prune-preview', 'trace-prune-apply', 'trace-help', 'trace-help-command'];
export const tracePreconditionId = 'cli-trace-project-paths';

const allow = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const ask = {loose: 'ask', recommended: 'ask', strict: 'ask'};
const executable = {one_of: ['hub', '/usr/bin/hub', '/usr/local/bin/hub', '/opt/homebrew/bin/hub',
  '~/.local/bin/hub', 'hub.exe']};
const leading = {flags: ['--json'], values: ['--project', '--config', '--agent-config'], interleaved: true};
const inspection = {one_of: ['list', 'show']};
const values = [...leading.values, '--since', '--before', '--project-id', '--workspace-id', '--task',
  '--model', '--skill', '--server', '--tool', '--outcome', '--tag', '--cursor', '--limit'];
const grammar = leaf => ({kind: 'options', leading, prefix: ['trace', leaf],
  flags: ['--json', '--span', '--all-projects', '--yes'], values, operands: true, unknown_options: 'skip'});
const prefix = leaf => ({kind: 'prefix', leading, values: ['trace', leaf]});
const options = (leaf, required) => ({...grammar(leaf), require_any: [required]});
const approvedPath = {within: {root: 'read'}, exclude: ['.shield', '.git', '.aws', '.ssh', '.env',
  '.mcp.json', '.codex', '.claude'].map(path => ({root: 'project', path}))};
const cli = (id, args, decision, reason) => ({id,
  conditions: {domain: 'argv', executable, arguments: args, cwd: {within: {root: 'write'}}}, decision, reason});

export function addTraceRules(pack) {
  pack.rules.splice(pack.rules.findIndex(rule => rule.id === 'mcp-report_list') + 1, 0, {
    id: 'mcp-trace_list', conditions: {domain: 'mcp', server: 'hub', tool: {one_of: traceTools}}, decision: allow,
    reason: 'Read retained agent traces in the selected project.',
  });
  pack.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of.push(...traceTools);
  pack.rules.splice(pack.rules.findIndex(rule => rule.id === 'report-remove-yes') + 1, 0,
    cli('trace-inspect', prefix(inspection), allow, 'Read retained agent traces in the selected project.'),
    cli('trace-all-projects', options(inspection, '--all-projects'), ask,
      'Read private trace records from all registered local projects.'),
    cli('trace-prune-preview', prefix('prune'), allow, 'Preview which inactive trace records Hub would remove.'),
    cli('trace-prune-apply', options('prune', '--yes'), {...allow, strict: 'ask'},
      'Permanently remove inactive trace records that exceed the configured retention age.'),
    cli('trace-help', {kind: 'options', leading, prefix: ['trace'], flags: ['--help', '-h'],
      values: leading.values, operands: true, unknown_options: 'skip', require_any: ['--help', '-h']},
    allow, 'Print built-in trace command help.'),
    cli('trace-help-command', prefix('help'), allow, 'Print built-in trace command help.'));
  const commands = {one_of: ['list', 'show', 'prune']};
  pack.preconditions.push({
    id: tracePreconditionId,
    conditions: {domain: 'argv', executable, arguments: prefix(commands)},
    // Only path-valued options need arity here. Let Hub reject a malformed
    // non-path filter instead of turning its syntax error into path approval.
    requires_any: [{argument_paths: {grammar: {...grammar(commands), values: leading.values},
      options: Object.fromEntries(leading.values.map(name => [name, {path: approvedPath}]))}}],
    on_unmet: {decision: 'ask', message: 'Select a project and configuration in approved read folders.'},
  });
  pack.mcp_integrations.hub.permissions = Object.fromEntries(
    Object.entries({...pack.mcp_integrations.hub.permissions, trace_list: 'allow', trace_show: 'allow'})
      .sort(([a], [b]) => (a < b ? -1 : 1)));
  return pack;
}
