// Independent expected requests. Keep these explicit rather than importing the
// policy’s inventory or generating expectations from its decisions.
const target = {page: 'pages/jobs.html', space: 'acme', scenario: 'empty'};
export const requests = [
  ['view_show', {}],
  ['view_set', {target}],
  ['annotation_list', {}],
  ['config_show', {}],
  ['page_screenshot', {target, save: true, deviceScaleFactor: 3}],
  ['page_console', {target}],
  ['page_snapshot', {target, timeout: 3000}],
  ['page_check', {target, sizes: ['mobile','laptop']}],
  ['page_inspect', {target, selector: 'button'}],
  ['page_sheet', {target, sizes: ['mobile','laptop']}],
  ['page_compare', {a: target, b: {...target, scenario: 'loading'}}],
  ['page_start', {target}],
  ['page_list', {}],
  ['page_interact', {page: 'pg_acme', steps: [{action: 'click', target: {selector: 'button'}}]}],
  ['page_stop', {page: 'pg_acme'}],
  ['image_inspect', {file: 'public/images/hero.png'}, 'ask'],
  ['image_list', {target, sizes: ['mobile','laptop']}],
  ['image_edit', {file: 'public/images/hero.png', steps: [{trim: {}}], outputs: [{format: 'webp', densities: [1, 2]}],
    out: 'public/images/', replace: true}, 'ask'],
  ['docs_list', {}],
  ['docs_search', {query: 'scenarios'}],
  ['docs_read', {path: 'agent-tools.md'}],
];
export const profiles = ['loose', 'recommended', 'strict'];

