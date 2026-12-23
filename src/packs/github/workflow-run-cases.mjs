// Independent expected decisions for the `workflow_runs` setting of GitHub
// 0.11.29, with and without a repository setting.
const web = ['-R', 'acme/web'];

// Each row: name, arguments after `gh`, then the decision when runs are allowed
// and when they ask.
const requests = [
  ['run', ['workflow', 'run', 'ci.yml', ...web], 'allow', 'ask'],
  ['run-ref', ['workflow', 'run', 'ci.yml', ...web, '--ref', 'main'], 'allow', 'ask'],
  ['run-deploy', ['workflow', 'run', 'deploy.yml', ...web], 'allow', 'ask'],
  ['run-leading', [...web, 'workflow', 'run', 'ci.yml'], 'allow', 'ask'],
  ['run-between', ['workflow', ...web, 'run', 'ci.yml'], 'allow', 'ask'],
  ['run-input', ['workflow', 'run', 'ci.yml', ...web, '-f', 'level=debug'], 'allow', 'ask'],
  ['run-typed-input', ['workflow', 'run', 'ci.yml', ...web, '-F', 'level=debug'], 'allow', 'ask'],
  ['run-input-address', ['workflow', 'run', 'ci.yml', ...web, '-f', 'notify=dev@example.com'], 'allow', 'ask'],

  // A local file's content as an input.
  ['run-file', ['workflow', 'run', 'ci.yml', ...web, '-F', 'notes=@notes.txt'], 'ask', 'ask'],
  ['run-file-attached', ['workflow', 'run', 'ci.yml', ...web, '-Fnotes=@notes.txt'], 'ask', 'ask'],
  ['run-file-long', ['workflow', 'run', 'ci.yml', ...web, '--field=notes=@notes.txt'], 'ask', 'ask'],
  ['run-file-second', ['workflow', 'run', 'ci.yml', ...web, '-F', 'level=debug', '-F', 'notes=@notes.txt'], 'ask', 'ask'],
  ['run-file-leading', [...web, 'workflow', 'run', 'ci.yml', '-F', 'notes=@notes.txt'], 'ask', 'ask'],

  // Other workflow commands and other ways to start one.
  ['enable', ['workflow', 'enable', 'ci.yml', ...web], 'ask', 'ask'],
  ['disable', ['workflow', 'disable', 'ci.yml', ...web], 'ask', 'ask'],
  ['disable-leading', [...web, 'workflow', 'disable', 'ci.yml'], 'ask', 'ask'],
  ['list', ['workflow', 'list', ...web], 'allow', 'allow'],
  ['view', ['workflow', 'view', 'ci.yml', ...web], 'allow', 'allow'],
  ['api-dispatch', ['api', 'repos/acme/web/actions/workflows/ci.yml/dispatches', '-f', 'ref=main'], 'ask', 'ask'],
];

// With the repository setting, another repository is refused with either value.
const outside = [
  ['run-other', ['workflow', 'run', 'ci.yml', '-R', 'example/other']],
  ['run-checkout', ['workflow', 'run', 'ci.yml']],
];

const values = [['unset', {}, 2], ['allow', {workflow_runs: 'allow'}, 2], ['ask', {workflow_runs: 'ask'}, 3]];
const scopes = [['open', {}], ['scoped', {repository: ['acme/web']}]];
const withSettings = settings => Object.keys(settings).length ? {settings} : {};

export const workflowRunCases = {schema_version: 2, cases: values.flatMap(([value, chosen, column]) =>
  scopes.flatMap(([scope, limits]) => [
    ...requests.map(row => ({name: `workflow-runs-${value}-${scope}-${row[0]}`, argv: ['gh', ...row[1]],
      ...withSettings({...limits, ...chosen}), expected: row[column]})),
    ...scope === 'scoped' ? outside.map(([name, args]) => ({name: `workflow-runs-${value}-${scope}-${name}`, argv: ['gh', ...args],
      ...withSettings({...limits, ...chosen}), expected: 'deny'})) : [],
  ]))};

/** Retained rows that start a workflow without the setting. */
export const runsNowAllowed = ['default-scoped-workflow-run-recommended', 'default-open-workflow-run-recommended'];
