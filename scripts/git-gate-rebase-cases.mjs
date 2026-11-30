const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];

export function gitGateRebaseCases() {
  const gate = ['git', '-C', '.gate/repos/public', 'rebase'];
  const scenarios = [
    ['onto', [...gate, '--onto', 'origin/main', 'old-base', 'topic'], routine],
    ['default-upstream', [...gate, '--onto', 'origin/main'], routine],
    ['missing-base', [...gate, '--onto'], review],
    ['empty-base', [...gate, '--onto', '', 'old-base'], review],
    ['too-many-revisions', [...gate, '--onto', 'main', 'old-base', 'topic', 'other'], review],
    ['interactive', [...gate, '--onto', 'main', '-i'], review],
    ['exec', [...gate, '--onto', 'main', '--exec=make'], review],
    ['abbreviated-exec', [...gate, '--onto', 'main', '--ex=make'], review],
    ['edit-todo', [...gate, '--onto', 'main', '--edit-todo'], review],
    ['hook-bypass', [...gate, '--onto', 'main', '--no-verify'], review],
    ['different-form', [...gate, 'origin/main'], routine],
    ['different-operation', ['git', '-C', '.gate/repos/public', 'push', 'origin', 'topic'],
      ['allow', 'ask', 'ask']],
  ];
  return scenarios.flatMap(([name, argv, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `gate-rebase-${name}-${profile}`, profile, argv, expected: decisions[index],
    })));
}
