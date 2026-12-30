// Commit, push and confirm a signed release. Pure planning lives in
// releaseCommit; publish runs Git, gh and the live check.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {checkLivePublication} from './live-publication.mjs';
import {changedPaths} from '../../test-support/selection.mjs';

const repository = 'canonic2/shield-registry';
const workflow = 'publish.yml';
// Paths a release owns: pack sources and their builders (src/, linked from
// scripts/), tests and their support code, static fixtures, schemas, the
// manifest, its documentation and the signed output.
const releaseScope = /^(?:packs|public|src|scripts|tests|test-support|fixtures|schemas|docs)\/|^(?:release\.json|README\.md|package\.json|package-lock\.json)$/;

/**
 * Plan the release commit for the changed paths: the tested set, which must
 * stay inside the release's scope, and a message naming each new pack version.
 */
export function releaseCommit(changed, exists = () => true) {
  const outside = changed.filter(path => !releaseScope.test(path));
  if (outside.length) throw Error(`Not release files; commit or remove them first: ${outside.join(', ')}`);
  // Name each version from its source or its signed copy: the source may
  // already be committed when the release commits the signed output. A
  // deleted pack document is a withdrawal.
  const versions = present => [...new Set(changed.flatMap(path => {
    const match = /^(?:public\/)?packs\/canonic\/([^/]+)\/([^/]+)\/pack\.yml$/.exec(path);
    return match && exists(path) === present ? [`${match[1]} ${match[2]}`] : [];
  }))];
  const parts = [[versions(true), 'Release'], [versions(false), 'Withdraw']]
    .filter(([names]) => names.length).map(([names, verb]) => `${verb} ${names.join(', ')}`);
  return {paths: changed, message: parts.length ? parts.join('; ') : 'Update registry release'};
}

function run(command, args, root, options = {}) {
  const result = spawnSync(command, args, {cwd: root, encoding: 'utf8', ...options});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${command} ${args.join(' ')} failed: ${(result.stderr ?? '').trim()}`);
  return (result.stdout ?? '').trim();
}

const git = (root, ...args) => run('git', ['-C', root, ...args], root);

/** Commit the release paths, push main, wait for its Pages run and verify the live registry. */
export async function publish(root) {
  if (git(root, 'rev-parse', '--abbrev-ref', 'HEAD') !== 'main') throw Error('Publish from the local main branch');
  git(root, 'fetch', 'origin', 'main');
  // Only uncommitted files go into the release commit. Commits already on
  // local main are pushed with it in one push, so no separate push races it.
  const changed = changedPaths(root, 'HEAD');
  if (changed.length) {
    const {paths, message} = releaseCommit(changed, path => existsSync(resolve(root, path)));
    git(root, 'add', '-A', '--', ...paths);
    git(root, 'commit', '-m', message);
    console.log(`Committed ${paths.length} release files: ${message}.`);
  }
  const head = git(root, 'rev-parse', 'HEAD');
  const remote = git(root, 'rev-parse', 'origin/main');
  if (remote !== head) {
    const ancestor = spawnSync('git', ['-C', root, 'merge-base', '--is-ancestor', 'origin/main', 'HEAD']);
    if (ancestor.status !== 0) throw Error('origin/main has commits that local main lacks; reconcile before publishing');
    console.log(`Pushing:\n${git(root, 'log', '--oneline', 'origin/main..HEAD')}`);
    git(root, 'push', 'origin', 'main');
  }

  const id = await findRun(root, head);
  console.log(`Watching https://github.com/${repository}/actions/runs/${id}`);
  await waitForJobs(root, id);
  const watched = spawnSync('gh', ['run', 'watch', id, '--repo', repository, '--exit-status', '--compact'], {cwd: root, stdio: 'inherit'});
  if (watched.status !== 0) throw Error(`Workflow run ${id} failed; read its logs with gh run view ${id} --repo ${repository} --log-failed`);

  // Pages can serve the previous catalog briefly after the deployment finishes.
  for (let attempt = 1; ; attempt++) {
    try {
      const catalog = await checkLivePublication(root);
      console.log(`Published ${head.slice(0, 7)}: live catalog sequence ${catalog.sequence} and all ${catalog.packs.length} current pack digests verified.`);
      return catalog;
    } catch (error) {
      if (attempt === 10) throw error;
      await sleep(15000);
    }
  }
}

async function findRun(root, commit) {
  for (let attempt = 1; attempt <= 24; attempt++) {
    // The push run, or one started by hand on main for the same commit.
    const id = run('gh', ['run', 'list', '--repo', repository, '--workflow', workflow, '--commit', commit,
      '--branch', 'main', '--limit', '1', '--json', 'databaseId', '--jq', '.[0].databaseId // empty'], root);
    if (id) return id;
    await sleep(5000);
  }
  throw Error(`No ${workflow} run started for ${commit}; check the repository's Actions settings`);
}

// A run GitHub never gives a job stays queued indefinitely, and `gh run watch`
// would wait on it forever. Stop and say how to recover instead.
export const queuedLimitMs = 10 * 60 * 1000;
async function waitForJobs(root, id, limit = queuedLimitMs) {
  const started = Date.now();
  for (;;) {
    const jobs = Number(run('gh', ['api', `repos/${repository}/actions/runs/${id}/jobs`, '--jq', '.total_count'], root));
    if (jobs > 0) return;
    if (Date.now() - started >= limit) throw Error(stuckRunMessage(id, limit));
    await sleep(15000);
  }
}

export function stuckRunMessage(id, limit = queuedLimitMs) {
  return `Workflow run ${id} has had no job for ${limit / 60000} minutes, so GitHub has not started it. ` +
    `Start a new run with gh workflow run ${workflow} --repo ${repository} --ref main, then rerun npm run release -- --publish.`;
}
