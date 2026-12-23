import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Pack format 2 releases of the packs whose latest release is in format 1.
const format2 = 'shared/build-format-2.mjs';

// Each recipe builds exactly one pack, the latest release. Historical entry
// points still expose their original destinations and multi-pack behavior.
const recipes = {
  '1password': [format2, '1password'],
  android: [format2, 'android'],
  ansible: ['ansible/build-allow-by-default.mjs'],
  apple: [format2, 'apple'],
  aws: [format2, 'aws'],
  'aws-cdk-sam': [format2, 'aws-cdk-sam'],
  baseline: ['baseline/build-sort-output.mjs'],
  box: [format2, 'box'],
  bun: [format2, 'bun'],
  cloudflare: [format2, 'cloudflare'],
  docker: ['docker/build-complete-guide.mjs'],
  doppler: [format2, 'doppler'],
  gate: ['gate/build-batch-removal.mjs'],
  git: ['git/build-help.mjs'],
  github: ['github/build-repository-names.mjs'],
  go: [format2, 'go'],
  hcloud: [format2, 'hcloud'],
  hub: ['hub/build-report-analysis.mjs'],
  serena: [format2, 'serena'],
  graphify: [format2, 'graphify'],
  repomix: [format2, 'repomix'],
  codegraphcontext: [format2, 'codegraphcontext'],
  java: [format2, 'java'],
  node: ['node/build-working-scripts.mjs'],
  'opensearch-elasticsearch': [format2, 'opensearch-elasticsearch'],
  opentofu: [format2, 'opentofu'],
  php: [format2, 'php'],
  postgresql: [format2, 'postgresql'],
  prisma: ['prisma/build-schema-checks.mjs'],
  python: [format2, 'python'],
  rust: ['rust/build-output-grants.mjs'],
  sqlite: [format2, 'sqlite'],
  ssh: [format2, 'ssh'],
  supabase: ['supabase/build-complete-guide.mjs'],
  terraform: [format2, 'terraform'],
  testrun: ['testrun/build-install-paths.mjs'],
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
