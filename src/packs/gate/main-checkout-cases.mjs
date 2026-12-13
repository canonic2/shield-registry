// Independent expected decisions for Gate 0.2.23. No fixture runs from a Hub
// workspace, so every outside project here is unverified and has to ask.
const bound = {type: 'stdio', command: 'gate', args: ['mcp', 'serve'], env: {}};
const mcp = {gate: {transport: bound, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};
const outside = '/outside/acme';
const merge = {repo: 'acme', revision: 'feature'};
const forward = {...merge, branch: 'main'};
const rebase = {repo: 'acme', upstream: 'main'};

const requests = [
  ['status', 'status', {repo: 'acme'}, 'allow'],
  ['fast-forward-preview', 'branch_fast_forward_preview', forward, 'allow'],
  ['merge-preview', 'merge_preview', merge, 'allow'],
  ['merge-ff-only', 'merge', {...merge, ff_only: true}, 'allow', 'ask'],
  ['rebase', 'rebase', rebase, 'allow', 'ask'],
  ['status-unverified', 'status', {project: outside, repo: 'acme'}, 'ask'],
  ['status-relative', 'status', {project: '../acme', repo: 'acme'}, 'ask'],
  ['branch-list-unverified', 'branch_list', {project: outside, repo: 'acme'}, 'ask'],
  ['worktree-list-unverified', 'worktree_list', {project: outside}, 'ask'],
  ['fast-forward-preview-unverified', 'branch_fast_forward_preview', {...forward, project: outside}, 'ask'],
  ['merge-preview-unverified', 'merge_preview', {...merge, project: outside}, 'ask'],
  ['rebase-preview-unverified', 'rebase_preview', {...rebase, project: outside}, 'ask'],
  ['diff-unverified', 'diff', {project: outside, repo: 'acme'}, 'ask'],
  ['merge-ff-only-unverified', 'merge', {...merge, project: outside, ff_only: true}, 'ask'],
  ['merge-unverified', 'merge', {...merge, project: outside}, 'ask'],
  ['rebase-unverified', 'rebase', {...rebase, project: outside}, 'ask'],
];

export const gateMainCheckoutCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile => requests.map(([name, tool, args, ordinary, strict = ordinary]) => ({
    name: `gate-main-checkout-${name}-${profile}`, profile, mcp,
    input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}},
    expected: profile === 'strict' ? strict : ordinary,
  }))),
};
