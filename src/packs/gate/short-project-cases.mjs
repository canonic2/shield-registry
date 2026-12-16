// Independent expected decisions for Gate 0.2.24, reviewed against Gate 0.41.0.
// Gate reads a leading `-C <folder>` as `--project <folder>`, so each form
// decides as its `--project` twin does; `-C` after the operation keeps its own
// meaning. Rebase's new `--autostash` (MCP `autostash`) stashes and restores
// tracked changes in the project being rebased, so it takes the rebase's own
// decision: everyday in Loose and Recommended, reviewed in Strict, a dry run
// changes nothing, and a project outside the approved roots asks.
import {gateLocalChangeCases} from './local-change-cases.mjs';

const outside = '/outside/other';
const lease = '0123456789abcdef0123456789abcdef01234567';
const allow = ['allow', 'allow', 'allow'];
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];

// [name, argv, [loose, recommended, strict]]
const shortProject = [
  ['status-current', ['gate', '-C', '.', 'status'], allow],
  ['status-outside', ['gate', '-C', outside, 'status'], review],
  ['status-protected', ['gate', '-C', '.ssh', 'status'], review],
  ['rebase-outside', ['gate', '-C', outside, 'rebase', 'origin/main'], review],
  ['merge-outside', ['gate', '-C', outside, 'merge', 'feature'], review],
  ['commit-outside', ['gate', '-C', outside, 'commit', '-m', 'Fix'], review],
  ['unknown-outside', ['gate', '-C', outside, 'future-command'], review],
  ['lease-outside', ['gate', '-C', outside, 'push', 'origin', 'feature-x', '--force-with-lease', lease], ['ask', 'ask', 'deny']],
  ['push-current', ['gate', '-C', '.', 'push', 'origin', 'main'], routine],
  ['lease-current', ['gate', '-C', '.', 'push', `--force-with-lease=${lease}`, 'origin', 'main'], ['ask', 'ask', 'deny']],
  ['amend-current', ['gate', '-C', '.', 'commit', '--amend', '-m', 'Fix'], routine],
  // `-C` after the operation is commit's reuse-message and switch's force-create.
  ['commit-reuse-message', ['gate', 'commit', '-C', 'HEAD'], allow],
  ['switch-force-create', ['gate', 'switch', '-C', 'feature', 'main'], allow],
];

const autostashCli = [
  ['rebase', ['gate', 'rebase', '--autostash', '-r', 'acme', 'origin/main'], routine],
  ['rebase-onto', ['gate', 'rebase', '--onto', 'main', '--autostash', 'feature-base'], routine],
  ['rebase-json-current', ['gate', '--json', '-C', '.', 'rebase', 'origin/main', '--autostash'], routine],
  ['rebase-dry-run', ['gate', 'rebase', '--autostash', '--dry-run', 'origin/main'], allow],
  // Gate refuses `--autostash` with `--continue`; the request decides as a rebase.
  ['rebase-continue-conflict', ['gate', 'rebase', '--autostash', '--continue'], routine],
  ['rebase-outside', ['gate', '-C', outside, 'rebase', '--autostash', 'origin/main'], review],
  ['rebase-project-outside', ['gate', 'rebase', '--autostash', '--project', outside, 'origin/main'], review],
];

// [name, tool, arguments, [loose, recommended, strict]]
const autostashMcp = [
  ['rebase', 'rebase', {repo: 'acme', upstream: 'origin/main', autostash: true}, routine],
  ['rebase-onto', 'rebase', {repo: 'acme', upstream: 'feature-base', onto: 'main', autostash: true}, routine],
  ['rebase-dry-run', 'rebase', {repo: 'acme', upstream: 'origin/main', autostash: true, dry_run: true}, allow],
  ['rebase-malformed', 'rebase', {upstream: 'origin/main', autostash: 'yes'}, routine],
  ['rebase-outside', 'rebase', {upstream: 'origin/main', autostash: true, project: outside}, review],
  ['rebase-preview', 'rebase_preview', {repo: 'acme', upstream: 'origin/main', autostash: true}, allow],
];

const binding = {gate: {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'}, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};

export const gateShortProjectCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => [
    ...shortProject.map(([name, argv, decisions]) => ({
      name: `cli-short-project-${name}-${profile}`, profile, argv, expected: decisions[index],
    })),
    ...autostashCli.map(([name, argv, decisions]) => ({
      name: `cli-autostash-${name}-${profile}`, profile, argv, expected: decisions[index],
    })),
    ...autostashMcp.map(([name, tool, args, decisions]) => ({
      name: `mcp-autostash-${name}-${profile}`, profile, mcp: binding,
      input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}}, expected: decisions[index],
    })),
  ]).concat(gateLocalChangeCases),
};
