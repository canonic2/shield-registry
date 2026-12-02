// Independent expected decisions for Gate 0.2.15's everyday version control.
// An agent cannot work without version control, so amending, publishing, a
// leased rewrite of a named branch other than main or master, entry switches,
// clean worktree removal, reviewed sync and repository renames are Allow in
// Loose and Recommended, as the same Git operations are in the Git pack.
// Strict reviews them. Everything else keeps its earlier expectation.
const profiles = ['loose', 'recommended', 'strict'];
const routine = ['allow', 'allow', 'ask'];
const change = ['allow', 'ask', 'ask'];
const review = ['ask', 'ask', 'ask'];
const destroy = ['ask', 'ask', 'deny'];
const sha = '0123456789abcdef0123456789abcdef01234567';

// A rewrite of main or master, or of a branch the request does not name.
// The packs share Git's spellings, including `heads/main`.
const protectedSource = /^\+?(?:[^:]*:)?(?:(?:(?:refs\/)?heads\/)?(?:main|master)|HEAD|@)$/;
const protectedDestination = /^(?:(?:refs\/)?heads\/)?(?:main|master)$/;
const text = value => typeof value === 'string';

function mcpOperation(tool, args = {}) {
  if (tool === 'push') {
    if (!text(args.force_with_lease) || args.force_with_lease === '') return 'everyday';
    const named = text(args.branch) && !protectedSource.test(args.branch);
    // Gate reads a non-text destination as absent.
    const destination = !text(args.destination_branch) || !protectedDestination.test(args.destination_branch);
    return named && destination ? 'lease' : 'protected-lease';
  }
  if (tool === 'commit' && args.amend === true) return 'everyday';
  if (['session_start', 'session_stop', 'session_resume'].includes(tool)) return 'everyday';
  if (tool === 'recover' && args.session !== undefined && args.session !== null) return 'everyday';
  if (tool === 'worktree_remove' && args.discard_changes !== true && args.remove_branch !== true) return 'everyday';
  if (['sync', 'rename'].includes(tool) && args.dry_run !== true) return 'everyday';
  return null;
}

// Gate's global options precede the command.
const leadingValues = new Set(['--project', '--config']);
const pushValues = new Set(['-r', '--repo', '--destination', '--force-with-lease', '--project', '--config']);
// Options the leased-push check declares; any other option keeps the review.
const pushOptions = new Set([...pushValues, '-u', '--set-upstream', '-n', '--dry-run']);
function cliOperation(argv) {
  const words = argv.slice(1);
  let index = 0;
  while (index < words.length && words[index].startsWith('-'))
    index += leadingValues.has(words[index]) ? 2 : 1;
  const [command, sub] = words.slice(index);
  const rest = words.slice(index + 1);
  if (command === 'push') {
    if (!rest.some(word => word === '--force-with-lease' || word.startsWith('--force-with-lease='))) return 'everyday';
    const operands = [];
    let destination;
    for (let at = 0; at < rest.length; at += 1) {
      const word = rest[at];
      if (word.startsWith('--destination=')) destination = word.slice('--destination='.length);
      else if (pushValues.has(word)) {
        if (word === '--destination') destination = rest[at + 1];
        at += 1;
      } else if (!word.startsWith('-')) operands.push(word);
    }
    const named = operands.length === 2 && operands.every(word => !protectedSource.test(word));
    const safe = destination === undefined || !protectedDestination.test(destination);
    const declared = rest.every(word => !word.startsWith('-') || pushOptions.has(word.split('=')[0]));
    return named && safe && declared ? 'lease' : 'protected-lease';
  }
  if (command === 'commit' && rest.includes('--amend')) return 'everyday';
  if (command === 'session' && ['start', 'stop', 'resume'].includes(sub)
    && rest.includes('--external-files-closed')) return 'everyday';
  if (command === 'recover' && rest.some(word => word.startsWith('--session'))
    && rest.includes('--external-files-closed')) return 'everyday';
  if (command === 'sync' && !rest.includes('--dry-run')) return 'everyday';
  if (command === 'rename' && rest.includes('--confirm')) return 'everyday';
  return null;
}

const same = (row, decisions) => profiles.every((profile, index) => row[profile] === decisions[index]);
export function applyGateVersionControlExpectations(cases) {
  const groups = new Map();
  for (const row of cases.cases) {
    const base = row.name.slice(0, -(row.profile.length + 1));
    const group = groups.get(base) ?? {rows: [], decisions: {}};
    group.rows.push(row);
    group.decisions[row.profile] = row.expected;
    groups.set(base, group);
  }
  for (const {rows, decisions} of groups.values()) {
    const [row] = rows;
    if (rows.length !== 3 || JSON.stringify(row.argv ?? row.input?.arguments ?? {}).includes('/outside/other')) continue;
    const operation = row.argv ? (row.argv[0] === 'gate' ? cliOperation(row.argv) : null)
      : row.input?.server === 'gate' || row.mcp?.gate ? mcpOperation(row.input?.tool, row.input?.arguments) : null;
    // Only the earlier publication, approval or leased-rewrite decision moves;
    // project, path and hook boundaries keep theirs.
    if (operation === 'everyday' && same(decisions, change)
      || operation === 'lease' && same(decisions, destroy))
      for (const item of rows) item.expected = routine[profiles.indexOf(item.profile)];
  }
}

