// Rust 0.2.4: Cargo accepts its global options (-v, -q, --color, --locked,
// ...) after the subcommand as well as before it. Rules that declare a leading
// global phase also accept those options after the subcommand, so output and
// verbosity options never turn an allowed command into a review.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const previous = new URL('../packs/canonic/rust/0.2.3/', import.meta.url);
export const destination = new URL('../packs/canonic/rust/0.2.4/', import.meta.url);

const nameOf = option => typeof option === 'string' ? option : option.name;

/** Accept a grammar's leading global options after its subcommand too. */
export function acceptGlobalOptions(grammar) {
  if (grammar?.kind !== 'options' || !grammar.leading) return grammar;
  for (const key of ['flags', 'values']) {
    const declared = new Set([...grammar.flags, ...grammar.values, ...(grammar.optional_values ?? [])].map(nameOf));
    for (const option of grammar.leading[key] ?? []) {
      if (declared.has(nameOf(option))) continue;
      grammar[key].push(structuredClone(option));
      declared.add(nameOf(option));
    }
  }
  return grammar;
}

/** Apply the change to every Cargo grammar a rule carries. */
export function withGlobalOptions(rule) {
  acceptGlobalOptions(rule.conditions.arguments);
  acceptGlobalOptions(rule.requirements?.argument_paths?.grammar);
  for (const grammar of rule.conditions.arguments?.except_options ?? []) acceptGlobalOptions(grammar);
  return rule;
}

export async function rustPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.2.4';
  for (const rule of pack.rules) withGlobalOptions(rule);
  return pack;
}

const cargoPath = '/opt/rust/bin/cargo';
// Expected decisions per profile [loose, recommended, strict].
const requests = [
  ['metadata-trailing-quiet', ['cargo', 'metadata', '--format-version=1', '--offline', '--no-deps', '--quiet'], 'allow'],
  ['metadata-trailing-verbose-color', ['cargo', 'metadata', '--format-version', '1', '-v', '--color', 'never'], 'allow'],
  ['tree-trailing-quiet', ['cargo', 'tree', '--depth', '1', '--quiet', '--color=never'], 'allow'],
  ['local-metadata-trailing-quiet', [cargoPath, 'metadata', '--format-version=1', '--offline', '--no-deps', '--quiet'], 'allow', {cargo_executable: cargoPath}],
  // Execution overrides keep their review wherever they appear.
  ['metadata-trailing-config', ['cargo', 'metadata', '--quiet', '--config', 'build.rustc="other"'], 'ask'],
  ['local-metadata-trailing-config', [cargoPath, 'metadata', '--quiet', '--config=build.rustc="other"'], 'ask', {cargo_executable: cargoPath}],
];

export async function rustCases() {
  const fixtures = JSON.parse(await readFile(new URL('cases.json', previous)));
  for (const profile of ['loose', 'recommended', 'strict']) for (const [name, argv, expected, variables] of requests)
    fixtures.cases.push({name: `global-options-${name}-${profile}`, profile, argv, expected, ...(variables ? {variables} : {})});
  return fixtures;
}

export async function guide() {
  const prior = await readFile(new URL('README.md', previous), 'utf8');
  return prior.replace('# Rust permissions 0.2.3', '# Rust permissions 0.2.4')
    .replace('build-rust-nextest.mjs', 'build-rust-global-options.mjs')
    .replace('rust-nextest.test.mjs', 'rust-global-options.test.mjs')
    .replace('follow [0.1.2](../0.1.2/README.md).\n', `follow [0.1.2](../0.1.2/README.md).

Cargo's global options (\`-v\`, \`-q\`, \`--quiet\`, \`--color\`, \`--locked\`,
\`--offline\` and \`--frozen\`) are accepted after the subcommand as well as
before it, for example \`cargo metadata --format-version=1 --no-deps --quiet\`.
Configuration overrides such as \`--config\` still require review wherever
they appear.
`);
}

async function build() {
  await mkdir(destination, {recursive: true});
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await rustPack()) + '\n');
  await writeFile(new URL('cases.json', destination), JSON.stringify(await rustCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), await guide());
  for (const name of ['commands.json', 'LICENSE']) await copyFile(new URL(name, previous), new URL(name, destination));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
