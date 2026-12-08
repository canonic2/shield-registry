const rows = [
  ['no-project', ['shield', 'pack', 'update', '--help'], 'allow'],
  ['current-project', ['shield', '--project', '.', 'setup', '--help'], 'allow'],
  ['project-folder', ['shield', '--project', 'docs', 'setup', '--help'], 'allow'],
  ['equals-project', ['shield', '--project=docs', 'pack', 'update', '-h'], 'allow'],
  ['outside-project', ['shield', '--project', '../outside', 'setup', '--help'], 'deny'],
  ['protected-project', ['shield', '--project', '.shield', 'setup', '--help'], 'deny'],
  ['alternate-config', ['shield', '--config=other.yml', 'setup', '--help'], 'deny'],
  ['missing-project-value', ['shield', '--project', '--help'], 'deny'],
  ['operation', ['shield', '--project', 'docs', 'setup'], 'deny'],
];

export function shieldHelpCases() {
  return {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile =>
    rows.map(([name, argv, expected]) => ({name: `shield-help-${name}-${profile}`, profile, argv, expected})))};
}
