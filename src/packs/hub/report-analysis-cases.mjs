// Independent expected decisions for the report analysis commands Hub 0.90.0
// added: what they read and write follows the approved folders, and everything
// else about them is Allow.
const id = '0123456789abcdef0123456789abcdef';
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};

const commands = [
  ['summary', ['report', 'summary'], 'allow'],
  ['summary-options', ['report', 'summary', '--last', '30d', '--group-by', 'agent,skill', '--sort', 'non_cache_read',
    '--top', '3', '--limit', '8', '--agent', 'codex', '--json'], 'allow'],
  ['summary-outside', ['report', 'summary', '--project', '/outside/acme'], 'ask'],
  ['compare-by', ['report', 'compare', '--by', 'agent', 'claude', 'codex', '--breakdown', 'skill'], 'allow'],
  ['compare-windows', ['report', 'compare', '--baseline-before', '2026-12-01', '--candidate-since', '2026-12-01'], 'allow'],
  ['compare-outside', ['--project=/outside/acme', 'report', 'compare', '--window', '7d'], 'ask'],
  ['benchmark', ['report', 'benchmark', '--last', '7d', '--check'], 'allow'],
  // A time window, not a file: `--baseline-since` must not be read as `--baseline`.
  ['benchmark-window', ['report', 'benchmark', '--since', '2026-12-01', '--baseline-before', '2026-12-01'], 'allow'],
  ['benchmark-baseline', ['report', 'benchmark', '--baseline', 'bench/baseline.json',
    '--max-token-regression-pct', '15', '--check'], 'allow'],
  ['benchmark-baseline-outside', ['report', 'benchmark', '--baseline', '/outside/baseline.json'], 'ask'],
  ['benchmark-baseline-protected', ['report', 'benchmark', '--baseline=.env'], 'ask'],
  ['benchmark-save', ['report', 'benchmark', '--last', '30d', '--save-baseline', 'bench/baseline.json'], 'allow'],
  ['benchmark-save-outside', ['report', 'benchmark', '--save-baseline', '/outside/baseline.json'], 'ask'],
  ['benchmark-save-outside-equals', ['report', 'benchmark', '--save-baseline=../baseline.json'], 'ask'],
  ['benchmark-save-protected', ['report', 'benchmark', '--save-baseline', '.claude/settings.json'], 'ask'],
  ['benchmark-both-one-outside', ['report', 'benchmark', '--baseline', 'bench/a.json',
    '--save-baseline', '/outside/b.json'], 'ask'],
  ['export-stdout', ['report', 'export', '--last', '30d', '--format', 'markdown'], 'allow'],
  ['export-output', ['report', 'export', '--agent', 'claude', '--format', 'jsonl', '--output', 'runs.jsonl'], 'allow'],
  ['export-output-short', ['report', 'export', '-o', 'runs.csv'], 'allow'],
  ['export-output-outside', ['report', 'export', '--output', '/outside/runs.csv'], 'ask'],
  ['export-output-outside-equals', ['report', 'export', '--output=/outside/runs.csv', '--json'], 'ask'],
  ['export-output-outside-short', ['report', 'export', '-o', '/outside/runs.csv'], 'ask'],
  ['export-output-outside-attached', ['report', 'export', '-o/outside/runs.csv'], 'ask'],
  ['export-output-git', ['report', 'export', '--output', '.git/config'], 'ask'],
  ['export-output-shield', ['report', 'export', '-o', '.shield/config.yml'], 'ask'],
  ['export-outside-project', ['report', 'export', '--project', '/outside/acme', '--output', 'runs.csv'], 'ask'],
  // Hub rejects these itself; nothing is read or written.
  ['export-operand', ['report', 'export', id], 'allow'],
  ['summary-malformed', ['report', 'summary', '--limit'], 'allow'],
  // Neighbors keep their decisions.
  ['list', ['report', 'list', '--agent', 'codex'], 'allow'],
  ['delete-confirmed', ['report', 'delete', id, '--yes'], 'allow'],
  ['unlisted-command', ['report', 'publish'], 'ask'],
  // Hub 0.90.0's `--keep record` deletes less than the default.
  ['workspace-keep-record', ['workspace', 'remove', '-w', 'acme', '--keep', 'record'], 'allow'],
  ['workspace-keep-record-confirmed', ['workspace', 'remove', '-w', 'acme', '--keep', 'record', '--confirm', 'digest'], 'ask'],
];
const tools = [
  ['report_summary', 'all', {}, 'allow'],
  ['report_summary', 'options', {since: 1760000000, group_by: ['agent', 'skill'], sort: 'total_tokens', top: 3}, 'allow'],
  ['report_compare', 'by', {by: ['agent', 'claude', 'codex']}, 'allow'],
  ['report_benchmark', 'limits', {max_token_regression_pct: 15}, 'allow'],
  ['report_benchmark', 'server-project', {project: '.'}, 'allow'],
  ['report_summary', 'outside', {project: '/outside/acme'}, 'ask'],
  ['report_compare', 'outside', {project: '/outside/acme'}, 'ask'],
  ['report_benchmark', 'outside', {project: '/outside/acme'}, 'ask'],
  ['report_summary', 'relative', {project: '../acme'}, 'ask'],
  // Export and deletion have no MCP tool.
  ['report_export', 'unlisted', {}, 'ask'],
  ['workspace_remove', 'keep-record', {workspace: 'acme', keep: ['record']}, 'allow'],
];

export const reportAnalysisCases = {
  schema_version: 2,
  cases: [
    ...commands.map(([name, args, expected]) => ({name: `cli-report-analysis-${name}`, argv: ['hub', ...args], expected})),
    ...tools.map(([tool, name, args, expected]) => ({name: `mcp-${tool}-analysis-${name}`,
      mcp: {hub: connection}, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}}, expected})),
  ],
};
