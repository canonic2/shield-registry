import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const compact = 'shared/build-selector-compaction.mjs';
const credentials = 'shared/build-credential-environment-packs.mjs';
const iac = 'iac/build.mjs';
const executablePrefixes = 'shared/build-codex-executable-prefixes.mjs';

// Each recipe builds exactly one pack. Historical entry points still expose
// their original destinations and multi-pack behavior.
const recipes = {
  '1password': [credentials, '1password'],
  android: ['android/build.mjs'],
  ansible: ['ansible/build.mjs'],
  apple: ['apple/build.mjs'],
  aws: ['aws/build-read-only-profiles.mjs'],
  'aws-cdk-sam': ['aws-cdk-sam/build.mjs'],
  baseline: [executablePrefixes, 'baseline'],
  box: [compact, 'box'],
  bun: ['bun/build.mjs'],
  cloudflare: [compact, 'cloudflare'],
  docker: ['docker/build.mjs'],
  doppler: [credentials, 'doppler'],
  gate: ['gate/build-tracked-removal.mjs'],
  git: [executablePrefixes, 'git'],
  github: [executablePrefixes, 'github'],
  go: ['go/build.mjs'],
  hcloud: ['hcloud/build.mjs'],
  hub: ['hub/build-tool-permissions.mjs'],
  serena: ['shared/build-code-tools.mjs', 'serena'],
  graphify: ['shared/build-code-tools.mjs', 'graphify'],
  repomix: ['shared/build-code-tools.mjs', 'repomix'],
  codegraphcontext: ['shared/build-code-tools.mjs', 'codegraphcontext'],
  java: ['java/build.mjs'],
  node: ['node/build-unlisted-review.mjs'],
  'opensearch-elasticsearch': ['opensearch-elasticsearch/build.mjs'],
  opentofu: [iac, 'opentofu'],
  php: ['php/build.mjs'],
  postgresql: ['postgresql/build.mjs'],
  prisma: ['prisma/build.mjs'],
  python: [compact, 'python'],
  rust: ['rust/build-nextest-inspect.mjs'],
  sqlite: ['sqlite/build.mjs'],
  ssh: ['ssh/build.mjs'],
  supabase: ['supabase/build.mjs'],
  terraform: [iac, 'terraform'],
  testrun: ['testrun/build-setup-project.mjs'],
  workbench: ['workbench/build-claude-mcp.mjs'],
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
