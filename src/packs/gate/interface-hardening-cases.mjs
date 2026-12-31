// Independent expected decisions for Gate 0.4.2 hardening against Gate 0.47.0:
// - Hidden `gate guard`, `gate mcp __worker`, `gate mcp __publish-installation` ask.
// - `gate branch -d --force` and `gate branch --delete` enforce remote deletion
//   and protected-branch checks.
// - `gate setup --agent hub` asks on `--scope user` or `--remove` (CLI & MCP).
// - `gate cherry-pick` CLI rules (`--continue`, `--abort`, `--help`, `-h`).
// - Input-file checks reject `.env` and `.mcp.json` (CLI & MCP).
import {settingCases} from '../shared/action-settings.mjs';

const binding = {
  gate: {
    transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'},
    agents: {codex: 'gate'},
    packs: {'canonic/gate': 'gate'},
  },
};
const mcp = (tool, args) => ({
  mcp: binding,
  input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}},
});

export const interfaceHardeningCases = settingCases('hardening', ['remote_branch_deletion'], {
  follows: [
    ['branch-delete-long-remote-feature', {argv: ['gate', 'branch', '--delete', '--remote', 'origin', 'feat/a']}, 'remote_branch_deletion'],
    ['branch-delete-short-force-remote-feature', {argv: ['gate', 'branch', '-d', '--force', '--remote', 'origin', 'feat/a']}, 'remote_branch_deletion'],
    ['branch-delete-long-force-remote-feature', {argv: ['gate', 'branch', '--delete', '-f', '--remote', 'origin', 'feat/a']}, 'remote_branch_deletion'],
  ],
  always: [
    // Hidden internal commands must not fall through to unlisted Allow.
    ['guard-rebase-todo', {argv: ['gate', 'guard', 'public', 'rebase-todo', '--', '/tmp/todo']}, 'ask'],
    ['guard-pre-commit', {argv: ['gate', 'guard', 'public', 'pre-commit']}, 'ask'],
    ['guard-help', {argv: ['gate', 'guard', '--help']}, 'allow'],
    ['guard-help-short', {argv: ['gate', 'guard', '-h']}, 'allow'],
    ['mcp-worker', {argv: ['gate', 'mcp', '__worker', '/tmp/bootstrap.json']}, 'ask'],
    ['mcp-worker-help', {argv: ['gate', 'mcp', '__worker', '--help']}, 'allow'],
    ['mcp-publish-installation', {argv: ['gate', 'mcp', '__publish-installation']}, 'ask'],
    ['mcp-publish-installation-help', {argv: ['gate', 'mcp', '__publish-installation', '-h']}, 'allow'],
    // Forced remote deletion of main/master via -d/--delete + -f/--force always asks.
    ['branch-d-force-remote-main', {argv: ['gate', 'branch', '-d', '--force', '--remote', 'origin', 'main']}, 'ask'],
    ['branch-d-f-remote-master', {argv: ['gate', 'branch', '-d', '-f', '--remote', 'origin', 'master']}, 'ask'],
    ['branch-delete-force-remote-main', {argv: ['gate', 'branch', '--delete', '--force', '--remote', 'origin', 'main']}, 'ask'],
    ['branch-delete-f-remote-refs-main', {argv: ['gate', 'branch', '--delete', '-f', '--remote', 'origin', 'refs/heads/main']}, 'ask'],
    ['branch-delete-dry-run-main', {argv: ['gate', 'branch', '--delete', '--force', '--dry-run', '--remote', 'origin', 'main']}, 'allow'],
    ['branch-delete-local', {argv: ['gate', 'branch', '--delete', 'feat/a']}, 'allow'],
    // Setup --agent hub asks on --scope user or --remove (CLI & MCP).
    ['setup-hub-project', {argv: ['gate', 'setup', '--agent', 'hub', '--scope', 'project']}, 'allow'],
    ['setup-hub-user-scope', {argv: ['gate', 'setup', '--agent', 'hub', '--scope', 'user']}, 'ask'],
    ['setup-hub-remove', {argv: ['gate', 'setup', '--agent', 'hub', '--remove']}, 'ask'],
    ['setup-hub-user-dry-run', {argv: ['gate', 'setup', '--agent', 'hub', '--scope', 'user', '--dry-run']}, 'allow'],
    ['mcp-setup-hub-project', mcp('setup', {agents: ['hub'], scope: 'project'}), 'allow'],
    ['mcp-setup-hub-user-scope', mcp('setup', {agents: ['hub'], scope: 'user'}), 'ask'],
    ['mcp-setup-hub-remove', mcp('setup', {agents: ['hub'], remove: true}), 'ask'],
    // Leading -C outside approved roots asks on mutating commands and rm --cached.
    ['commit-leading-c-outside', {argv: ['gate', '-C', '/outside/other', 'commit', '-m', 'test']}, 'ask'],
    ['rm-cached-project-outside', {argv: ['gate', '--project', '/outside/other', 'rm', '--cached', 'README.md']}, 'ask'],
    ['rm-cached-leading-c-outside', {argv: ['gate', '-C', '/outside/other', 'rm', '--cached', 'README.md']}, 'ask'],
    ['rm-cached-in-project', {argv: ['gate', '-C', '.', 'rm', '--cached', 'README.md']}, 'allow'],
    // Explicit cherry-pick CLI coverage.
    ['cherry-pick-continue', {argv: ['gate', 'cherry-pick', '-r', 'public', '--continue']}, 'allow'],
    ['cherry-pick-abort', {argv: ['gate', 'cherry-pick', '-r', 'public', '--abort']}, 'allow'],
    ['cherry-pick-help', {argv: ['gate', 'cherry-pick', '--help']}, 'allow'],
    ['cherry-pick-help-short', {argv: ['gate', 'cherry-pick', '-h']}, 'allow'],
    ['cherry-pick-outside-project', {argv: ['gate', '-C', '/outside/other', 'cherry-pick', '--continue']}, 'ask'],
    // Input files exclude .env and .mcp.json (CLI & MCP).
    ['commit-file-env', {argv: ['gate', 'commit', '-r', 'public', '-F', '.env']}, 'ask'],
    ['commit-file-mcp-json', {argv: ['gate', 'commit', '-r', 'public', '--file', '.mcp.json']}, 'ask'],
    ['add-pathspec-env', {argv: ['gate', 'add', '-r', 'public', '--pathspec-from-file', '.env']}, 'ask'],
    ['apply-patch-env', {argv: ['gate', 'apply', '-r', 'public', '--cached', '.env']}, 'ask'],
    ['mcp-commit-file-env', mcp('commit', {repo: 'public', file: '.env'}), 'ask'],
    ['mcp-commit-preview-file-mcp-json', mcp('commit_preview', {repo: 'public', file: '.mcp.json'}), 'ask'],
    ['mcp-apply-patch-env', mcp('apply', {repo: 'public', patch: '.env'}), 'ask'],
    ['mcp-apply-preview-patch-mcp-json', mcp('apply_preview', {repo: 'public', patch: '.mcp.json'}), 'ask'],
    // Mutating MCP tools outside approved write roots.
    ['mcp-cherry-pick-outside', mcp('cherry_pick', {repo: 'public', project: '/outside/other', continue: true}), 'ask'],
    ['mcp-branch-ff-outside', mcp('branch_fast_forward', {repo: 'public', branch: 'feat', project: '/outside/other'}), 'ask'],
    ['mcp-setup-outside', mcp('setup', {no_agents: true, project: '/outside/other'}), 'ask'],
  ],
});
