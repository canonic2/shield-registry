// Independent expected decisions for PHP 0.1.2, in the order loose,
// recommended, strict. Published rows hold whatever the files are; rows that
// need real files run in a test-owned project.
const review = ['ask', 'ask', 'deny'];
const destructive = ['ask', 'deny', 'deny'];
const routine = ['allow', 'allow', 'deny'];

const rows = [
  ['artisan', 'php artisan test', review],
  ['artisan-filter', 'php artisan test --filter=ExampleTest', review],
  ['artisan-path', 'php ./artisan test tests/Feature', review],
  ['artisan-direct', './artisan test --parallel', review],
  ['artisan-fresh', 'php artisan migrate:fresh', destructive],
  ['artisan-test-fresh', 'php artisan test migrate:fresh', destructive],
  ['phpunit-outside', 'vendor/bin/phpunit /outside/ExampleTest.php', review],
  ['phpunit-missing', 'vendor/bin/phpunit --no-coverage tests/MissingTest.php', review],
  ['phpunit-all', './vendor/bin/phpunit', review],
];

const run = './vendor/bin/phpunit';
export const projectRows = [
  ['file', 'vendor/bin/phpunit --no-coverage tests/ExampleTest.php', routine],
  ['file-dot', `${run} --no-coverage tests/ExampleTest.php`, routine],
  ['filter', `${run} --filter testExample tests/ExampleTest.php`, routine],
  ['filter-equals', `${run} tests/ExampleTest.php --filter=testExample --stop-on-failure`, routine],
  ['colors', `${run} --colors=never --testdox tests/ExampleTest.php`, routine],
  ['php-ini', `PHPRC=/outside/php.ini ${run} tests/ExampleTest.php`, review],
  ['php-scan', `PHP_INI_SCAN_DIR=/outside ${run} tests/ExampleTest.php`, review],
  ['bootstrap', `${run} --bootstrap /outside/bootstrap.php tests/ExampleTest.php`, review],
  ['bootstrap-prefix', `${run} --boot=/outside/bootstrap.php tests/ExampleTest.php`, review],
  ['configuration', `${run} -c other.xml tests/ExampleTest.php`, review],
  ['extension', `${run} --extension Acme tests/ExampleTest.php`, review],
  ['ini-setting', `${run} -d auto_prepend_file=other.php tests/ExampleTest.php`, review],
  ['log-file', `${run} --log-junit report.xml tests/ExampleTest.php`, review],
  ['coverage-folder', `${run} --coverage-html report tests/ExampleTest.php`, review],
  ['folder', `${run} tests`, review],
  ['parent', `${run} ../ExampleTest.php`, review],
  ['protected', `${run} .git/ExampleTest.php`, review],
  ['global', 'phpunit tests/ExampleTest.php', review],
  ['other-runner', '/outside/vendor/bin/phpunit tests/ExampleTest.php', ['ask', 'ask', 'ask']],
];

export const casesFor = entries => ({schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  entries.map(([name, source, decisions]) => ({name: `focused-tests-${name}-${profile}`, profile, expected: decisions[index],
    input: {kind: 'shell', source, dialect: 'bash', dialect_version: null, original_input: {}}})))});
export const focusedTestCases = casesFor(rows);
