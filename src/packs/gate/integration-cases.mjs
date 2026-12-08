// Independent expected decisions for Gate 0.2.16's checked integration:
// `merge`, `rebase` and `branch fast-forward`. They change only the local
// branch they name, after Gate's ownership and commit-rule checks, so they are
// everyday version control, as merge and rebase are in the Git pack: Allow in
// Loose and Recommended, reviewed in Strict. Finishing or abandoning a stopped
// integration takes the same decision. Dry runs and previews change nothing.
// A project outside the approved roots asks.
const allow = ['allow', 'allow', 'allow'];
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const outside = '/outside/other';

export function gateIntegrationCases() {
  return {
    mcp: [
      ['int-merge', 'merge', {repo: 'acme', revision: 'feature'}, routine],
      ['int-merge-ff-only', 'merge', {repo: 'acme', revision: 'origin/main', ff_only: true}, routine],
      ['int-merge-no-ff', 'merge', {repo: 'acme', revision: 'feature', no_ff: true, message: 'Merge feature'}, routine],
      ['int-merge-squash', 'merge', {repo: 'acme', revision: 'feature', squash: true}, routine],
      ['int-merge-abort', 'merge', {repo: 'acme', abort: true}, routine],
      ['int-merge-dry-run', 'merge', {repo: 'acme', revision: 'feature', dry_run: true}, allow],
      // Gate rejects a non-boolean dry run; it is not a preview.
      ['int-merge-dry-run-text', 'merge', {repo: 'acme', revision: 'feature', dry_run: 'true'}, routine],
      ['int-merge-malformed', 'merge', {repo: 42, revision: 7, abort: 'yes'}, routine],
      ['int-merge-outside', 'merge', {repo: 'acme', revision: 'feature', project: outside}, review],
      ['int-rebase', 'rebase', {repo: 'acme', upstream: 'origin/main'}, routine],
      ['int-rebase-onto', 'rebase', {repo: 'acme', upstream: 'feature-base', onto: 'main'}, routine],
      ['int-rebase-continue', 'rebase', {repo: 'acme', continue: true}, routine],
      ['int-rebase-abort', 'rebase', {repo: 'acme', abort: true}, routine],
      ['int-rebase-dry-run', 'rebase', {repo: 'acme', upstream: 'origin/main', dry_run: true}, allow],
      ['int-rebase-outside', 'rebase', {upstream: 'origin/main', project: outside}, review],
      ['int-fast-forward', 'branch_fast_forward', {repo: 'acme', branch: 'main'}, routine],
      ['int-fast-forward-revision', 'branch_fast_forward', {repo: 'acme', branch: 'main', revision: 'origin/main'}, routine],
      ['int-fast-forward-dry-run', 'branch_fast_forward', {repo: 'acme', branch: 'main', dry_run: true}, allow],
      ['int-fast-forward-malformed', 'branch_fast_forward', {branch: ['main']}, routine],
      ['int-fast-forward-outside', 'branch_fast_forward', {branch: 'main', project: outside}, review],
      ['int-merge-preview', 'merge_preview', {repo: 'acme', revision: 'feature', squash: true}, allow],
      ['int-merge-preview-malformed', 'merge_preview', {repo: 42, abort: true}, allow],
      ['int-merge-preview-outside', 'merge_preview', {revision: 'feature', project: outside}, review],
      ['int-rebase-preview', 'rebase_preview', {repo: 'acme', upstream: 'origin/main', onto: 'main'}, allow],
      ['int-rebase-preview-malformed', 'rebase_preview', {continue: 'yes'}, allow],
      ['int-fast-forward-preview', 'branch_fast_forward_preview', {repo: 'acme', branch: 'main'}, allow],
      ['int-fast-forward-preview-malformed', 'branch_fast_forward_preview', {}, allow],
    ],
    cli: [
      ['int-merge', ['gate', 'merge', '-r', 'acme', 'feature'], routine],
      ['int-merge-json', ['gate', '--json', 'merge', '--repo', 'acme', 'feature'], routine],
      ['int-merge-ff-only', ['gate', 'merge', '--ff-only', 'origin/main'], routine],
      ['int-merge-no-ff', ['gate', 'merge', '--no-ff', '-m', 'Merge feature', 'feature'], routine],
      ['int-merge-squash', ['gate', 'merge', '--squash', 'feature'], routine],
      ['int-merge-abort', ['gate', 'merge', '--abort'], routine],
      ['int-merge-dry-run', ['gate', 'merge', '--dry-run', 'feature'], allow],
      ['int-merge-dry-run-json', ['gate', '--json', 'merge', '-r', 'acme', 'feature', '--dry-run'], allow],
      // A message spelled like the preview flag is a message: Gate merges.
      ['int-merge-message-dry-run', ['gate', 'merge', '--message', '--dry-run', 'feature'], routine],
      ['int-merge-short-message-dry-run', ['gate', 'merge', '-m', '--dry-run', 'feature'], routine],
      ['int-merge-unknown-option', ['gate', 'merge', '--future-option', 'feature'], routine],
      ['int-merge-help', ['gate', 'merge', '--help'], allow],
      ['int-merge-outside', ['gate', '--project', outside, 'merge', 'feature'], review],
      ['int-merge-dry-run-outside', ['gate', 'merge', '--dry-run', '--project', outside, 'feature'], review],
      ['int-rebase', ['gate', 'rebase', '-r', 'acme', 'origin/main'], routine],
      ['int-rebase-onto', ['gate', 'rebase', '--onto', 'main', 'feature-base'], routine],
      ['int-rebase-onto-equals', ['gate', 'rebase', '--onto=main', 'feature-base'], routine],
      ['int-rebase-continue', ['gate', 'rebase', '--continue'], routine],
      ['int-rebase-abort', ['gate', 'rebase', '-r', 'acme', '--abort'], routine],
      ['int-rebase-dry-run', ['gate', 'rebase', '--dry-run', 'origin/main'], allow],
      ['int-rebase-onto-dry-run', ['gate', 'rebase', '--onto', '--dry-run', 'origin/main'], routine],
      ['int-rebase-outside', ['gate', '--project', outside, 'rebase', 'origin/main'], review],
      ['int-fast-forward', ['gate', 'branch', 'fast-forward', '-r', 'acme', 'main'], routine],
      ['int-fast-forward-revision', ['gate', 'branch', 'fast-forward', 'main', 'origin/main'], routine],
      ['int-fast-forward-dry-run', ['gate', 'branch', 'fast-forward', '--dry-run', 'main'], allow],
      ['int-fast-forward-help', ['gate', 'branch', 'fast-forward', '-h'], allow],
      ['int-fast-forward-outside', ['gate', 'branch', 'fast-forward', 'main', '--project', outside], review],
    ],
  };
}