export const cliRequests = [
  ['allow', ['--version']],
  ['allow', ['-V']],
  ['allow', ['--help']],
  ['allow', ['help', 'page', 'screenshot']],
  ['allow', ['page', '--help']],
  ['allow', ['page', 'screenshot', '-h']],
  ['allow', ['image', 'edit', '--help']],
  ['allow', ['spaces', '--help']],
  ['allow', ['start', '--help']],
  ['allow', ['future', 'command', '--help']],
  ['allow', ['start']],
  ['allow', ['start', '.', '--config=workbench.yaml', '--trace']],
  ['allow', ['start', '--capture-storage', 'captures', '--', 'site']],
  ['allow', ['init', '--project', '.', '--config', 'workbench.yaml']],
  ['allow', ['list', '--project=.']],
  ['allow', ['check', '--config', 'workbench.yaml']],
  ['allow', ['build', '--out=workbench-static']],
  ['allow', ['view', 'show', '--json']],
  ['allow', ['view', 'set', 'pages/jobs.html']],
  ['allow', ['annotation', 'list', '--limit', '10']],
  ['allow', ['config', 'show', '--problems']],
  ['allow', ['page', 'screenshot', 'pages/jobs.html', '--size', 'mobile', '--device-scale-factor', '3', '--save', '--json']],
  ['allow', ['page', 'console', 'pages/jobs.html', '--levels', 'error,warning', '--json']],
  ['allow', ['page', 'snapshot', 'pages/jobs.html', '--root', '#content', '--depth', '4', '--json']],
  ['allow', ['page', 'check', 'pages/jobs.html', '--sizes', 'mobile,laptop', '--json']],
  ['allow', ['page', 'inspect', 'pages/jobs.html', '--selector', 'h1', '--properties', 'font-size,color', '--json']],
  ['allow', ['page', 'sheet', 'pages/jobs.html', '--sizes', 'mobile,laptop', '--json']],
  ['allow', ['page', 'compare', '--a', '{"page":"pages/jobs.html","size":"mobile"}',
    '--b', '{"page":"pages/jobs.html","scenario":"loading","size":"mobile"}', '--json']],
  ['allow', ['page', 'start', 'pages/jobs.html', '--size', 'mobile', '--json']],
  ['allow', ['page', 'list', '--json']],
  ['allow', ['page', 'interact', '--handle', 'pg_0123456789abcdef', '--steps',
    '[{"action":"click","target":{"role":"button","name":"Show details"}}]', '--snapshot', '--json']],
  ['allow', ['page', 'stop', '--handle', 'pg_0123456789abcdef', '--json']],
  ['allow', ['image', 'inspect', '--project', '.', '--', 'public/images/hero.png']],
  ['allow', ['image', 'list', 'pages/jobs.html', '--sizes', 'mobile,laptop', '--json']],
  ['allow', ['image', 'edit', 'public/images/hero.png', '--steps', '[{"trim":{}}]', '--out', 'public/images/new.png']],
  ['allow', ['image', 'edit', 'public/images/hero.png', '--steps', '[{"trim":{}},{"fit":{"ratio":"16:9"}}]',
    '--outputs', '[{"format":"webp","width":320,"densities":[1,2]}]', '--out', 'public/images', '--replace']],
  ['allow', ['docs', 'list', '--limit', '10']],
  ['allow', ['docs', 'search', 'screenshot', '--path', 'agent-tools.md']],
  ['allow', ['docs', 'read', 'agent-tools.md', '--json']],
  ['allow', ['docs', 'search', '--', '--project']],
  ['allow', ['manager', 'status', '--project=.']],
  ['allow', ['manager', 'stop']],
  ['allow', ['manager', 'drain']],
  ['allow', ['mcp', 'serve']],
  ['allow', ['mcp', 'serve', '--check']],
  ['allow', ['mcp', 'serve', '--project=.', '--config=workbench.yaml']],
  ['allow', ['mcp', 'setup', '--scope=user', '--agent', 'codex', '--dry-run']],
  ['allow', ['mcp', 'setup', '-h']],
  ['allow', ['hook', 'user-prompt']],
  ['allow', ['spaces', '.']],
  ['allow', ['config', 'resolve', '.']],
  ['allow', ['serve', '--help']],
  ['allow', ['index', '--help']],
  ['allow', ['future-command', '--format=plain']],
  ['ask', ['start', '/outside/site']],
  ['ask', ['start', '.', '--', '/outside/site']],
  ['ask', ['start', '--capture-storage=/outside/profiles']],
  ['ask', ['start', '--binary=/outside/workbench']],
  ['ask', ['start', '--browser-runtime', './custom-browser']],
  ['ask', ['start', '--build-version', '9.9.9']],
  ['ask', ['manager', 'run', '--project', '.', '--build-version=9.9.9']],
  ['ask', ['check', '--project=/outside/site']],
  ['ask', ['check', '--project']],
  ['ask', ['list', '--config=/outside/workbench.yaml']],
  ['ask', ['check', '--product', './alternate-product']],
  ['ask', ['build', '--out', '/outside/site']],
  ['ask', ['init', '--config=/outside/workbench.yaml']],
  ['ask', ['mcp', 'serve', '--config=/outside/workbench.yaml']],
  ['ask', ['mcp', 'setup']],
  ['ask', ['mcp', 'setup', '--agent', 'codex', '--yes']],
  ['ask', ['mcp', 'setup', '--agent', 'codex', '--scope', 'user', '--reset-tool-permissions', '--yes']],
  ['ask', ['mcp', 'setup', '--', '--dry-run']],
  ['ask', ['config', 'resolve', '/outside/site']],
  ['ask', ['spaces', '/outside/site']],
  ['ask', ['image', 'inspect', '--', '/outside/hero.png']],
  ['ask', ['image', 'edit', 'public/images/hero.png', '--out=/outside/hero.png']],
  ['ask', ['image', 'edit', 'public/images/hero.png', '--steps=@recipe.yaml']],
  ['ask', ['image', 'edit', 'public/images/hero.png', '--outputs', '@/outside/outputs.json']],
  ['ask', ['image', 'edit', 'public/images/hero.png', '--steps', '[{"mask":{"file":"/outside/mask.png"}}]']],
  ['ask', ['image', 'edit', 'public/images/hero.png', '--steps', String.raw`[{"\u006dask":{"file":"/outside/mask.png"}}]`]],
  ['ask', ['host']],
  ['ask', ['index']],
];

// Retired forms retain their decisions without counting as current CLI examples.
export const retainedCliRequests = [
  ['ask', ['serve', '--root', '.', '--product', './workbench-product', '--handoff']],
];

