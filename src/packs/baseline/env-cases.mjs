// Independent decisions for Baseline 0.21.25 `env NAME=value COMMAND`: the
// variables are free, and the command keeps its own decision.
// A string is a Bash command, an array an argv.
//
// Shield looks behind `env` only in shell commands. In a bare argv it sees one
// program, `env`, as it does for `timeout` or `nohup`, so the launched command
// is not decided there.
const rows = [
  ['unknown-program', 'env ACME_LOGS=/tmp/acme-logs acme test', 'allow'],
  ['read', 'env ACME_MODE=1 ls README.md', 'allow'],
  ['several', 'env ACME_MODE=1 ACME_LOGS=logs ACME_EMPTY= PORT=3000 acme dev --port 3000', 'allow'],
  ['value-with-equals', 'env ACME_FLAGS=--mode=fast acme test', 'allow'],
  ['lowercase', 'env acme_mode=1 acme test', 'allow'],
  ['absolute-env', '/usr/bin/env ACME_MODE=1 acme test', 'allow'],
  ['pipeline', 'env ACME_MODE=1 acme test 2>&1 | tail -5', 'allow'],

  // The launched command keeps its decision.
  ['rm-root', 'env ACME_MODE=1 rm -rf /', 'deny'],
  ['read-outside-bare', 'cat /outside/acme', 'deny'],
  ['read-outside', 'env ACME_MODE=1 cat /outside/acme', 'deny'],
  ['timeout-rm', 'timeout 5 env ACME_MODE=1 rm -rf /', 'deny'],
  ['nohup-rm', 'nohup env ACME_MODE=1 rm -rf /', 'deny'],
  ['nice-rm', 'nice env ACME_MODE=1 rm -rf /', 'deny'],
  ['time-rm', 'time env ACME_MODE=1 rm -rf /', 'deny'],
  ['command-rm', 'command env ACME_MODE=1 rm -rf /', 'deny'],
  ['exec-rm', 'exec env ACME_MODE=1 rm -rf /', 'deny'],
  ['find-exec-rm', 'find . -exec env ACME_MODE=1 rm -rf / \\;', 'deny'],
  ['xargs-rm', 'ls | xargs env ACME_MODE=1 rm -rf', 'ask'],
  ['expansion-rm', 'env ACME_MODE="$MODE" rm -rf /', 'ask'],
  ['expansion-command', 'env ACME_MODE=1 $COMMAND', 'ask'],
  ['chdir-rm', 'env -C / ACME_MODE=1 rm -rf /', 'deny'],
  ['shell-code', "env ACME_MODE=1 bash -c 'acme'", 'ask'],
  ['sudo', 'env ACME_MODE=1 sudo acme', 'ask'],
  ['nested-env', 'env ACME_MODE=1 env OTHER=1 rm -rf /', 'deny'],

  // These variables choose code to run.
  ['path', 'env PATH=/tmp/acme acme test', 'ask'],
  ['loader', 'env DYLD_INSERT_LIBRARIES=/tmp/acme.dylib acme test', 'ask'],
  ['loader-second', 'env ACME_MODE=1 LD_PRELOAD=/tmp/acme.so acme test', 'ask'],
  ['home', 'env HOME=/tmp/acme acme test', 'ask'],

  // With no command, env prints every variable, secrets included.
  ['dump', ['env'], 'deny'],
  ['dump-after-assignment', 'env ACME_MODE=1', 'ask'],
  ['dump-after-assignments', 'env ACME_MODE=1 OTHER=2', 'ask'],
  // `-S` splits a string into a command.
  ['split-string', "env -S 'rm -rf /'", 'ask'],
];

const input = command => Array.isArray(command)
  ? {kind: 'argv', executable: command[0], arguments: command.slice(1), original_input: {}}
  : {kind: 'shell', dialect: 'bash', dialect_version: null, source: command, original_input: {}};
export const envCases = {schema_version: 2,
  cases: rows.map(([name, command, expected]) => ({name: `env-${name}`, expected, input: input(command)}))};
