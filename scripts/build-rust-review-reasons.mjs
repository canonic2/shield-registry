// Rust 0.2.5: each review names the effect it reviews instead of one shared
// reason, and `cargo info` and `cargo search` read registry metadata as
// routine operations.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export const previous = new URL('../packs/canonic/rust/0.2.4/', import.meta.url);
export const destination = new URL('../packs/canonic/rust/0.2.5/', import.meta.url);
export const sharedReason = 'Review cleanup, execution overrides, plugins or unlisted syntax.';

// The routed copies of a rule keep its base ID after these prefixes.
const baseId = id => id.replace(/^local-/, '').replace(/^toolchain-/, '').replace(/^rustup-run-/, '');
const runOverride = 'Remove the override and run Cargo from the package folder so its .cargo/config.toml applies, or approve this call.';

/** The reason and optional guidance for a rule that used the shared reason. */
export function reviewReason(id) {
  const base = baseId(id);
  const tool = base.split('-')[0];
  if (base === 'cargo-execution-overrides') return {reason: '--config, --config-path, -Z and @file arguments can set runners, compiler wrappers or unstable options that run other programs.',
    guidance: {message: runOverride}};
  if (base.endsWith('-execution-overrides')) return {reason: `-Z, @file and configuration arguments can change how ${tool} runs or load other programs.`};
  if (base.startsWith('cargo-clean')) return {reason: 'cargo clean deletes build output in the target directory.'};
  if (base === 'rustfmt-print-config') return {reason: 'rustfmt --print-config writes a configuration file at the named path.'};
  if (base === 'cargo-help-topic') return {reason: 'cargo help TOPIC resolves configured aliases first, so a topic can run an external program.'};
  if (base.endsWith('-direct')) return {reason: `${base.slice(0, -'-direct'.length)} runs as its own program, outside Cargo's command grammar.`};
  if (base.endsWith('-unlisted')) return {reason: `The pack does not model this ${tool} form, so its effects cannot be bounded.`};
  throw Error(`No review reason for ${id}`);
}

const query = {match: {regex: '[^\\x00\\r\\n-][^\\x00\\r\\n]*'}, min: 1, max: 8};
// Registry reads share the metadata rule's routing and path checks.
function registryRead(grammar) {
  if (!grammar) return;
  grammar.prefix = grammar.prefix.map(word => word === 'metadata' ? {one_of: ['info', 'search']} : word);
  grammar.flags = ['--locked', '--offline', '--frozen', '-q', '--quiet', '-v', '--verbose'];
  grammar.values = ['--limit', '--manifest-path', '--color'];
  grammar.operands = structuredClone(query);
}

export async function rustPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.2.5';
  for (const rule of pack.rules.filter(row => row.reason === sharedReason)) Object.assign(rule, reviewReason(rule.id));
  const rules = [];
  for (const rule of pack.rules) {
    rules.push(rule);
    if (baseId(rule.id) !== 'cargo-metadata') continue;
    const read = structuredClone(rule);
    read.id = rule.id.replace('cargo-metadata', 'cargo-registry-read');
    read.decision = {loose: 'allow', recommended: 'allow', strict: 'ask'};
    read.reason = 'Read crate metadata from the configured registry.';
    registryRead(read.conditions.arguments);
    registryRead(read.requirements?.argument_paths?.grammar);
    rules.push(read);
  }
  pack.rules = rules;
  return pack;
}

export async function rustCommands() {
  const commands = JSON.parse(await readFile(new URL('commands.json', previous)));
  const pack = await rustPack();
  for (const entry of commands.commands)
    entry.rule_ids = pack.rules.filter(rule => rule.conditions.executable.one_of?.includes(entry.name)).map(rule => rule.id);
  return commands;
}

const routine = ['allow', 'allow', 'ask'];
// Reviewed profiles ask for overrides and unlisted forms in every profile
// (build-reviewed-profiles.mjs). A registry selection leaves the read's
// grammar, so the unlisted review asks as well as the credential review.
const review = ['ask', 'ask', 'ask'];
const sensitive = review;
// Expected decisions per profile [loose, recommended, strict].
const requests = [
  ['info', ['cargo', 'info', 'zip@9.9.0'], routine],
  ['info-quiet', ['cargo', 'info', 'serde', '--quiet'], routine],
  ['search', ['cargo', 'search', 'json', 'parser', '--limit', '5'], routine],
  ['toolchain-info', ['cargo', '+nightly', 'info', 'serde'], routine],
  ['info-other-registry', ['cargo', 'info', 'serde', '--registry', 'acme'], sensitive],
  ['info-config-override', ['cargo', 'info', 'serde', '--config', 'net.git-fetch-with-cli=true'], review],
  ['info-missing-crate', ['cargo', 'info'], review],
  // The reported command asks only for its --config override.
  ['test-config-override', ['cargo', '+nightly-2026-11-09', '--config', 'packages/acme/.cargo/config.toml', 'test',
    '--manifest-path', 'packages/acme/Cargo.toml', '--locked', '--lib', 'browser::cdp::', '--', '--test-threads=4'], review],
  ['test-toolchain', ['cargo', '+nightly-2026-11-09', 'test', '--manifest-path', 'packages/acme/Cargo.toml', '--locked',
    '--lib', 'browser::cdp::', '--', '--test-threads=4'], routine],
  ['test-plain', ['cargo', 'test', '--manifest-path', 'packages/acme/Cargo.toml', '--locked', '--lib', 'browser::cdp::',
    '--', '--test-threads=4'], routine],
];

export async function rustCases() {
  const fixtures = JSON.parse(await readFile(new URL('cases.json', previous)));
  for (const [index, profile] of ['loose', 'recommended', 'strict'].entries()) for (const [name, argv, expected] of requests)
    fixtures.cases.push({name: `review-reasons-${name}-${profile}`, profile, argv, expected: expected[index]});
  return fixtures;
}

export async function guide() {
  const prior = await readFile(new URL('README.md', previous), 'utf8');
  return prior.replace('# Rust permissions 0.2.4', '# Rust permissions 0.2.5')
    .replace('build-rust-global-options.mjs', 'build-rust-review-reasons.mjs')
    .replace('rust-global-options.test.mjs', 'rust-review-reasons.test.mjs')
    .replace('Configuration overrides such as `--config` still require review wherever\nthey appear.\n', `Configuration overrides such as \`--config\` still require review wherever
they appear.

Each review names its effect. \`--config\`, \`--config-path\`, \`-Z\` and \`@file\`
can set runners, compiler wrappers or unstable options that run other
programs; run Cargo from the package folder so its \`.cargo/config.toml\`
applies without the override. \`cargo clean\` deletes build output, \`cargo help
TOPIC\` can run an alias, Cargo plugins run as their own programs, and forms
the pack does not model say so.

\`cargo info CRATE\` and \`cargo search QUERY\` read crate metadata from the
configured registry. Loose and Recommended allow them and Strict asks.
\`--registry\` and \`--index\` keep the credential review.
`);
}

async function build() {
  await mkdir(destination, {recursive: true});
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await rustPack()) + '\n');
  await writeFile(new URL('cases.json', destination), JSON.stringify(await rustCases(), null, 2) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await rustCommands(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), await guide());
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', destination));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
