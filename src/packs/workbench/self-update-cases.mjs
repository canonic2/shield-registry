// Independent expected decisions for Workbench 0.32.0: `workbench update`,
// `workbench manager run --private`, `workbench mcp __worker`, and standalone
// installer paths.
const connection = command => ({
  workbench: {
    transport: {type: 'stdio', command, args: ['mcp', 'serve']},
    agents: {codex: 'workbench'},
    packs: {'canonic/workbench': 'workbench'},
  },
});

const unixStandalone = '/Users/acme/.local/share/workbench/releases/workbench-0.32.0-aarch64-apple-darwin/bin/workbench';
const linuxStandalone = '/home/acme/.local/share/workbench/releases/workbench-0.32.0-x86_64-unknown-linux-gnu/bin/workbench';
const windowsStandalone = 'C:\\Users\\acme\\AppData\\Local\\Canonic\\Workbench\\releases\\workbench-0.32.0-x86_64-pc-windows-msvc\\bin\\workbench.exe';

const cli = [
  // `workbench update` downloads and replaces the installed executable.
  ['update-install', ['update'], 'ask'],
  ['update-install-json', ['update', '--json'], 'ask'],
  ['update-separator-check', ['update', '--', '--check'], 'ask'],
  ['update-separator-help', ['update', '--', '--help'], 'ask'],
  ['update-unknown-flag', ['update', '--check', '--force'], 'ask'],
  ['update-extra-operand', ['update', '--check', 'extra'], 'ask'],
  ['update-check', ['update', '--check'], 'allow'],
  ['update-check-json', ['update', '--check', '--json'], 'allow'],
  ['update-help', ['update', '--help'], 'allow'],
  ['update-help-short', ['update', '-h'], 'allow'],
  ['help-update', ['help', 'update'], 'allow'],
  // `workbench manager run --private` reads arbitrary JSON requests on stdin.
  ['manager-run-private', ['manager', 'run', '--private'], 'ask'],
  ['manager-run-private-open', ['manager', 'run', '--private', '--open', '--handoff'], 'ask'],
  ['manager-run-private-help', ['manager', 'run', '--private', '--help'], 'allow'],
  ['manager-run-private-help-short', ['manager', 'run', '--private', '-h'], 'allow'],
  ['manager-run-project', ['manager', 'run', '--project', '.'], 'allow'],
  ['manager-run-outside-project', ['manager', 'run', '--project', '/outside/acme'], 'ask'],
  // `workbench mcp __worker` connects to a caller-supplied IPC root.
  ['mcp-worker', ['mcp', '__worker', '/tmp/workbench-root', '1234', '1'], 'ask'],
  ['mcp-worker-bare', ['mcp', '__worker'], 'ask'],
  ['mcp-worker-help', ['mcp', '__worker', '--help'], 'allow'],
  ['mcp-worker-help-short', ['mcp', '__worker', '-h'], 'allow'],
  // Retired `workbench host` stays reviewed as a safeguard for <=0.27.0.
  ['legacy-host', ['host'], 'ask'],
  ['legacy-host-help', ['host', '--help'], 'allow'],
];

const standaloneCli = [
  ['unix-standalone-config-show', [unixStandalone, 'config', 'show'], 'allow'],
  ['unix-standalone-update', [unixStandalone, 'update'], 'ask'],
  ['unix-standalone-update-check', [unixStandalone, 'update', '--check'], 'allow'],
  ['unix-standalone-outside-project', [unixStandalone, 'config', 'show', '--project', '/outside/acme'], 'ask'],
  ['linux-standalone-config-show', [linuxStandalone, 'config', 'show'], 'allow'],
  ['linux-standalone-update', [linuxStandalone, 'update'], 'ask'],
  ['windows-standalone-config-show', [windowsStandalone, 'config', 'show'], 'allow'],
  ['windows-standalone-update', [windowsStandalone, 'update'], 'ask'],
  ['windows-standalone-update-check', [windowsStandalone, 'update', '--check'], 'allow'],
  ['windows-standalone-outside-project', [windowsStandalone, 'config', 'show', '--project', '/outside/acme'], 'ask'],
];

export const selfUpdateCases = {
  schema_version: 2,
  cases: [
    ...cli.map(([name, args, expected]) => ({name: `cli-${name}`, argv: ['workbench', ...args], expected})),
    ...standaloneCli.map(([name, argv, expected]) => ({name: `cli-${name}`, argv, expected})),
    {
      name: 'mcp-unix-standalone-config-show',
      mcp: connection(unixStandalone),
      input: {kind: 'mcp', server: 'workbench', tool: 'config_show', arguments: {}, original_input: {}},
      expected: 'allow',
    },
    {
      name: 'mcp-windows-standalone-config-show',
      mcp: connection(windowsStandalone),
      input: {kind: 'mcp', server: 'workbench', tool: 'config_show', arguments: {}, original_input: {}},
      expected: 'allow',
    },
  ],
};
