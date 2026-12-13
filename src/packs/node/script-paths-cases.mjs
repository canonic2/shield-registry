// Independent expected decisions for Node 0.6.12 (issues #55, #73, #74, #76 and
// #83), in Loose, Recommended and Strict.
const routine = ['allow', 'allow', 'ask'];
const listing = ['allow', 'allow', 'allow'];
const review = ['ask', 'ask', 'ask'];
const outside = '/tmp/outside-project/lint.config.js';

export const nodeScriptPathsRows = [
  // #74: configuration and code from outside the project.
  ['reported-yarn-lint', `yarn lint --config ${outside}`, review],
  ['reported-workspace-lint', `yarn workspace @example/app run lint --config ${outside}`, review],
  ['workspace-shorthand', `yarn workspace @example/app lint:all --config ${outside}`, review],
  ['run-name', `yarn run lint --config ${outside}`, review],
  ['equals', `pnpm lint --config=${outside}`, review],
  ['short', `pnpm lint -c ${outside}`, review],
  ['parent', 'pnpm lint --config ../outside/lint.config.js', review],
  ['second-config', `yarn lint --config lint.config.js --config ${outside}`, review],
  ['after-flag', `yarn lint --fix --config ${outside}`, review],
  ['preload', 'yarn test --require /tmp/outside-project/hook.js', review],
  ['npm-separator', `npm run lint -- --config ${outside}`, review],
  ['npm-test-separator', `npm test -- --config ${outside}`, review],
  ['npm-workspace-separator', `npm --workspace web run lint -- --config ${outside}`, review],
  ['pnpm-filter', `pnpm --filter web run lint --config ${outside}`, review],
  ['pnpm-recursive', `pnpm -r lint --config ${outside}`, review],
  ['pnpm-folder', `pnpm --dir packages/example lint --config ${outside}`, review],
  ['corepack-yarn', `corepack yarn lint --config ${outside}`, review],
  ['corepack-pnpm-shorthand', `corepack pnpm lint:all --config ${outside}`, review],
  // Other options that load code, and options whose names begin a checked one.
  ['tsconfig', `yarn build --tsconfig ${outside}`, review],
  ['config-file', `yarn lint --config-file=${outside}`, review],
  ['formatter-file', `yarn lint --format ${outside}`, review],
  ['reporter-file', `pnpm test --reporter=${outside}`, review],
  ['environment-file', `yarn test --env ${outside}`, review],
  ['setup-after-env', `npm test -- --setupFilesAfterEnv ${outside}`, review],
  ['after-rule', `yarn lint --rule semi:off --config ${outside}`, review],
  ['after-rule-equals', `yarn lint --rule=semi:off --config ${outside}`, review],
  ['after-run', `pnpm test --run --config ${outside}`, review],
  ['after-env-name', `yarn test --env jsdom --config ${outside}`, review],
  ['after-report', `yarn test --report --config ${outside}`, review],
  ['option-before-separator', `npm run lint --if-present -- --config ${outside}`, review],
  ['folder-separator', `npm --prefix packages/example run lint -- --config ${outside}`, review],
  ['foreach-tsconfig', `yarn workspaces foreach -A run build --tsconfig ${outside}`, review],
  // Names, project files and data files keep the script's decision.
  ['reporter-name', 'pnpm test --run --reporter verbose --project unit', routine],
  ['environment-name', 'yarn test --env=jsdom --testEnvironment node', routine],
  ['scoped-formatter', 'yarn lint --format @example/formatter --rule semi:off', routine],
  ['project-tsconfig', 'yarn build --tsconfig config/tsconfig.json', routine],
  ['report-file', 'yarn test --outputFile /tmp/outside-project/report.json --reporter json', routine],
  ['foreach-format-name', 'yarn workspaces foreach -A run lint --format json', routine],
  // The same scripts with project files and ordinary options.
  ['project-config', 'yarn lint --config config/lint.config.js', routine],
  ['project-workspace-config', 'yarn workspace @example/app run lint --config lint.config.js', routine],
  ['project-npm-config', 'npm run lint -- --config config/lint.config.js', routine],
  ['reporting-flags', 'yarn lint --format json --max-warnings 0 src', routine],
  ['output-outside-is-not-code', 'yarn lint --color --quiet', routine],
  ['missing-value', 'yarn lint --config', routine],
  // #83: the folder form.
  ['pnpm-dir-run', 'pnpm --dir packages/example run lint', routine],
  ['pnpm-dir-equals', 'pnpm --dir=packages/example run lint', routine],
  ['pnpm-c-test', 'pnpm -C packages/example test tests/package.test.js tests/tooling.test.js', routine],
  ['pnpm-dir-shorthand', 'pnpm --dir packages/example format:check --list-different', routine],
  ['yarn-cwd-lint', 'yarn --cwd packages/example lint', routine],
  ['npm-prefix-flag', 'npm --prefix packages/example run lint --fix', routine],
  ['corepack-pnpm-dir-run', 'corepack pnpm --dir packages/example run lint', routine],
  ['pnpm-dir-install', 'pnpm --dir packages/example install', routine],
  ['yarn-cwd-install', 'yarn --cwd packages/example install', routine],
  ['pnpm-dir-list', 'pnpm --dir packages/example list --depth 0', listing],
  ['pnpm-dir-outside', 'pnpm --dir /tmp/outside-project run lint', review],
  ['pnpm-dir-parent', 'pnpm --dir ../outside run lint', review],
  ['pnpm-dir-settings', 'pnpm --dir .claude run lint', review],
  ['corepack-pnpm-dir-outside', 'corepack pnpm --dir /tmp/outside-project run lint', review],
  ['pnpm-dir-exec', 'pnpm --dir packages/example exec jest', review],
  ['pnpm-exec', 'pnpm exec jest', review],
  ['pnpm-dir-add', 'pnpm --dir packages/example publish', review],
  ['pnpm-dir-checked-tool', `pnpm --dir packages/example eslint --config ${outside}`, review],
  // #76: lockfile and build modes.
  ['yarn-update-lockfile', 'yarn install --mode=update-lockfile', routine],
  ['yarn-skip-build', 'yarn install --mode skip-build', routine],
  ['corepack-update-lockfile', 'corepack yarn install --mode=update-lockfile', routine],
  ['yarn-unknown-mode', 'yarn install --mode=everything', review],
  // #73: scripts across workspaces.
  ['foreach-run', 'yarn workspaces foreach -A run format:check', routine],
  ['reported-foreach', 'yarn workspaces foreach -A -p -j 3 run format:check . !**/*.md --threads=2', routine],
  ['foreach-from', 'yarn workspaces foreach -Rpt --from @example/app run build', routine],
  ['corepack-foreach', 'corepack yarn workspaces foreach -A run build', routine],
  ['foreach-exec', 'yarn workspaces foreach -A exec rm -rf dist', review],
  ['foreach-publish', 'yarn workspaces foreach -A npm publish', review],
  ['foreach-add', 'yarn workspaces foreach -A add zod', review],
  ['foreach-unknown-flag', 'yarn workspaces foreach --some-future-option run build', review],
  ['foreach-config', `yarn workspaces foreach -A run lint --config ${outside}`, review],
  // #55: registry metadata.
  ['reported-npm-info', 'yarn npm info vite --fields version --json', listing],
  ['npm-info-several', 'yarn npm info vite react@latest --json', listing],
  ['npm-publish', 'yarn npm publish', review],
  ['npm-login', 'yarn npm login', review],
];

export const nodeScriptPathsCases = {
  schema_version: 1,
  cases: nodeScriptPathsRows.flatMap(([name, command, decisions]) => ['loose', 'recommended', 'strict'].map((profile, index) => ({
    name: `script-paths-${name}-${profile}`, profile, argv: command.split(' '), expected: decisions[index],
  }))),
};
