// Expected decisions for `node FILE`, written from the reported requests rather
// than from the rules. Fixtures know one approved folder, the project; the test
// checks the session scratchpad through Shield's hook.
const rows = [
  ['project', ['node', 'tools/check.mjs', 'status'], 'allow'],
  ['project-dot', ['node', './tools/check.mjs'], 'allow'],
  ['outside', ['node', '/outside/check.mjs', 'status'], 'ask'],
  ['parent', ['node', '../outside/check.mjs'], 'ask'],
  ['inline', ['node', '-e', '1'], 'ask'],
  ['preload', ['node', '--import', '/outside/preload.mjs', 'tools/check.mjs'], 'ask'],
];

export const workingScriptCases = {schema_version: 2,
  cases: rows.map(([name, argv, expected]) => ({name: `working-script-${name}`, argv, expected}))};

/**
 * Commands and their decisions through the hook. `scratch` is in the agent's
 * temporary folder and `outside` is a script in no approved folder.
 */
export const hookRows = ({scratch, outside}) => [
  [`node ${scratch}/scan.mjs`, 'allow'],
  [`node ${scratch}/scan.mjs src --json`, 'allow'],
  [`cd ${scratch} && node scan.mjs`, 'allow'],
  ['node tools/check.mjs status', 'allow'],
  [`node ${outside}`, 'ask'],
  [`node ${scratch}/link.mjs`, 'ask'],
  [`node ${scratch}/missing.mjs`, 'ask'],
  [`node --import ${scratch}/scan.mjs ${scratch}/scan.mjs`, 'ask'],
  ['node -e 1', 'ask'],
];
