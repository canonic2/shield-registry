// Independent profile expectations for #99. Project paths are exercised with
// real files in the focused suite, not paths on the contributor's machine.
const ask = ['ask', 'ask', 'ask'];
const routine = ['allow', 'allow', 'ask'];
const rows = [
  ['external', ['node', '/outside/check.mjs', 'status'], ask],
  ['inline', ['node', '-e', '1'], ask],
  ['preload', ['node', '--import', '/outside/preload.mjs', 'tools/check.mjs'], ask],
];
export const casesFor = entries => ({schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, i) =>
  entries.map(([name, argv, decisions]) => ({name: `absolute-script-${name}-${profile}`, profile, argv, expected: decisions[i]})))});
export const absoluteScriptCases = casesFor(rows);
export function projectRows(root, outside) {
  return [
    ['relative', ['node', 'tools/check.mjs', 'status'], routine],
    ['absolute', ['node', `${root}/tools/check.mjs`, 'status'], routine],
    ['absolute-dot', ['node', `${root}/tools/../tools/check.mjs`, 'status'], routine],
    ['space', ['node', `${root}/tools/check space.mjs`, 'status'], routine],
    ['script-arguments', ['node', `${root}/tools/check.mjs`, '--output', `${outside}/report.json`], routine],
    ['relative-link-outside', ['node', 'tools/link.mjs', 'status'], ask],
    ['absolute-link-outside', ['node', `${root}/tools/link.mjs`, 'status'], ask],
    ['absolute-outside', ['node', `${outside}/check.mjs`, 'status'], ask],
    ['absolute-preload', ['node', `${root}/tools/check.mjs`, '--import', `${outside}/check.mjs`], ask],
  ];
}
