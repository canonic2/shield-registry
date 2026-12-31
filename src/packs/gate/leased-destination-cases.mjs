import {settingCases} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';

const oid = '0123456789abcdef0123456789abcdef01234567';
const branch = 'feature/update-counts';
const binding = {
  gate: {
    transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'},
    agents: {claude: 'gate', codex: 'gate'},
    packs: {'canonic/gate': 'gate'},
  },
};

const mcp = fields => ({
  mcp: binding,
  input: {
    kind: 'mcp',
    server: 'gate',
    tool: 'push',
    arguments: {repo: 'acme', force_with_lease: oid, ...fields},
    original_input: {},
  },
});
export const push = fields => mcp({remote: 'origin', ...fields});
export const cli = (...args) => ({argv: ['gate', 'push', '-r', 'acme', ...args, '--force-with-lease', oid]});

export const cases = settingCases('lease-target', ['force_pushes', 'remote_changes', 'remote_branch_deletion'], {
  follows: [
    ['mcp-current', push({destination_branch: branch}), 'force_pushes'],
    ['mcp-head', push({branch: 'HEAD', destination_branch: 'refs/heads/review'}), 'force_pushes'],
    ['mcp-from-main', push({branch: 'main', destination_branch: branch}), 'force_pushes'],
    ['mcp-branch-only', push({branch}), 'force_pushes'],
    ['cli-current', cli('origin', '--destination', branch), 'force_pushes'],
    ['cli-head', cli('origin', 'HEAD', '--destination=review'), 'force_pushes'],
    ['shell-current', shell(`gate push --force-with-lease=${oid} --destination=review origin`), 'force_pushes'],
  ],
  always: [
    ...['main', 'master', 'heads/main', 'refs/heads/master', 'HEAD', '@'].flatMap(target => [
      [`mcp-${target}`, push({destination_branch: target}), 'ask'],
      [`cli-${target}`, cli('origin', '--destination', target), 'ask'],
      [`cli-positional-${target}`, cli('origin', branch, '--destination', target), 'ask'],
    ]),
    ['mcp-unnamed', push({}), 'ask'],
    ['mcp-malformed', push({destination_branch: 42}), 'ask'],
    ['mcp-empty', push({destination_branch: ''}), 'ask'],
    ['mcp-whitespace-destination', push({destination_branch: '   '}), 'ask'],
    ['mcp-branch-and-whitespace-destination', push({branch, destination_branch: '   '}), 'ask'],
    ['mcp-colon-destination', push({destination_branch: 'feature:review'}), 'ask'],
    ['mcp-branch-and-colon-destination', push({branch, destination_branch: 'feature:review'}), 'ask'],
    ['mcp-no-remote', mcp({destination_branch: branch}), 'ask'],
    ['mcp-empty-remote', push({remote: '', destination_branch: branch}), 'ask'],
    ['mcp-whitespace-remote', push({remote: '   ', destination_branch: branch}), 'ask'],
    ['mcp-branch-no-remote', mcp({branch}), 'ask'],
    ['mcp-branch-empty-remote', push({remote: '', branch}), 'ask'],
    ['mcp-conflicting-target', push({branch: 'feature:master', destination_branch: branch}), 'ask'],
    ['mcp-outside', push({destination_branch: branch, project: '/outside/acme'}), 'ask'],
    ['cli-unnamed', cli('origin'), 'ask'],
    ['cli-no-remote', cli('--destination', branch), 'ask'],
    ['cli-empty-destination', cli('origin', '--destination', ''), 'ask'],
    ['cli-whitespace-destination', cli('origin', '--destination', '   '), 'ask'],
    ['cli-colon-destination', cli('origin', '--destination', 'feature:review'), 'ask'],
    ['cli-positional-colon-destination', cli('origin', branch, '--destination', 'feature:review'), 'ask'],
    ['cli-named-protected', cli('origin', 'master', '--destination', branch), 'ask'],
    ['cli-outside', cli('--project', '/outside/acme', 'origin', '--destination', branch), 'ask'],
    ['cli-leading-c-outside', {argv: ['gate', '-C', '/outside/acme', 'push', '-r', 'acme', 'origin', '--destination', branch, '--force-with-lease', oid]}, 'ask'],
    ['cli-protected-ref', cli('origin', 'HEAD:refs/heads/main'), 'ask'],
    ['cli-unknown-option', cli('origin', '--future-option', '--destination', branch), 'ask'],
    ['cli-dry-run-destination', cli('origin', '--destination', branch, '--dry-run'), 'allow'],
  ],
});
