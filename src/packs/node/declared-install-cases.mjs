import {bothForms, shell} from '../shared/allow-by-default.mjs';

const refresh = 'npm install --package-lock-only --ignore-scripts --no-audit --no-fund';
const rows = [
  ['ordinary', 'npm install --ignore-scripts --no-audit --no-fund', 'allow'],
  ['reported', refresh, 'allow'],
  ['last', 'npm install --ignore-scripts --package-lock-only', 'allow'],
  ['short', 'npm i --package-lock-only', 'allow'],
  ['folder', 'npm --prefix docs install --package-lock-only', 'allow'],
  ['outside', 'npm --prefix /outside/app install --package-lock-only', 'ask'],
  ['protected', 'npm --prefix .git install --package-lock-only', 'ask'],
  ['destination', 'npm install --package-lock-only --prefix=/outside/app', 'ask'],
  ['package', 'npm install --package-lock-only acme', 'ask'],
  ['operand-first', 'npm install acme --package-lock-only', 'ask'],
  ['global', 'npm install -g --package-lock-only', 'ask'],
  ['configuration', 'npm install --package-lock-only --userconfig=/outside/npmrc', 'ask'],
  ['restricted', refresh, 'deny', {package_manager: 'pnpm'}],
  ['declared', refresh, 'allow', {package_manager: 'npm', package_additions: 'ask'}],
];

const installs = [
  ['offline', 'npm ci --offline', 'allow'],
  ['prefer', 'npm ci --prefer-offline', 'allow'],
  ['install', 'npm install --offline', 'allow', {package_additions: 'ask'}],
  ['combined', 'npm ci --offline --ignore-scripts --no-audit', 'allow'],
  ['future', 'npm ci --future-display=compact', 'allow'],
  ['flags', 'npm i --legacy-peer-deps --no-progress', 'allow'],
  ['workspace', 'npm --workspace docs install --offline', 'allow'],
  ['corepack', 'corepack npm ci --prefer-offline', 'allow'],
  ['folder', 'npm --prefix docs ci --offline', 'allow'],
  ['pnpm', 'pnpm install --prefer-offline', 'allow'],
  ['yarn', 'yarn install --prefer-offline', 'allow'],
  ['yarn-new', 'yarn install --future-display', 'allow'],
  ['operand', 'npm install --offline acme', 'ask', {package_additions: 'ask'}],
  ['other', 'npm ci --offline', 'deny', {package_manager: 'pnpm'}],
  ['outside', 'npm --prefix /outside/app install --offline', 'ask'],
  ['directory', 'yarn install --cwd=/outside', 'ask'],
  ['hook', 'pnpm install --pnpmfile=/outside/other.cjs', 'ask'],
  ['pnpm-force', 'pnpm install --force', 'ask'],
  ['pnpm-script-shell', 'pnpm install --script-shell=other', 'ask'],
  ['yarn-trust', 'yarn install --no-strict-ssl', 'ask'],
  ...['-g', '--global', '--location=global', '--prefix=/outside', '--registry=https://example.com',
    '--userconfig=/outside/config', '--globalconfig=/outside/config', '--script-shell=other', '--node-options=--inspect',
    '--strict-ssl=false', '--force', '-f', '--no-strict-ssl', '--reg=https://example.com', '--cache=/outside',
    '--script-shell other', '--no-ignore-scripts', '--future-display other'].map((option, index) =>
    ['override-' + index, 'npm ci --offline ' + option, 'ask']),
];
const inspection = [
  ['version', 'pnpm --version', 'allow'],
  ['short', 'pnpm -v', 'allow'],
  ['yarn', 'yarn --version', 'allow'],
  ['help', 'pnpm audit --help', 'allow'],
  ['short-help', 'pnpm install -h', 'allow'],
  ['top-level', 'yarn --help', 'allow'],
  ['nested', 'yarn npm audit -h', 'allow'],
  ['alias', 'pn audit --help', 'allow'],
  ['other', 'npm ci --help', 'allow', 'yarn'],
  ['config', 'npm config get --help', 'allow', 'pnpm'],
  ['install', 'pnpm install', 'deny'],
  ['audit', 'pnpm audit', 'deny'],
  ['before', 'pnpm --help install', 'deny'],
  ['after', 'pnpm audit --help --fix', 'deny'],
  ['extra', 'yarn install --offline --help', 'deny'],
  ['script', 'yarn build --help', 'deny'],
  ['execute', 'pnpm exec acme --help', 'deny'],
  ['runner', 'pnpx acme --help', 'deny'],
  ['corepack', 'corepack pnpm@10 --version', 'deny'],
  ['version-arg', 'pnpm install --version', 'deny'],
  ['path', 'yarn ./script --help', 'deny'],
  ['separator', 'pnpm audit -- --help', 'deny'],
].map(([name, command, expected, package_manager = 'npm']) =>
  ['inspect-' + name, command, expected, {package_manager}]);

