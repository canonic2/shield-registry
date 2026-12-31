// Independent expected decisions for Shield 0.92.0–0.97.0 CLI and MCP coverage,
// pgrep selector/name listings (#180), sed a/i/c text commands (#186), and
// printenv non-secret lookups (#188) in Baseline 0.21.32.
import {bothForms, shell} from '../shared/allow-by-default.mjs';
const shieldMcp = (agent, tool, args = {}) => ({
  mcp: {
    'shield-tools': {
      transport: {
        type: 'stdio',
        command: 'shield',
        args: ['mcp', 'serve', '--project', '.', '--agent', agent],
        env: {},
      },
      agents: {codex: 'shield-tools'},
    },
  },
  input: {kind: 'mcp', server: 'shield-tools', tool, arguments: args, original_input: {}},
});

const cliRows = [
  // Shield 0.97.0: `shield update` and `shield update --check` stay denied
  // (Shield's built-in operator-cli guard refuses both).
  ['update-install', ['shield', 'update'], 'deny'],
  ['update-install-json', ['shield', 'update', '--json'], 'deny'],
  ['update-check', ['shield', 'update', '--check'], 'deny'],
  ['update-check-json', ['shield', 'update', '--check', '--json'], 'deny'],
  ['update-usr-local', ['/usr/local/bin/shield', 'update'], 'deny'],
  ['update-windows', ['shield.exe', 'update', '--check'], 'deny'],
  // Shield 0.91.0–0.96.0 read-only CLI flags and batch forms stay allowed.
  ['policy-evaluate-details', ['shield', 'policy', 'evaluate', 'request.json', '--details'], 'allow'],
  ['policy-compare-details', ['shield', 'policy', 'compare', '--after', 'proposal:acme', '--details'], 'allow'],
  ['rule-list-scope-query', ['shield', 'rule', 'list', '--scope', 'custom', '--query', 'git'], 'allow'],
  ['history-list-session-id', ['shield', 'history', 'list', '--session-id', 'session-acme', '--details'], 'allow'],
  ['mcp-setup-pending-dry-run', ['shield', 'mcp', 'setup', '--pending', 'review', '--dry-run'], 'allow'],
  // Mutating 0.89–0.96 CLI forms stay denied.
  ['pack-add-defaults', ['shield', 'pack', 'add', 'main/git', '--defaults'], 'deny'],
  ['mcp-setup-pending-cancel', ['shield', 'mcp', 'setup', '--pending', 'cancel'], 'deny'],
];

const mcpRows = [
  // Copilot CLI now matches `--agent copilot-cli` (alongside retained `copilot`).
  ['copilot-cli-status', shieldMcp('copilot-cli', 'status'), 'allow'],
  ['copilot-cli-policy-propose', shieldMcp('copilot-cli', 'policy_propose', {summary: 'test'}), 'allow'],
  ['copilot-cli-policy-apply', shieldMcp('copilot-cli', 'policy_apply', {proposal_id: 'p1'}), 'ask'],
  // MCP-only Agent Kit surfaces match `--agent <id>`.
  ['cursor-status', shieldMcp('cursor', 'status'), 'allow'],
  ['cursor-policy-apply', shieldMcp('cursor', 'policy_apply', {proposal_id: 'p1'}), 'ask'],
  ['copilot-vscode-status', shieldMcp('copilot-vscode', 'status'), 'allow'],
  ['windsurf-status', shieldMcp('windsurf', 'status'), 'allow'],
  ['goose-status', shieldMcp('goose', 'status'), 'allow'],
  // Retired `protection_set` (removed in Shield 0.88.0) still asks as unlisted.
  ['retired-protection-set-unlisted', shieldMcp('copilot-cli', 'protection_set', {enabled: false}), 'ask'],
];

const pgrepRows = bothForms([
  ['parent-only', 'pgrep -P 3080', 'allow'],
  ['parent-list', 'pgrep -P 3080 -l', 'allow'],
  ['parent-list-cluster', 'pgrep -lP 3080', 'allow'],
  ['parent-long', 'pgrep --parent 3080', 'allow'],
  ['user-only', 'pgrep -u gabriel', 'allow'],
  ['user-list', 'pgrep -u gabriel -l', 'allow'],
  ['group-list', 'pgrep -g 100 -l', 'allow'],
  ['terminal-only', 'pgrep -t ttys001', 'allow'],
  ['session-only', 'pgrep -s 100', 'allow'],
  ['name-list', 'pgrep -l cargo', 'allow'],
  ['name-list-ignore-case', 'pgrep -il cargo', 'allow'],
  ['parent-list-pattern', 'pgrep -P 3080 -l cargo', 'allow'],
  ['full-list-denied', 'pgrep -fl cargo', 'deny'],
  ['parent-full-list', 'pgrep -P 3080 -fl', 'ask'],
  ['arguments-list', 'pgrep -a cargo', 'ask'],
  ['bare-list', 'pgrep -l', 'ask'],
]);

