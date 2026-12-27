import {bothForms, shell} from '../shared/allow-by-default.mjs';

export const testsNowAllowed = [
  'host-node-tests: without opt-in',
  'host-node-tests: shell chain',
  'project-node-tests: defaults ask',
  'project-node-tests: host access alone asks',
];

const test = 'scripts/node-project-tests.test.mjs';
const runs = bothForms([
  ['discover', 'node --test'],
  ['file', `node --test --test-concurrency=2 ${test}`],
  ['absolute', `/usr/local/bin/node --test ${test}`],
]);
export const projectTestCases = {schema_version: 2, cases: [
  ...runs.flatMap(([name, request]) => [
    {name: `tests-default-${name}`, ...request, expected: 'allow'},
    ...[
      ['enabled', {project_node_tests: 'enabled'}, 'allow'],
      ['ask', {project_node_tests: 'ask'}, 'ask'],
      ['host', {project_node_tests: 'ask', codex_host_node_tests: 'enabled'}, 'ask'],
      ['legacy', {project_node_tests: 'ask', host_node_tests: 'enabled'}, 'ask'],
    ].map(([variant, settings, expected]) => ({name: `tests-${variant}-${name}`, ...request, settings, expected})),
  ]),
  ...bothForms([
    ['external', 'node --test ../external.test.mjs'],
    ['protected', 'node --test .git/hooks/test.mjs'],
    ['options', 'node --test --import=./loader.mjs'],
  ]).map(([name, request]) => ({name: `tests-default-${name}`, ...request, expected: 'ask'})),
  ...[
    ['outside', 'node --test ../other.test.mjs'],
    ['missing', 'node --test missing.test.mjs'],
    ['folder', 'node --test scripts'],
    ['glob', "node --test 'scripts/*.test.mjs'"],
    ['preload', `node --test --import ${test}`],
    ['environment', `NODE_OPTIONS=--require=${test} node --test`],
  ].map(([name, source]) => ({name: `tests-default-${name}`, ...shell(source), expected: 'ask'})),
]};
