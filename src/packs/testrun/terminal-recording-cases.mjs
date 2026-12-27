import {binding} from './trusted-cases.mjs';

const cli = [
  ['recording', ['snapshot', 'render', 'acme.cast'], 'allow'],
  ['outside', ['snapshot', 'render', '/outside/acme.cast'], 'ask'],
  ['timed', ['--json', 'snapshot', 'render', '--at-ms=90', 'fixtures/one.cast'], 'allow'],
  ['timestamp', ['snapshot', 'render', '--at-ms', '5', '../acme.cast'], 'ask'],
  ['separator', ['snapshot', 'render', '--', '/outside/acme.cast'], 'ask'],
  ['extra', ['snapshot', 'render', 'demo.cast', '/outside/acme.cast'], 'ask'],
  ['terminal', ['--target', 'terminal:one', 'observe', '--screenshot'], 'allow'],
  ['command', ['--target', 'command:two', 'observe', '--screenshot'], 'allow'],
];

export const recordingCases = {
  schema_version: 2,
  cases: [
    ...['testrun', 'testrun.exe', '/home/acme/.local/bin/testrun'].flatMap((exe, index) =>
      cli.map(([name, args, expected]) => ({name: 'capture-' + index + '-' + name, argv: [exe, ...args], expected}))),
    ...['terminal', 'command'].map(kind => ({
      name: 'capture-mcp-' + kind, mcp: binding(), expected: 'allow',
      input: {kind: 'mcp', server: 'testrun', tool: 'observe',
        arguments: {targetId: kind + ':one', screenshot: true}, original_input: {}},
    })),
  ],
};