const skip = '--config.verifyDepsBeforeRun=false';
const kebab = '--config.verify-deps-before-run=false';
const scripts = [
  ['direct', 'pnpm ' + skip + ' run test', 'allow'],
  ['shorthand', 'pnpm ' + kebab + ' validate', 'allow'],
  ['folder', 'pnpm --dir docs ' + skip + ' run test', 'allow'],
  ['short', 'pnpm -C docs ' + kebab + ' build', 'allow'],
  ['attached', 'pnpm --dir=docs ' + skip + ' build', 'allow'],
  ['first', 'pnpm ' + kebab + ' --dir docs build', 'allow'],
  ['corepack', 'corepack pnpm --dir docs ' + skip + ' validate', 'allow'],
  ['pinned', 'corepack pnpm@11.27.0 ' + kebab + ' run test', 'allow'],
  ['first-short', 'corepack pnpm ' + skip + ' -C docs build', 'allow'],
  ['first-attached', 'corepack pnpm ' + kebab + ' --dir=docs build', 'allow'],
  ['outside', 'pnpm --dir /outside ' + skip + ' build', 'ask'],
  ['protected', 'corepack pnpm -C .git ' + kebab + ' build', 'ask'],
  ['before-outside', 'pnpm ' + skip + ' --dir=/outside build', 'ask'],
  ['config', 'pnpm ' + skip + ' run test --config /outside/config.js', 'ask'],
  ['restricted', 'pnpm ' + skip + ' build', 'deny', {package_manager: 'yarn'}],
  ['builtin', 'corepack pnpm --dir docs ' + skip + ' add acme', 'ask'],
  ['tool', 'pnpm ' + skip + ' vitest --config /outside/test.js', 'ask'],
  ['other', 'yarn ' + skip + ' build', 'ask'],
  ['more', 'pnpm ' + skip + ' --config.registry=other run test', 'ask'],
  ['trailing', 'pnpm ' + skip + ' run test --config.script-shell=other', 'ask'],
  ...['verifyDepsBeforeRun=install', 'verify-deps-before-run=true', 'script-shell=other',
    'node-options=other', 'registry=other', 'userconfig=other'].map((value, i) =>
    ['override-' + i, 'corepack pnpm --dir docs --config.' + value + ' validate', 'ask']),
].map(([name, ...rest]) => ['pnpm-script-' + name, ...rest]);

export const cases = {schema_version: 2, cases: [
  ...bothForms([...installs, ...inspection, ...scripts]).map(([name, request, expected, settings]) =>
    ({name: 'manager-' + name, ...request, expected, ...(settings && {settings})})),
  ...bothForms(rows).map(([name, request, expected, settings]) =>
    ({name: `lock-only-${name}`, ...request, expected, ...(settings && {settings})})),
  {name: 'lock-only-subdirectory', ...shell(`cd docs && ${refresh}`), expected: 'allow'},
]};
