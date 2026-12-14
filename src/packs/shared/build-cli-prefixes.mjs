// Metadata-only successors: Shield owns CLI approval for every declared tool.
import {copyFile, mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from './build-selector-compaction.mjs';
import {executablePrefixGuide} from './build-codex-executable-prefixes.mjs';
import {completeExecutablePrefixes} from './executable-prefix-coverage.mjs';

// Each source is published and immutable. Existing unpublished Baseline, Node
// and Hub candidates extend their own builders instead of stacking versions.
export const releases = {
  '1password': ['0.1.1', '0.1.2'],
  android: ['0.1.0', '0.1.1'],
  ansible: ['0.1.0', '0.1.1'],
  apple: ['0.1.0', '0.1.1'],
  'aws-cdk-sam': ['0.1.0', '0.1.1'],
  box: ['0.2.9', '0.2.10'],
  bun: ['0.1.0', '0.1.1'],
  cloudflare: ['0.1.2', '0.1.3'],
  codegraphcontext: ['0.1.0', '0.1.1'],
  docker: ['0.2.1', '0.2.2'],
  doppler: ['0.1.1', '0.1.2'],
  github: ['0.11.26', '0.11.27'],
  go: ['0.1.0', '0.1.1'],
  graphify: ['0.1.0', '0.1.1'],
  hcloud: ['0.1.0', '0.1.1'],
  java: ['0.1.0', '0.1.1'],
  'opensearch-elasticsearch': ['0.1.0', '0.1.1'],
  opentofu: ['0.1.0', '0.1.1'],
  php: ['0.1.2', '0.1.3'],
  postgresql: ['0.1.0', '0.1.1'],
  prisma: ['0.1.0', '0.1.1'],
  python: ['0.1.1', '0.1.2'],
  repomix: ['0.1.0', '0.1.1'],
  rust: ['0.2.13', '0.2.14'],
  serena: ['0.1.0', '0.1.1'],
  sqlite: ['0.1.0', '0.1.1'],
  ssh: ['0.1.0', '0.1.1'],
  supabase: ['0.1.3', '0.1.4'],
  terraform: ['0.1.0', '0.1.1'],
  testrun: ['0.2.22', '0.2.23'],
  workbench: ['0.4.3', '0.4.4'],
};

const dockerNote = `Use Shield 0.85.0 or later for this version's checked reads and trusted container
commands. Shield 0.84.0 matches the range but does not recognize this artifact.
`;

export async function cliPrefixesPack(name) {
  const [previous, version] = releases[name] ?? [];
  if (!version) throw Error(`No CLI prefix candidate for ${name}`);
  const source = packDirectory(name, previous);
  const pack = JSON.parse(await readFile(new URL('pack.yml', source)));
  const inventory = JSON.parse(await readFile(new URL('commands.json', source)));
  pack.version = version;
  completeExecutablePrefixes(pack, inventory);
  // Shield recognizes Docker's reviewed container behavior by exact artifact
  // digest, first registered in 0.85.0. That digest covers this range, so the
  // range cannot change; the guide names the release that recognizes it.
  if (name === 'docker') pack.engines.shield = '>=0.84.0-dev.1, <1.0.0';
  return pack;
}

export async function build(name) {
  const pack = await cliPrefixesPack(name);
  const [previous] = releases[name];
  const source = packDirectory(name, previous);
  const directory = packDirectory(name, pack.version);
  await mkdir(directory, {recursive: true});
  for (const entry of await readdir(source, {withFileTypes: true})) {
    if (!entry.isFile()) throw Error(`${source}: expected flat pack companions`);
    if (!['pack.yml', 'README.md'].includes(entry.name))
      await copyFile(new URL(entry.name, source), new URL(entry.name, directory));
  }
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('README.md', directory), `# ${pack.id} ${pack.version}

## Codex CLI approval

Every declared CLI tool and literal launcher alias has an executable prefix.
This changes Codex's approval handoff; command rules, profile decisions, path
checks, settings, MCP permissions and retained fixtures are unchanged.

${executablePrefixGuide(pack.codex_executable_prefixes.map(([name]) => name))}

Prefixes use literal basenames and existing reviewed \`~/\` executable paths.
Absolute paths and project-relative launcher paths retain their existing host
approval behavior. Command execution still follows the pack's policy, including
its reviews, refusals and any separate execution-trust settings.

Requires Shield \`${pack.engines.shield}\` with the declared capabilities.
${name === 'docker' ? dockerNote : ''}See [${previous}](../${previous}/README.md) for the complete tool policy.

Regenerate with \`npm run build:pack -- ${name}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/shared/cli-prefix-coverage.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build(process.argv[2]);
