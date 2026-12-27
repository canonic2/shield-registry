import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Pack format 2 releases of the packs whose latest release is in format 1.
const format2 = 'shared/build-format-2.mjs';

// Each recipe builds exactly one pack, the latest release. Historical entry
// points still expose their original destinations and multi-pack behavior.
const recipes = {
  '1password': [format2, '1password'],
  android: ['android/build-action-settings.mjs'],
  ansible: ['ansible/build-action-settings.mjs'],
  apple: ['apple/build-action-settings.mjs'],
  aws: ['aws/build-s3-downloads.mjs'],
  'aws-cdk-sam': ['aws-cdk-sam/build-action-settings.mjs'],
  baseline: ['baseline/build-find-deletions.mjs'],
  box: [format2, 'box'],
  bun: ['bun/build-action-settings.mjs'],
  cloudflare: ['cloudflare/build-action-settings.mjs'],
  docker: ['docker/build-action-settings.mjs'],
  doppler: [format2, 'doppler'],
  gate: ['gate/build-action-settings.mjs'],
  git: ['git/build-approved-repositories.mjs'],
  github: ['github/build-artifact-downloads.mjs'],
  go: ['go/build-action-settings.mjs'],
  hcloud: ['hcloud/build-action-settings.mjs'],
  hub: ['hub/build-action-settings.mjs'],
  serena: [format2, 'serena'],
  graphify: [format2, 'graphify'],
  repomix: [format2, 'repomix'],
  codegraphcontext: [format2, 'codegraphcontext'],
  java: ['java/build-action-settings.mjs'],
  node: ['node/build-commitlint-folder.mjs'],
  'opensearch-elasticsearch': ['opensearch-elasticsearch/build-action-settings.mjs'],
  opentofu: ['iac/build-action-settings.mjs', 'opentofu'],
  php: ['php/build-action-settings.mjs'],
  postgresql: ['postgresql/build-action-settings.mjs'],
  prisma: ['prisma/build-action-settings.mjs'],
  python: ['python/build-action-settings.mjs'],
  rust: ['rust/build-action-settings.mjs'],
  sqlite: ['sqlite/build-action-settings.mjs'],
  ssh: ['ssh/build-action-settings.mjs'],
  supabase: ['supabase/build-action-settings.mjs'],
  terraform: ['iac/build-action-settings.mjs', 'terraform'],
  testrun: ['testrun/build-terminal-recordings.mjs'],
  workbench: ['workbench/build-project-setup.mjs'],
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
