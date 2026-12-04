// Commit, push and confirm a signed release. Pure planning lives in
// releaseCommit; publish runs Git, gh and the live check.
import {spawnSync} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import {checkLivePublication} from './live-publication.mjs';
import {changedPaths} from './test-selection.mjs';

const repository = 'canonic2/shield-registry';
const workflow = 'publish.yml';
// Paths a release owns: pack sources and their builders, tests and schemas,
// the manifest, its documentation and the signed output.
const releaseScope = /^(?:packs|public|scripts|schemas|docs)\/|^(?:release\.json|README\.md|package\.json|package-lock\.json)$/;

/**
 * Plan the release commit for the changed paths: the tested set, which must
 * stay inside the release's scope, and a message naming each new pack version.
 */
export function releaseCommit(changed) {
  const outside = changed.filter(path => !releaseScope.test(path));
  if (outside.length) throw Error(`Not release files; commit or remove them first: ${outside.join(', ')}`);
  const versions = changed.flatMap(path => {
    const match = /^packs\/canonic\/([^/]+)\/([^/]+)\/pack\.yml$/.exec(path);
    return match ? [`${match[1]} ${match[2]}`] : [];
  });
  return {paths: changed, message: versions.length ? `Release ${versions.join(', ')}` : 'Update registry release'};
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
  const changed = changedPaths(root);
  if (changed.length) {
    const {paths, message} = releaseCommit(changed);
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
    const id = run('gh', ['run', 'list', '--repo', repository, '--workflow', workflow, '--commit', commit,
      '--event', 'push', '--limit', '1', '--json', 'databaseId', '--jq', '.[0].databaseId // empty'], root);
    if (id) return id;
    await sleep(5000);
  }
  throw Error(`No ${workflow} run started for ${commit}; check the repository's Actions settings`);
}
