// Independent expected decisions for Workbench 0.4.1, Testrun 0.2.19, Hub 0.1.25
// and Gate 0.2.18. The Codex host-access settings change only where Codex runs a
// command, never Shield's decision. Rows with decisions are published fixtures;
// rows without are compared with the previous version in the test.
const everywhere = ['allow', 'allow', 'allow'];
const ask = ['ask', 'ask', 'ask'];
const routine = ['allow', 'allow', 'ask'];

// [name, argv, decisions in loose/recommended/strict or null, the rule that must
// apply or null (then no copy may apply), whether the project enables the setting]
export const rows = {
  workbench: [
    // Rendering and capture with the setting: the copies apply.
    ['page-screenshot', ['workbench', 'page', 'screenshot', 'pages/jobs.html', '--size', 'mobile', '--device-scale-factor', '3', '--save', '--json'],
      everywhere, 'cli-workbench-codex-host-page', true],
    ['page-sheet', ['workbench', 'page', 'sheet', 'pages/jobs.html', '--sizes', 'mobile,laptop', '--json'], everywhere, 'cli-workbench-codex-host-page', true],
    ['page-snapshot', ['workbench', 'page', 'snapshot', 'pages/jobs.html', '--root', '#content', '--depth', '4'], everywhere, 'cli-workbench-codex-host-page', true],
    ['page-console', ['workbench', 'page', 'console', 'pages/jobs.html', '--levels', 'error,warning'], everywhere, 'cli-workbench-codex-host-page', true],
    ['page-check', ['workbench', 'page', 'check', 'pages/jobs.html', '--sizes', 'mobile,laptop'], everywhere, 'cli-workbench-codex-host-page', true],
    ['page-inspect', ['workbench', 'page', 'inspect', 'pages/jobs.html', '--selector', 'h1', '--properties', 'font-size,color'],
      everywhere, 'cli-workbench-codex-host-page', true],
    ['page-compare', ['workbench', 'page', 'compare', '--a', '{"page":"pages/jobs.html","size":"mobile"}', '--b', '{"page":"pages/jobs.html","size":"laptop"}'],
      everywhere, 'cli-workbench-codex-host-page', true],
    ['image-list', ['workbench', 'image', 'list', 'pages/jobs.html', '--sizes', 'mobile,laptop', '--json'], everywhere, 'cli-workbench-codex-host-image-list', true],
    ['homebrew-page-screenshot', ['/opt/homebrew/bin/workbench', 'page', 'screenshot', 'pages/jobs.html'], everywhere, 'cli-workbench-codex-host-page', true],
    ['cmd-page-check', ['workbench.cmd', 'page', 'check', 'pages/jobs.html'], everywhere, 'cli-workbench-codex-host-page', true],
    // Without the setting the copies are inactive.
    ['page-screenshot-unset', ['workbench', 'page', 'screenshot', 'pages/jobs.html', '--save'], everywhere, null, false],
    ['image-list-unset', ['workbench', 'image', 'list', 'pages/jobs.html'], everywhere, null, false],
    // Commands outside the exported families keep their decision without a copy.
    ['page-interact', ['workbench', 'page', 'interact', '--handle', 'pg_0123456789abcdef', '--steps', '[{"action":"click","target":{"selector":"button"}}]'],
      everywhere, null, true],
    ['page-start', ['workbench', 'page', 'start', 'pages/jobs.html', '--size', 'mobile'], everywhere, null, true],
    ['image-edit', ['workbench', 'image', 'edit', 'public/images/hero.png', '--steps', '[{"trim":{}}]', '--out', 'public/images/new.png'], everywhere, null, true],
    ['manager-status', ['workbench', 'manager', 'status'], everywhere, null, true],
    ['extension-launcher', ['/home/acme/.vscode/extensions/canonic.canonic-workbench-0.25.0-linux-x64/server/bin/linux-x64/workbench', 'page', 'screenshot', 'pages/jobs.html'],
      everywhere, null, true],
    // Nearby forms that must keep asking.
    ['page-screenshot-outside-project', ['workbench', 'page', 'screenshot', 'pages/jobs.html', '--project', '/outside/site'], ask, null, true],
    ['page-check-outside-config', ['workbench', 'page', 'check', 'pages/jobs.html', '--config=/outside/workbench.yaml'], ask, null, true],
    ['page-screenshot-binary', ['workbench', 'page', 'screenshot', 'pages/jobs.html', '--binary=/outside/workbench'], ask, null, true],
    ['page-sheet-build-version', ['workbench', 'page', 'sheet', 'pages/jobs.html', '--build-version', '9.9.9'], ask, null, true],
    ['image-list-outside-project', ['workbench', 'image', 'list', 'pages/jobs.html', '--project=/outside/site'], ask, null, true],
    ['mcp-setup', ['workbench', 'mcp', 'setup', '--agent', 'codex', '--yes'], ask, null, true],
    ['image-edit-outside', ['workbench', 'image', 'edit', 'public/images/hero.png', '--out=/outside/hero.png'], ask, null, true],
  ],
  testrun: [
    // Testrun's host-file check for `browser connect` decides these; it allows,
    // so Shield hands them to Codex under the exported prefix.
    ['browser-connect', ['testrun', 'browser', 'connect', '--engine', 'chrome', '--mode', 'headless', '--disposable-profile'],
      everywhere, 'cli-browser-connect-media-fixtures', true],
    ['browser-connect-media-inside', ['testrun', 'browser', 'connect', '--engine=chrome', '--microphone-fixture', 'fixtures/acme speech.wav'],
      everywhere, 'cli-browser-connect-media-fixtures', true],
    ['browser-disconnect', ['testrun', 'browser', 'disconnect'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['browser-cancel', ['testrun', 'browser', 'cancel'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['browser-status', ['testrun', 'browser', 'status', '--json'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['browser-list', ['testrun', 'browser', 'list'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['browser-doctor', ['testrun', 'browser', 'doctor'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['observe', ['testrun', 'observe'], everywhere, 'cli-testrun-codex-host-observe', true],
    ['observe-target', ['testrun', 'observe', '--target', 'browser:acme'], everywhere, 'cli-testrun-codex-host-observe', true],
    ['homebrew-browser-status', ['/opt/homebrew/bin/testrun', 'browser', 'status'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['exe-browser-disconnect', ['testrun.exe', 'browser', 'disconnect'], everywhere, 'cli-testrun-codex-host-browser', true],
    ['browser-status-unset', ['testrun', 'browser', 'status'], everywhere, null, false],
    ['observe-unset', ['testrun', 'observe'], everywhere, null, false],
    ['browser-send', ['testrun', 'browser', 'send', '{"operation":"context_cookies_read","context":"page:acme","limit":10}'], everywhere, null, true],
    ['act', ['testrun', 'act', '[{"action":"tap","x":10,"y":20}]'], everywhere, null, true],
    ['status', ['testrun', 'status'], everywhere, null, true],
    ['browser-connect-microphone-outside', ['testrun', 'browser', 'connect', '--engine=chrome', '--microphone-fixture=/outside/acme.wav'], ask, null, true],
    ['browser-connect-profile-outside', ['testrun', 'browser', 'connect', '--channel=msedge', '--borrowed-profile=/outside/profile'], ask, null, true],
    ['browser-connect-empty-path', ['testrun', 'browser', 'connect', '--engine', 'chrome', '--attachment-ca='], ask, null, true],
    ['browser-send-host-file', ['testrun', 'browser', 'send', '{"operation":"har_register","path":"/outside/acme.har"}'], ask, null, true],
    ['browser-fixture-outside', ['testrun', 'browser', 'fixture-register', '/outside/acme.png'], ask, null, true],
  ],
  hub: [
    ['workspace-list', ['hub', 'workspace', 'list'], everywhere, 'workspace-list-codex-host', true],
    ['workspace-list-json', ['hub', 'workspace', 'list', '--json'], everywhere, 'workspace-list-codex-host', true],
    ['workspace-show', ['hub', 'workspace', 'show', 'feature'], everywhere, 'workspace-show-codex-host', true],
    ['task-show', ['hub', 'task', 'show', '--json'], everywhere, 'workspace-show-codex-host', true],
    ['task-history', ['hub', 'task', 'history'], everywhere, 'task-history-codex-host', true],
    ['task-step-list', ['hub', 'task', 'step', 'list'], everywhere, 'task-step-list-codex-host', true],
    ['task-step-next', ['hub', 'task', 'step', 'next'], everywhere, 'task-step-list-codex-host', true],
    ['homebrew-workspace-list', ['/opt/homebrew/bin/hub', 'workspace', 'list'], everywhere, 'workspace-list-codex-host', true],
    ['exe-task-show', ['hub.exe', 'task', 'show'], everywhere, 'workspace-show-codex-host', true],
    ['workspace-list-unset', ['hub', 'workspace', 'list'], everywhere, null, false],
    ['task-show-unset', ['hub', 'task', 'show'], everywhere, null, false],
    // The source rules' other words keep their decision without a copy.
    ['operation-list', ['hub', 'operation', 'list'], everywhere, null, true],
    ['agent-show', ['hub', 'agent', 'show', 'reviewer'], everywhere, null, true],
    ['status', ['hub', 'status'], everywhere, null, true],
    ['task-note-add', ['hub', 'task', 'note', 'add', 'Checked the build.'], routine, null, true],
    ['task-step-remove', ['hub', 'task', 'step', 'remove', '2'], routine, null, true],
    ['workspace-prepare', ['hub', 'workspace', 'prepare', 'feature'], routine, null, true],
    ['workspace-create', ['hub', 'workspace', 'create', 'feature'], null, null, true],
    ['workspace-remove', ['hub', 'workspace', 'remove', 'feature'], null, null, true],
    ['doctor', ['hub', 'doctor'], null, null, true],
  ],
  gate: [
    ['status', ['gate', 'status'], everywhere, 'status-codex-host', true],
    ['status-json', ['gate', 'status', '--json'], everywhere, 'status-codex-host', true],
    ['diff', ['gate', 'diff'], everywhere, 'diff-codex-host', true],
    ['diff-json', ['gate', 'diff', '--json'], everywhere, 'diff-codex-host', true],
    ['homebrew-status', ['/opt/homebrew/bin/gate', 'status'], everywhere, 'status-codex-host', true],
    ['status-unset', ['gate', 'status'], everywhere, null, false],
    ['diff-unset', ['gate', 'diff'], everywhere, null, false],
    ['session-status', ['gate', 'session', 'status'], everywhere, null, true],
    ['status-outside-project', ['gate', 'status', '--project', '/outside/repo'], ask, null, true],
    ['diff-outside-project', ['gate', 'diff', '--project=/outside/repo'], ask, null, true],
    ['commit', ['gate', 'commit', '-m', 'Fix the build'], null, null, true],
    ['push', ['gate', 'push'], null, null, true],
    ['fetch', ['gate', 'fetch'], null, null, true],
    ['setup', ['gate', 'setup'], null, null, true],
  ],
};

export const variables = {
  workbench: 'codex_host_workbench_capture',
  testrun: 'codex_host_testrun_browser',
  hub: 'codex_host_hub_inspection',
  gate: 'codex_host_gate_status',
};
export const profiles = ['loose', 'recommended', 'strict'];

export function hostCase(name, [label, argv, , , enabled], profile, expected) {
  return {name: `${label}-${profile}`, profile, argv,
    ...(enabled ? {variables: {[variables[name]]: 'enabled'}} : {}), expected};
}

export function codexHostCases(name) {
  return {
    schema_version: 1,
    cases: profiles.flatMap((profile, index) => rows[name]
      .filter(([, , decisions]) => decisions)
      .map(row => hostCase(name, row, profile, row[2][index]))),
  };
}
