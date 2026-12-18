// Independent expectations for input sent to a connected program. QA of a CLI
// connects it as a command or terminal target, then types into it and presses
// keys; that input is the test, so it is Allow unless `program_input: ask`.
// Connecting the program, saving a goal, running suites and accepting
// snapshots keep their reviews with either value.
import {binding} from './trusted-cases.mjs';

const typeHello = '{"action":"type","text":"hello"}';
const mcp = (tool, arguments_) => ({
  mcp: binding(),
  input: {kind: 'mcp', server: 'testrun', tool, arguments: arguments_, original_input: {}},
});

// Requests that 0.2.24 asked about.
export const inputForms = [
  ['cli-leading-target', ['--target', 'terminal:one', 'act', typeHello]],
  ['cli-final-target', ['act', typeHello, '--target=terminal:one']],
  ['cli-target', ['act', '--target', 'terminal:one', typeHello]],
  ['cli-text-help', ['act', '--target', 'terminal:one', '{"action":"type","text":"--help"}']],
  ['cli-command', ['--json', 'act', '--target', 'command:one', '[{"action":"press","keys":["Enter"]}]']],
  ['cli-mcp', ['act', '--target', 'mcp:one', '{"action":"mcp_list","what":"tools"}']],
];

export const mcpInputForms = [
  // The request that prompted this release, from QA of a CLI under test.
  ['mcp-terminal-command-line', {targetId: 'terminal:752d6de0-d5b4-4b9b-a703-dd35d47db581', actions: [
    {action: 'type', text: '/workspace/acme/target/debug/acme init --project . --cache-dir .acme/cache'},
    {action: 'press', keys: ['Enter']},
  ]}],
  ['mcp-terminal-keys', {targetId: 'terminal:one', actions: [{action: 'press', keys: ['Control', 'c']}]}],
  ['mcp-command', {targetId: 'command:one', actions: [{action: 'type', text: 'y\n'}]}],
  ['mcp-program', {targetId: 'mcp:one', actions: [{action: 'mcp_list', what: 'tools'}]}],
];

// Reviews this release keeps.
const reviewed = [
  ['terminal-connect', ['connect', '--kind', 'terminal', '--program', '/workspace/acme/tool']],
  ['command-connect', ['connect', '--kind=command', '--program', '/workspace/acme/tool']],
  ['save-goal', ['disconnect', '--target', 'terminal:one', '--save-goal', 'acme.goal']],
  ['suite-run', ['suite', 'run']],
];
const mcpReviewed = [
  ['mcp-save-goal', mcp('disconnect', {targetId: 'terminal:one', saveGoal: 'acme.goal'})],
  ['mcp-suite-run', mcp('suite_run', {root: '/workspace/acme'})],
];

const executables = [['bare', 'testrun'], ['windows', 'testrun.exe'], ['home', '/home/acme/.local/bin/testrun']];

// The default, the explicit default and the review. Unset means the declared
// default, `allow`.
export const settingForms = [
  ['default', undefined, 'allow'],
  ['allow', {program_input: 'allow'}, 'allow'],
  ['ask', {program_input: 'ask'}, 'ask'],
];
const withSettings = settings => settings ? {settings} : {};

export const programInputCases = {
  schema_version: 2,
  cases: settingForms.flatMap(([form, settings, inputDecision]) => [
    ...executables.flatMap(([kind, executable]) => [
      ...inputForms.map(([id, args]) =>
        ({name: `input-${form}-${kind}-${id}`, argv: [executable, ...args], ...withSettings(settings), expected: inputDecision})),
      ...reviewed.map(([id, args]) =>
        ({name: `input-${form}-${kind}-ask-${id}`, argv: [executable, ...args], ...withSettings(settings), expected: 'ask'})),
    ]),
    ...mcpInputForms.map(([id, arguments_]) =>
      ({name: `input-${form}-${id}`, ...mcp('act', arguments_), ...withSettings(settings), expected: inputDecision})),
    ...mcpReviewed.map(([id, request]) =>
      ({name: `input-${form}-ask-${id}`, ...request, ...withSettings(settings), expected: 'ask'})),
  ]),
};
