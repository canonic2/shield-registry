import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Pack format 2 releases of the packs whose latest release is in format 1.
const format2 = 'shared/build-format-2.mjs';

// Each recipe builds exactly one pack, the latest release. Historical entry
// points still expose their original destinations and multi-pack behavior.
const recipes = {
  '1password': [format2, '1password'],
  android: ['android/build-action-settings.mjs'],
  ansible: ['ansible/build-host-verification.mjs'],
  apple: ['apple/build-clang-syntax-check.mjs'],
  aws: ['aws/build-ecs-metadata.mjs'],
  'aws-cdk-sam': ['aws-cdk-sam/build-action-settings.mjs'],
  baseline: ['baseline/build-shell-scripts.mjs'],
  box: [format2, 'box'],
  bun: ['bun/build-inline-code.mjs'],
  cloudflare: ['cloudflare/build-action-settings.mjs'],
  docker: ['docker/build-action-settings.mjs'],
  doppler: [format2, 'doppler'],
  gate: ['gate/build-leased-destination.mjs'],
  git: ['git/build-fast-import-pipeline.mjs'],
  github: ['github/build-jq-string-literals.mjs'],
  go: ['go/build-action-settings.mjs'],
  hcloud: ['hcloud/build-action-settings.mjs'],
  hub: ['hub/build-recreate-and-update.mjs'],
  serena: [format2, 'serena'],
  graphify: [format2, 'graphify'],
  repomix: [format2, 'repomix'],
  codegraphcontext: [format2, 'codegraphcontext'],
  java: ['java/build-action-settings.mjs'],
  node: ['node/build-inline-and-session-config.mjs'],
  'opensearch-elasticsearch': ['opensearch-elasticsearch/build-action-settings.mjs'],
  opentofu: ['iac/build-chdir-and-mocked-tests.mjs', 'opentofu'],
  php: ['php/build-inline-code.mjs'],
  postgresql: ['postgresql/build-read-only-transactions.mjs'],
  prisma: ['prisma/build-action-settings.mjs'],
  python: ['python/build-inline-code.mjs'],
  rust: ['rust/build-rustfmt-help.mjs'],
  sqlite: ['sqlite/build-read-guidance.mjs'],
  ssh: ['ssh/build-local-lists.mjs'],
  supabase: ['supabase/build-action-settings.mjs'],
  terraform: ['iac/build-chdir-and-mocked-tests.mjs', 'terraform'],
  testrun: ['testrun/build-program-paths.mjs'],
  workbench: ['workbench/build-self-update.mjs'],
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