const sedTextRows = [
  ['append-expr', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo', 'README.md'], 'allow'],
  ['append-expr-trailing-nl', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\n', 'README.md'], 'allow'],
  ['append-script', ['sed', '-i', '', '/^one$/a\\\ntwo', 'README.md'], 'allow'],
  ['append-multiline', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\\\nthree', 'README.md'], 'allow'],
  ['append-then-sub', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\ns/old/new/', 'README.md'], 'allow'],
  ['append-multi-e', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo', '-e', 's/old/new/', 'README.md'], 'allow'],
  ['insert-expr', ['sed', '-i', '', '-e', '1i\\\nheader', 'README.md'], 'allow'],
  ['change-expr', ['sed', '-i', '', '-e', '/^old$/c\\\nnew', 'README.md'], 'allow'],
  ['append-stdin', ['sed', '/^one$/a\\\ntwo'], 'allow'],
  ['append-stdin-expr', ['sed', '-e', '/^one$/a\\\ntwo'], 'allow'],
  ['append-read-file', ['sed', '/^one$/a\\\ntwo', 'README.md'], 'allow'],
  ['append-outside-file', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo', '/outside/file.txt'], 'deny'],
  ['append-protected-file', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo', '.git/config'], 'deny'],
  // Commands after the first unescaped newline must still be checked.
  ['append-then-write', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\nw /outside/out', 'README.md'], 'ask'],
  ['append-escaped-bs-then-write', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\\\\\nw /outside/out', 'README.md'], 'ask'],
  ['append-then-read', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\nr .aws/credentials', 'README.md'], 'ask'],
  ['append-then-exec', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\ne id', 'README.md'], 'ask'],
  ['append-then-sub-write', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\ns/a/b/w /outside/out', 'README.md'], 'ask'],
  ['append-then-sub-exec', ['sed', '-i', '', '-e', '/^one$/a\\\ntwo\ns/a/b/e', 'README.md'], 'ask'],
];

const printenvRows = bothForms([
  ['cargo-target-dir', 'printenv CARGO_TARGET_DIR', 'allow'],
  ['path', 'printenv PATH', 'allow'],
  ['multiple-safe', 'printenv HOME PWD TMPDIR CI NODE_ENV CARGO_HOME RUSTUP_HOME GOPATH JAVA_HOME VIRTUAL_ENV', 'allow'],
  ['null-flag', 'printenv -0 CARGO_TARGET_DIR', 'allow'],
  ['bare', 'printenv', 'deny'],
  ['bare-null', 'printenv -0', 'deny'],
  ['aws-secret', 'printenv AWS_SECRET_ACCESS_KEY', 'deny'],
  ['github-token', 'printenv GITHUB_TOKEN', 'deny'],
  ['db-password', 'printenv DB_PASSWORD', 'deny'],
  ['api-key', 'printenv OPENAI_API_KEY', 'deny'],
  ['mixed-safe-and-secret', 'printenv PATH GITHUB_TOKEN', 'deny'],
  ['unclassified', 'printenv ACME_CUSTOM_FLAG', 'ask'],
  ['mixed-safe-and-unclassified', 'printenv PATH ACME_CUSTOM_FLAG', 'ask'],
]);

export const shield097Cases = {
  schema_version: 2,
  cases: [
    ...cliRows.map(([name, argv, expected]) => ({name: `shield097-cli-${name}`, argv, expected})),
    ...mcpRows.map(([name, req, expected]) => ({name: `shield097-mcp-${name}`, ...req, expected})),
    ...pgrepRows.map(([name, req, expected]) => ({name: `pgrep-selector-${name}`, ...req, expected})),
    ...sedTextRows.map(([name, argv, expected]) => ({name: `sed-text-${name}`, argv, expected})),
    {name: 'sed-text-append-shell', ...shell("sed -i '' -e '/^one$/a\\\ntwo' README.md"), expected: 'allow'},
    {name: 'sed-text-append-write-shell', ...shell("sed -i '' -e '/^one$/a\\\ntwo\nw /outside/out' README.md"), expected: 'ask'},
    ...printenvRows.map(([name, req, expected]) => ({name: `printenv-${name}`, ...req, expected})),
  ],
};
