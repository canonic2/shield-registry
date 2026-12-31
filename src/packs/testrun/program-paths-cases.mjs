// Independent expected decisions for Testrun 0.3.3 path checks and option
// parsing fixes (reviewed against Testrun 0.32.0):
// - MCP `suite_run` and `snapshot_accept` check `/config` against read roots.
// - CLI and MCP program `connect` check `--root`/`/root` (write) and
//   `--config`/`/config` (read).
// - `--help` / `-h` consumed as a value of a `connect` or `act` option does
//   not bypass `program_connections: ask` or `program_input: ask`.
import {settingCases} from '../shared/action-settings.mjs';
import {binding} from './trusted-cases.mjs';

const mcp = (tool, args) => ({mcp: binding(), input: {kind: 'mcp', server: 'testrun', tool, arguments: args, original_input: {}}});
const executables = [['bare', 'testrun'], ['windows', 'testrun.exe'], ['home', '/home/acme/.local/bin/testrun']];
const cli = rows => executables.flatMap(([kind, executable]) =>
  rows.map(([name, args, result]) => [`${kind}-${name}`, {argv: [executable, ...args]}, result]));

export const programPathCases = settingCases('program-paths', ['program_connections', 'program_input', 'suite_runs', 'snapshot_updates'], {
  follows: [
    ...cli([
      ['connect-root-in-project', ['connect', '--kind', 'command', '--root', '.', '--config', 'testrun.yml', '--program', 'acme'], 'program_connections'],
      ['connect-stdin-help-value', ['connect', '--kind', 'command', '--program', 'acme', '--stdin', '--help'], 'program_connections'],
      ['connect-program-help-value', ['connect', '--kind', 'command', '--program', '--help'], 'program_connections'],
      ['connect-env-short-help-value', ['connect', '--kind', 'command', '--program', 'acme', '--env', '-h'], 'program_connections'],
      ['act-action-id-help-value', ['act', '--target', 'terminal:1', '--action-id', '--help', '[{"action":"type","text":"hi"}]'], 'program_input'],
      ['act-profile-short-help-value', ['act', '--target', 'terminal:1', '--profile', '-h', '[{"action":"type","text":"hi"}]'], 'program_input'],
    ]),
    ['mcp-suite-config-in-project', mcp('suite_run', {root: '.', config: 'testrun.yml'}), 'suite_runs'],
    ['mcp-snapshot-config-in-project', mcp('snapshot_accept', {root: '.', config: 'testrun.yml'}), 'snapshot_updates'],
    ['mcp-connect-program-in-project', mcp('connect', {kind: 'command', root: '.', config: 'testrun.yml', program: 'acme'}), 'program_connections'],
  ],
  always: [
    ...cli([
      ['connect-root-outside', ['connect', '--kind', 'command', '--root', '/outside/acme', '--program', 'acme'], 'ask'],
      ['connect-root-outside-equals', ['connect', '--kind', 'command', '--root=/outside/acme', '--program', 'acme'], 'ask'],
      ['connect-config-outside', ['connect', '--kind', 'command', '--config', '/outside/testrun.yml', '--program', 'acme'], 'ask'],
      ['connect-config-outside-equals', ['connect', '--kind', 'command', '--config=/outside/testrun.yml', '--program', 'acme'], 'ask'],
      ['connect-real-help', ['connect', '--kind', 'command', '--help'], 'allow'],
      ['connect-real-help-short', ['connect', '--kind', 'command', '-h'], 'allow'],
      ['act-real-help', ['act', '--target', 'terminal:1', '--help'], 'allow'],
      ['act-real-help-short', ['act', '--target', 'terminal:1', '-h'], 'allow'],
      ['snapshot-goal-outside', ['snapshot', 'accept', '/outside/goals/login.md'], 'ask'],
    ]),
    ['mcp-suite-config-outside', mcp('suite_run', {root: '.', config: '/outside/testrun.yml'}), 'ask'],
    ['mcp-snapshot-config-outside', mcp('snapshot_accept', {root: '.', config: '/outside/testrun.yml'}), 'ask'],
    ['mcp-snapshot-goal-outside', mcp('snapshot_accept', {root: '.', goals: ['/outside/goals/login.md']}), 'ask'],
    ['mcp-connect-root-outside', mcp('connect', {kind: 'command', root: '/outside/acme', program: 'acme'}), 'ask'],
    ['mcp-connect-config-outside', mcp('connect', {kind: 'command', config: '/outside/testrun.yml', program: 'acme'}), 'ask'],
    ['mcp-project-start-root-outside', mcp('project_start', {root: '/outside/acme'}), 'ask'],
  ],
});
