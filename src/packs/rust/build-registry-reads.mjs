// Rust 0.2.13: `cargo search` and `cargo info` read crates.io anonymously, and
// naming it with `--registry crates-io` doesn't change that (issue #81). The
// credential scan asked for `--registry` whatever the subcommand. The scan now
// looks for `--registry` outside those two reads, whose grammar accepts only
// `crates-io`. Another registry can require a token even for reads, so it still
// asks, as do `--index`, `--token` and `--credential-provider`.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {registryReadCases} from './registry-read-cases.mjs';

export const version = '0.2.13';
export const previous = packDirectory('rust', '0.2.12');
export const candidate = packDirectory('rust', version);

const reads = {not: {one_of: ['info', 'search']}};
// Without a prefix, the first argument can also be a `+toolchain` selector,
// which the toolchain scans check together with the subcommand after it.
const readsOrToolchain = {not: {regex: '(?:info|search|\\+[A-Za-z0-9][A-Za-z0-9._-]*)'}};
// Only Cargo has a `--registry` option; the unprefixed scan also names the
// Rust compilers and rustup, whose `run` form has its own scan.
const cargoOnly = executable => executable.one_of
  ? {one_of: executable.one_of.filter(name => /(?:^|\/)cargo$/.test(name))} : executable;
const registry = {name: '--registry', match: {regex: 'crates-io'}};

export async function rustRegistryReadsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.capabilities = [...pack.capabilities, 'negated-selectors-v1'].sort();
  const counts = {reads: 0, scans: 0};
  pack.rules = pack.rules.flatMap(rule => {
    if (rule.id.endsWith('cargo-registry-read')) {
      rule.conditions.arguments.values.push(registry);
      rule.requirements.argument_paths.grammar.values.push(registry);
      counts.reads++;
      return [rule];
    }
    if (!rule.id.endsWith('cargo-credentials')) return [rule];
    const {prefix, any_of} = rule.conditions.arguments;
    if (any_of[2] !== '--registry' || any_of[4]?.regex !== '--(?:token|credential-provider|registry|index)=.*') throw Error(`${rule.id} changed`);
    const scan = (id, arguments_, executable = rule.conditions.executable) =>
      ({...rule, id, conditions: {...rule.conditions, executable, arguments: {kind: 'risk_tokens', ...arguments_}}});
    const registryScan = prefix.length ? {prefix: [...prefix, reads]} : {prefix: [readsOrToolchain]};
    counts.scans++;
    return [
      scan(rule.id, {prefix, any_of: [any_of[0], any_of[1], any_of[3], {regex: '--(?:token|credential-provider|index)=.*'}]}),
      scan(`${rule.id}-registry`, {...registryScan, any_of: ['--registry', {regex: '--registry=.*'}]},
        prefix.length ? undefined : cargoOnly(rule.conditions.executable)),
    ];
  });
  if (counts.reads !== 6 || counts.scans !== 6) throw Error(`Expected six Cargo routes: ${JSON.stringify(counts)}`);
  return pack;
}

export async function rustRegistryReadsInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  // The unprefixed registry scan covers Cargo only.
  for (const command of inventory.commands)
    command.rule_ids = command.rule_ids.flatMap(id => id.endsWith('cargo-credentials')
      && (id !== 'cargo-credentials' || command.name === 'cargo') ? [id, `${id}-registry`] : [id]);
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Rust permissions ${version}

\`cargo search\` and \`cargo info\` keep their decision when they name crates.io
with \`--registry crates-io\`: Loose and Recommended allow them, and Strict asks.

\`\`\`sh
cargo search acme-widgets --limit 1 --registry crates-io
cargo info acme-widgets@1.2.3 --registry crates-io
\`\`\`

Any other registry name still asks, because a private registry can require a
token even for these reads. \`--registry\` on other commands, such as \`cargo publish\`, \`cargo owner\` and
\`cargo install\`, still asks in every profile. So do \`--token\`,
\`--credential-provider\` and \`--index\`, which takes a URL, on any command. Put
Cargo's own options after \`search\` or \`info\` when using \`--registry\`.

Other decisions follow [0.2.12](../0.2.12/README.md).

Generate with \`npm run build:pack -- rust\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-registry-reads.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await rustRegistryReadsPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await rustRegistryReadsInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(registryReadCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