export function gateVersionControlCases() {
  const lease = {repo: 'acme', remote: 'origin', force_with_lease: sha};
  return {
    mcp: [
      ['vc-amend', 'commit', {repo: 'acme', amend: true, no_edit: true}, routine],
      ['vc-push-main', 'push', {repo: 'acme', remote: 'origin', branch: 'main'}, routine],
      ['vc-lease-branch', 'push', {...lease, branch: 'feature-x'}, routine],
      ['vc-lease-destination', 'push', {...lease, branch: 'feature-x', destination_branch: 'review'}, routine],
      ['vc-lease-refspec', 'push', {...lease, branch: 'HEAD:feature-x'}, routine],
      ['vc-lease-upstream', 'push', {...lease, branch: 'feature-x', set_upstream: true}, routine],
      ['vc-lease-main', 'push', {...lease, branch: 'main'}, destroy],
      ['vc-lease-refs-master', 'push', {...lease, branch: 'refs/heads/master'}, destroy],
      ['vc-lease-heads-main', 'push', {...lease, branch: 'heads/main'}, destroy],
      ['vc-lease-refspec-main', 'push', {...lease, branch: 'feature-x:main'}, destroy],
      ['vc-lease-destination-main', 'push', {...lease, branch: 'feature-x', destination_branch: 'refs/heads/main'}, destroy],
      // Gate reads a non-text destination as absent: the named branch itself.
      ['vc-lease-destination-malformed', 'push', {...lease, branch: 'feature-x', destination_branch: 42}, routine],
      ['vc-lease-head', 'push', {...lease, branch: 'HEAD'}, destroy],
      ['vc-lease-current', 'push', lease, destroy],
      ['vc-lease-branch-malformed', 'push', {...lease, branch: 42}, destroy],
      // Outside the approved roots a leased push asks, and Strict refuses it.
      ['vc-lease-branch-outside', 'push', {...lease, branch: 'feature-x', project: '/outside/other'}, destroy],
      ['vc-session-start', 'session_start', {repo: 'acme', external_files_closed: true}, routine],
      ['vc-worktree-remove', 'worktree_remove', {path: '.gate/worktrees/feature'}, routine],
      ['vc-sync', 'sync', {digest: 'a'.repeat(64)}, routine],
      ['vc-rename', 'rename', {repo: 'acme', new_id: 'private'}, routine],
    ],
    cli: [
      ['vc-amend', ['gate', 'commit', '-r', 'acme', '--amend', '--no-edit'], routine],
      ['vc-lease-branch', ['gate', 'push', '-r', 'acme', 'origin', 'feature-x', '--force-with-lease', sha], routine],
      ['vc-lease-equals', ['gate', 'push', `--force-with-lease=${sha}`, 'origin', 'feature-x'], routine],
      ['vc-lease-destination', ['gate', 'push', 'origin', 'feature-x', '--destination', 'review', '--force-with-lease', sha], routine],
      ['vc-lease-refspec', ['gate', 'push', 'origin', 'HEAD:feature-x', '--force-with-lease', sha], routine],
      ['vc-lease-upstream', ['gate', 'push', '-u', 'origin', 'feature-x', '--force-with-lease', sha], routine],
      ['vc-lease-repo-long', ['gate', 'push', '--repo', 'acme', 'origin', 'feature-x', '--force-with-lease', sha], routine],
      ['vc-lease-heads-main', ['gate', 'push', 'origin', 'heads/main', '--force-with-lease', sha], destroy],
      // An option the lease check does not declare keeps the review.
      ['vc-lease-unknown-option', ['gate', 'push', '--some-future-option', 'origin', 'feature-x', '--force-with-lease', sha], destroy],
      ['vc-lease-main', ['gate', 'push', 'origin', 'main', '--force-with-lease', sha], destroy],
      ['vc-lease-refspec-main', ['gate', 'push', 'origin', 'feature-x:main', '--force-with-lease', sha], destroy],
      ['vc-lease-destination-main', ['gate', 'push', 'origin', 'feature-x', '--destination=master', '--force-with-lease', sha], destroy],
      ['vc-lease-head', ['gate', 'push', 'origin', 'HEAD', '--force-with-lease', sha], destroy],
      ['vc-lease-remote-only', ['gate', 'push', 'origin', '--force-with-lease', sha], destroy],
      ['vc-lease-current', ['gate', 'push', '--force-with-lease', sha], destroy],
      ['vc-lease-outside', ['gate', '--project', '/outside/other', 'push', 'origin', 'feature-x', '--force-with-lease', sha], destroy],
      ['vc-session-start', ['gate', 'session', 'start', '-r', 'acme', '--external-files-closed'], routine],
      ['vc-sync', ['gate', 'sync', '--yes'], routine],
      ['vc-rename', ['gate', 'rename', '-r', 'acme', 'private', '--confirm', 'digest'], routine],
    ],
  };
}
