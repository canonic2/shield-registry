import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const compact = 'shared/build-selector-compaction.mjs';
const credentials = 'shared/build-credential-environment-packs.mjs';
const iac = 'iac/build.mjs';
const cliPrefixes = 'shared/build-cli-prefixes.mjs';

// Each recipe builds exactly one pack. Historical entry points still expose
// their original destinations and multi-pack behavior.
const recipes = {
  '1password': [cliPrefixes, '1password'],
  android: ['android/build-device-queries.mjs'],
  ansible: [cliPrefixes, 'ansible'],
  apple: ['apple/build-investigation.mjs'],
  aws: ['aws/build-read-only-profiles.mjs'],
  'aws-cdk-sam': [cliPrefixes, 'aws-cdk-sam'],
  baseline: ['baseline/build-find-follow-links.mjs'],
  box: [cliPrefixes, 'box'],
  bun: [cliPrefixes, 'bun'],
  cloudflare: [cliPrefixes, 'cloudflare'],
  docker: [cliPrefixes, 'docker'],
  doppler: [cliPrefixes, 'doppler'],
  gate: ['gate/build-main-checkout-reads.mjs'],
  git: ['git/build-no-index-check.mjs'],
  github: [cliPrefixes, 'github'],
  go: [cliPrefixes, 'go'],
  hcloud: [cliPrefixes, 'hcloud'],
  hub: ['hub/build-report-paths.mjs'],
  serena: [cliPrefixes, 'serena'],
  graphify: [cliPrefixes, 'graphify'],
  repomix: [cliPrefixes, 'repomix'],
  codegraphcontext: [cliPrefixes, 'codegraphcontext'],
  java: [cliPrefixes, 'java'],
  node: ['node/build-install-options.mjs'],
  'opensearch-elasticsearch': [cliPrefixes, 'opensearch-elasticsearch'],
  opentofu: [cliPrefixes, 'opentofu'],
  php: [cliPrefixes, 'php'],
  postgresql: [cliPrefixes, 'postgresql'],
  prisma: [cliPrefixes, 'prisma'],
  python: [cliPrefixes, 'python'],
  rust: [cliPrefixes, 'rust'],
  sqlite: [cliPrefixes, 'sqlite'],
  ssh: [cliPrefixes, 'ssh'],
  supabase: [cliPrefixes, 'supabase'],
  terraform: [cliPrefixes, 'terraform'],
  testrun: [cliPrefixes, 'testrun'],
  workbench: [cliPrefixes, 'workbench'],
};

const args = process.argv.slice(2);
const pack = args[0]?.replace(/^canonic\//, '');
const usage = `Usage: npm run build:pack -- PACK\nPacks: ${Object.keys(recipes).join(', ')}`;

if (args.length === 1 && pack === '--help') {
  console.log(usage);
} else if (args.length !== 1 || !Object.hasOwn(recipes, pack)) {
  console.error(usage);
  process.exitCode = 1;
} else {
  const [recipe, ...options] = recipes[pack];
  const script = fileURLToPath(new URL(`../src/packs/${recipe}`, import.meta.url));
  const cwd = fileURLToPath(new URL('../', import.meta.url));
  const result = spawnSync(process.execPath, [script, ...options], { cwd, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
