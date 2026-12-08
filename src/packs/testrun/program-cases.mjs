// Independent expectations for both existing Testrun work and new executable inputs.
import {binding} from './trusted-cases.mjs';

const cwd = '/workspace/acme';
const argv = (arguments_, executable = 'testrun') => ({
  argv: [executable, ...arguments_],
});
const mcp = (tool, arguments_) => ({
  mcp: binding(),
  input: {kind: 'mcp', server: 'testrun', tool, arguments: arguments_, original_input: {}},
});
const examples = [
  ['device-connect', argv(['connect', '--target', 'android:acme']), 'allow'],
  ['browser-connect', argv(['browser', 'connect', '--engine', 'chrome']), 'allow'],
  ['terminal-connect', argv(['--json', 'connect', '--kind=terminal', '--program', '/workspace/acme/tool']), 'ask'],
  ['command-connect-home', argv(['connect', '--program', '/workspace/acme/tool', '--kind', 'command'], '/home/acme/.local/bin/testrun'), 'ask'],
  ['program-act-leading-target', argv(['--target', 'terminal:one', 'act', '{"action":"type","text":"hello"}']), 'ask'],
  ['program-act-final-target', argv(['act', '{"action":"type","text":"hello"}', '--target=terminal:one']), 'ask'],
  ['device-act', argv(['--target', 'android:acme', 'act', '{"action":"tap","point":{"x":0.5,"y":0.5}}']), 'allow'],
  ['save-goal', argv(['disconnect', '--target', 'terminal:one', '--save-goal', 'acme.goal']), 'ask'],
  ['suite-run', argv(['--json', 'suite', 'run']), 'ask'],
  ['snapshot-accept', argv(['snapshot', 'accept']), 'ask'],
  ['mcp-mobile', mcp('connect', {targetId: 'android:acme'}), 'allow'],
  ['mcp-http-target', mcp('connect', {kind:'mcp', url:'https://example.com/mcp'}), 'ask'],
  ['mcp-program-act', mcp('act', {targetId: 'mcp:one', actions:[{action:'mcp_list', what:'tools'}]}), 'ask'],
  ['mcp-program-close', mcp('disconnect', {targetId: 'terminal:one'}), 'allow'],
  ['mcp-save-goal', mcp('disconnect', {targetId: 'terminal:one', saveGoal: 'acme.goal'}), 'ask'],
  ['mcp-suite-run', mcp('suite_run', {root: cwd}), 'ask'],
  ['mcp-snapshot-accept', mcp('snapshot_accept', {root: cwd}), 'ask'],
];

export const programCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile =>
    examples.map(([id, request, expected]) => ({name: `program-${id}-${profile}`, profile, ...request, expected}))),
};