const installedLaunchers = [
  'workbench.cmd', 'workbench.exe', '/usr/bin/workbench', '/usr/local/bin/workbench', '/opt/homebrew/bin/workbench',
  '/Users/acme/.local/bin/workbench', '/home/acme/.local/bin/workbench', String.raw`C:\Users\Acme\.local\bin\workbench.cmd`,
  '/Users/Acme Dev/.vscode/extensions/canonic.canonic-workbench-0.24.0/server/bin/darwin-arm64/workbench',
  '/Users/Acme Dev/.vscode/extensions/canonic.canonic-workbench-0.25.0/server/bin/darwin-x64/workbench',
  '/home/acme/.vscode/extensions/canonic.canonic-workbench-0.24.0-linux-x64/server/bin/linux-x64/workbench',
  String.raw`C:\Users\Acme\.vscode\extensions\canonic.canonic-workbench-0.24.0\server\bin\win32-x64\workbench.exe`,
];

export function mcpCase(name, profile, tool, {
  args = {}, expected = 'allow', server = 'workbench',
  transport = {type: 'defaults', pack: 'canonic/workbench', integration: 'workbench'},
} = {}) {
  return {name, profile, mcp: {[server]: {transport, agents: {codex: server}, packs: {'canonic/workbench': 'workbench'}}},
    input: {kind: 'mcp', server, tool, arguments: args, original_input: {}}, expected};
}

export function workbenchCases() {
  const cases = [];
  for (const profile of profiles) {
    for (const [tool, arguments_, expected = 'allow'] of requests) {
      for (const [variant, args] of [['request', arguments_], ['empty', {}], ['malformed', {target: 42, page: null, steps: 'invalid'}]]) {
        cases.push(mcpCase(`${tool}-${variant}-${profile}`, profile, tool, {args, expected}));
      }
    }
    for (const tool of ['future_tool','current_view','workbench_docs_read','page_interact_shell','VIEW_SHOW']) {
      cases.push(mcpCase(`unknown-${tool}-${profile}`, profile, tool));
    }
    for (const command of ['workbench', ...installedLaunchers]) {
      const transport = {type: 'stdio', command, args: ['mcp','serve'], env: {}};
      cases.push(mcpCase(`transport-${cases.length}-${profile}`, profile, 'page_interact', {transport}));
    }
    cases.push(mcpCase(`alias-${profile}`, profile, 'view_set', {server: 'canvas', args: {target}}));
    for (const [expected, args] of cliRequests) {
      cases.push({name: `cli-${cases.length}-${profile}`, profile, argv: ['workbench', ...args], expected});
    }
    for (const [expected, args] of retainedCliRequests) {
      cases.push({name: `cli-retained-${cases.length}-${profile}`, profile, argv: ['workbench', ...args], expected});
    }
    for (const [label, source, expected] of [
      ['version', 'workbench --version', 'allow'],
      ['build', 'workbench build --out=workbench-static', 'allow'],
      ['external-output', 'workbench build --out=/outside/site', 'ask'],
    ]) {
      cases.push({name: `shell-${label}-${profile}`, profile, expected,
        input: {kind: 'shell', source, dialect: 'posix', dialect_version: null, original_input: {}}});
    }
    for (const command of installedLaunchers) {
      cases.push({name: `cli-launcher-${cases.length}-${profile}`, profile, argv: [command, '--version'], expected: 'allow'});
      cases.push({name: `cli-launcher-check-${cases.length}-${profile}`, profile,
        argv: [command, 'check', '--project', 'site'], expected: 'allow'});
      cases.push({name: `cli-launcher-boundary-${cases.length}-${profile}`, profile,
        argv: [command, 'build', '--out=/outside/site'], expected: 'ask'});
    }
    for (const command of ['/tmp/forged/workbench', './workbench', 'workbench-evil',
      '/Users/acme/.vscode/extensions/example.workbench-0.24.0/server/bin/darwin-arm64/workbench',
      '/tmp/canonic.canonic-workbench-0.24.0/server/bin/linux-x64/workbench']) {
      cases.push({name: `cli-foreign-${cases.length}-${profile}`, profile, argv: [command, '--version'], expected: 'ask'});
    }
  }
  return {schema_version: 1, cases};
}
