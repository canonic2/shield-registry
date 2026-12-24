// Independent expected decisions for Gate's settings. The operations Git also
// has are in ../shared/version-control-setting-cases.mjs.
import {settingCases} from '../shared/action-settings.mjs';
import {versionControlRows} from '../shared/version-control-setting-cases.mjs';

const oid = '0123456789abcdef0123456789abcdef01234567';
const outside = '/outside/other';
const binding = {gate: {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'}, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};
const gate = (...argv) => ({argv: ['gate', ...argv]});
const mcp = (tool, args) => ({mcp: binding, input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}}});
const shared = versionControlRows('gate');
const push = {repo: 'acme', remote: 'origin', branch: 'feature-x', force_with_lease: oid};
const remove = {repo: 'acme', remote: 'origin', branches: ['old', 'older']};
const nine = Array.from({length: 9}, (_, index) => `old-${index}`);

export const actionSettingCases = settingCases('setting', ['force_pushes', 'remote_branch_deletion', 'remote_changes'], {
  follows: [
    ...shared.follows,
    ['mcp-leased-push', mcp('push', push), 'force_pushes'],
    ['mcp-leased-push-destination', mcp('push', {...push, destination_branch: 'review'}), 'force_pushes'],
    ['remote-unforced', gate('branch', 'remove', '-r', 'acme', '--remote', 'origin', 'old'), 'remote_branch_deletion'],
    ['remote-unforced-git-spelling', gate('branch', '-d', '-r', 'acme', '--remote', 'origin', 'old'), 'remote_branch_deletion'],
    ['mcp-remote-force', mcp('branch_remove', {...remove, force: true}), 'remote_branch_deletion'],
    ['mcp-remote-unforced', mcp('branch_remove', remove), 'remote_branch_deletion'],
    ['mcp-rename-remote', mcp('remote_rename', {repo: 'acme', name: 'origin', new_name: 'upstream'}), 'remote_changes'],
    ['mcp-remove-remote', mcp('remote_remove', {repo: 'acme', name: 'origin'}), 'remote_changes'],
  ],
  always: [
    ...shared.always,
    ['leased-push-dry-run', gate('push', 'origin', 'feature-x', '--force-with-lease', oid, '--dry-run'), 'allow'],
    ['mcp-leased-push-main', mcp('push', {...push, branch: 'main'}), 'ask'],
    ['mcp-leased-push-onto-main', mcp('push', {...push, destination_branch: 'main'}), 'ask'],
    ['mcp-leased-push-outside', mcp('push', {...push, project: outside}), 'ask'],
    ['mcp-push', mcp('push', {repo: 'acme', remote: 'origin', branch: 'feature-x'}), 'allow'],
    ['remote-force-dry-run', gate('branch', 'remove', '-r', 'acme', '--remote', 'origin', '--force', '--dry-run', 'old'), 'allow'],
    ['remote-force-outside', gate('-C', outside, 'branch', 'remove', '--remote', 'origin', '--force', 'old'), 'ask'],
    ['mcp-remote-force-main', mcp('branch_remove', {...remove, branches: ['main'], force: true}), 'ask'],
    ['mcp-remote-force-with-master', mcp('branch_remove', {...remove, branches: ['old', 'refs/heads/master'], force: true}), 'ask'],
    // Only the first eight names are checked.
    ['mcp-remote-force-nine', mcp('branch_remove', {...remove, branches: nine, force: true}), 'ask'],
    ['mcp-remote-force-dry-run', mcp('branch_remove', {...remove, force: true, dry_run: true}), 'allow'],
    ['mcp-remote-force-outside', mcp('branch_remove', {...remove, force: true, project: outside}), 'ask'],
    ['mcp-remote-preview', mcp('branch_remove_preview', {...remove, force: true}), 'allow'],
    ['mcp-local-force', mcp('branch_remove', {repo: 'acme', branches: ['main'], force: true}), 'allow'],
    ['remote-preview', gate('remote', 'remove', '-r', 'acme', 'origin', '--dry-run'), 'allow'],
    ['rename-remote-outside', gate('-C', outside, 'remote', 'rename', 'origin', 'upstream', '--confirm', 'digest'), 'ask'],
    ['mcp-rename-remote-outside', mcp('remote_rename', {name: 'origin', new_name: 'upstream', project: outside}), 'ask'],
    ['mcp-remove-remote-outside', mcp('remote_remove', {name: 'origin', project: outside}), 'ask'],
    ['remote-url', gate('remote', 'set-url', '-r', 'acme', 'origin', 'https://example.com/acme.git', '--confirm', 'digest'), 'ask'],
    ['mcp-remote-url', mcp('remote_set_url', {repo: 'acme', name: 'origin', url: 'https://example.com/acme.git'}), 'ask'],
  ],
});

/** Retained fixtures whose review now follows a setting. */
export const nowAllowed = [
  ...['remove', 'rename', 'rm'].flatMap(command =>
    // The last form confirms a digest spelled `--dry-run`, so it is a removal.
    ['', '-equals', '-with-config', '-looks-like-preview'].map(form => `current-cli-remote-${command}-confirm${form}-recommended`)),
  ...['remove', 'rename'].flatMap(command => ['', '-invalid'].map(form => `current-mcp-remote_${command}${form}-recommended`)),
  'mcp-local-remote-remove-recommended',
  ...['', '-short', '-json', '-current-project', '-git-spelling'].map(form => `cli-batch-remote-force${form}-recommended`),
  ...['', '-not-dry-run'].map(form => `mcp-batch-remote-force${form}-recommended`),
];
