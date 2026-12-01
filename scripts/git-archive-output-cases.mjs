// Independent expected decisions for `git archive -o` in Git 0.12.5. Fixtures
// run from the registry checkout, which has no temporary write roots; native
// hooks add those and are covered by the shell test.
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];

// Earlier fixtures whose expectation changes: an archive written into the
// project is routine output, like `git log --output` in 0.12.0. A selector
// naming the working folder's own repository is the plain command, so these
// take the plain command's published decision: `scoped-output-log`,
// `status` and `everyday-reset-hard`.
export const archiveOutputChanged = new Map([
  ['scoped-output-archive', routine],
  ['repository-paths-file-output', routine],
  ['repository-paths-abbreviated-output', routine],
  ['repository-paths-other-command', ['allow', 'allow', 'allow']],
  ['repository-paths-mutation', ['ask', 'ask', 'deny']],
]);

export function gitArchiveOutputCases() {
  const scenarios = [
    ['project-short', ['archive', '-o', 'acme.tar', 'HEAD'], routine],
    ['project-long', ['archive', '--format=tar.gz', '--output=acme.tar.gz', 'HEAD', '--', 'LICENSE'], routine],
    ['project-prefix', ['archive', '--prefix=acme/', '-o', 'acme.zip', 'HEAD'], routine],
    ['project-pager', ['--no-pager', 'archive', '-o', 'acme.tar', 'HEAD'], routine],
    ['outside', ['archive', '-o', '../acme.tar', 'HEAD'], review],
    ['git-metadata', ['archive', '-o', '.git/acme.tar', 'HEAD'], review],
    ['shield-state', ['archive', '--output=.shield/acme.tar', 'HEAD'], review],
    // Reading an extra file or a remote archive keeps its review.
    ['extra-file', ['archive', '--add-file=../secret.txt', '-o', 'acme.tar', 'HEAD'], review],
    ['remote', ['archive', '--remote=origin', '-o', 'acme.tar', 'HEAD'], review],
    ['remote-program', ['archive', '--remote=origin', '--exec=/tmp/helper', '-o', 'acme.tar', 'HEAD'], review],
    ['missing-value', ['archive', '-o'], review],
    ['stdout', ['archive', '--format=tar', 'HEAD'], routine],
  ];
  return scenarios.flatMap(([name, argv, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `archive-output-${name}-${profile}`, profile, argv: ['git', ...argv], expected: decisions[index],
    })));
}
