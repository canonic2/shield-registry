// Independent expectations for acting on several items in one call. Testrun
// 0.27.0 accepts `paths` and `targetIds` arrays on `app_install` and several
// operands on `app install`. Every named file must be inside the approved read
// roots; one outside asks. IDs and application names are not host files.
// Fixtures run with the registry checkout as project and read root.
import {binding} from './trusted-cases.mjs';

const many = (count, last) => [...Array.from({length: count - 1}, (_, index) => `build/acme-${index}.apk`), last];

export const mcpForms = [
  ['paths-inside', 'app_install', {paths: ['build/acme.apk', 'build/acme-admin.apk'], replace: true}, 'allow'],
  ['paths-several-targets', 'app_install', {targetIds: ['simulator:one', 'simulator:two'], paths: ['build/acme.app']}, 'allow'],
  ['paths-first-outside', 'app_install', {paths: ['/outside/acme.apk', 'build/acme.apk']}, 'ask'],
  ['paths-last-outside', 'app_install', {paths: ['build/acme.apk', '/outside/acme.apk']}, 'ask'],
  ['paths-escape', 'app_install', {paths: ['build/acme.apk', '../outside/acme.apk']}, 'ask'],
  // 64 is the most Testrun accepts in one call.
  ['paths-most-inside', 'app_install', {paths: many(64, 'build/acme.apk')}, 'allow'],
  ['paths-most-outside', 'app_install', {paths: many(64, '/outside/acme.apk')}, 'ask'],
  ['paths-not-text', 'app_install', {paths: ['build/acme.apk', 7]}, 'ask'],
  ['paths-not-array', 'app_install', {paths: '/outside/acme.apk'}, 'ask'],
  ['path-inside', 'app_install', {targetIds: ['simulator:one', 'simulator:two'], path: 'build/acme.app'}, 'allow'],
  ['path-outside', 'app_install', {targetIds: ['simulator:one', 'simulator:two'], path: '/outside/acme.app'}, 'ask'],
  ['artifact', 'app_install', {targetIds: ['simulator:one', 'simulator:two'], artifactRef: 'acme-artifact'}, 'allow'],
  ['uninstall', 'app_uninstall', {appIds: ['com.example.acme', 'com.example.admin']}, 'allow'],
  ['connect', 'connect', {targetIds: ['simulator:one', 'simulator:two'], boot: true}, 'allow'],
  ['recordings', 'recording_stop', {recordingIds: ['one', 'two']}, 'allow'],
  ['project-names', 'project_show', {root: '.', projects: ['acme', 'admin']}, 'allow'],
  ['project-names-root-outside', 'project_show', {root: '/outside/acme', projects: ['acme', 'admin']}, 'ask'],
];

export const cliForms = [
  ['operands-inside', ['app', 'install', 'build/acme.apk', 'build/acme-admin.apk', '--replace'], 'allow'],
  ['operands-first-outside', ['app', 'install', '/outside/acme.apk', 'build/acme.apk'], 'ask'],
  ['operands-last-outside', ['app', 'install', 'build/acme.apk', '/outside/acme.apk'], 'ask'],
  ['targets-inside', ['--target', 'simulator:one', '--target', 'simulator:two', 'app', 'install', 'build/acme.app'], 'allow'],
  ['targets-outside', ['app', 'install', '--target', 'simulator:one', '--target', 'simulator:two', '/outside/acme.app'], 'ask'],
  ['uninstall', ['app', 'uninstall', 'com.example.acme', 'com.example.admin'], 'allow'],
  ['preview-stop', ['preview', 'stop', 'one', 'two'], 'allow'],
];

const executables = [['bare', 'testrun'], ['windows', 'testrun.exe'], ['home', '/home/acme/.local/bin/testrun']];

export const installPathCases = {
  schema_version: 2,
  cases: [
    ...mcpForms.map(([id, tool, arguments_, expected]) => ({name: `several-mcp-${id}`, mcp: binding(),
      input: {kind: 'mcp', server: 'testrun', tool, arguments: arguments_, original_input: {}}, expected})),
    ...executables.flatMap(([kind, executable]) => cliForms.map(([id, args, expected]) =>
      ({name: `several-cli-${kind}-${id}`, argv: [executable, ...args], expected}))),
  ],
};
