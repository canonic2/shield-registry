// Rust 0.3.1, issue #179. Declare `--workspace` as a flag and `--bin` as an
// optional-value option in Cargo's fallback argument_paths grammars so Shield's
// `unknown_options: skip` prefix check no longer mistakes them for
// `--workspace-root` or `--binaries-metadata`.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('rust', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('rust', version);

const routes = ['', 'toolchain-', 'rustup-run-', 'local-', 'local-toolchain-', 'local-rustup-run-'];
export const changedRules = routes.flatMap(route => [`${route}cargo-unlisted`, `${route}cargo-program`]);

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of changedRules) {
    const grammar = findEntry(pack.rules, id).requirements.argument_paths.grammar;
    if (!grammar.flags.includes('--workspace')) grammar.flags.push('--workspace');
    grammar.optional_values ??= [];
    if (!grammar.optional_values.includes('--bin')) grammar.optional_values.push('--bin');
  }
  return pack;
}

const rows = bothForms([
  ['tree-workspace', 'cargo tree --workspace', 'allow'],
  ['tree-workspace-locked', 'cargo tree --locked --duplicates --workspace', 'allow'],
  ['tree-bin', 'cargo tree --bin acme', 'allow'],
  ['build-workspace', 'cargo build --locked --workspace', 'allow'],
  ['build-bin', 'cargo build --locked --bin acme', 'allow'],
  ['build-bin-equals', 'cargo build --locked --bin=acme', 'allow'],
  ['build-bin-target-dir', 'cargo build --locked --offline --bin acme --jobs 4 --target-dir target/build-check', 'allow'],
  ['build-bin-bare', 'cargo build --bin', 'allow'],
  ['check-workspace', 'cargo check --locked --workspace', 'allow'],
  ['check-bin', 'cargo check --locked --bin acme', 'allow'],
  ['clippy-workspace', 'cargo clippy --locked --workspace --all-targets', 'allow'],
  ['clippy-workspace-lints', 'cargo clippy --workspace --all-targets -- -D warnings', 'allow'],
  ['clippy-bin', 'cargo clippy --locked --bin acme', 'allow'],
  ['test-workspace', 'cargo test --locked --workspace', 'allow'],
  ['test-bin', 'cargo test --locked --bin acme', 'allow'],
  ['test-bin-equals', 'cargo test --locked --bin=acme', 'allow'],
  ['run-bin', 'cargo run --bin acme -- /tmp/acme', 'allow'],
  ['init-bin', 'cargo init --bin', 'allow'],
  ['new-bin', 'cargo new --bin acme-app', 'allow'],
  ['nextest-workspace', 'cargo nextest run --locked --workspace', 'allow'],
  ['nextest-bin', 'cargo nextest run --locked --bin acme', 'allow'],
  ['toolchain-workspace', 'cargo +stable clippy --workspace --all-targets', 'allow'],
  ['toolchain-bin', 'cargo +stable build --bin acme', 'allow'],
  ['rustup-workspace', 'rustup run stable cargo test --workspace', 'allow'],
  ['rustup-bin', 'rustup run stable cargo build --bin acme', 'allow'],
  // Declared path options whose prefixes collided keep their outside-root review.
  ['workspace-root-outside', 'cargo nextest run --workspace-root /outside', 'ask'],
  ['workspace-root-equals-outside', 'cargo nextest list --workspace-root=/outside', 'ask'],
  ['binaries-metadata-outside', 'cargo nextest run --binaries-metadata /outside/binaries.json', 'ask'],
  ['binaries-metadata-equals-outside', 'cargo nextest list --binaries-metadata=/outside/binaries.json', 'ask'],
  ['build-bin-target-dir-outside', 'cargo build --locked --offline --bin acme --target-dir /outside/build-check', 'deny'],
  ['workspace-manifest-outside', 'cargo build --workspace --manifest-path /outside/Cargo.toml', 'deny'],
  ['workspace-config-override', 'cargo clippy --workspace --config build.rustc-wrapper="x"', 'ask'],
]);

const local = {cargo_executable: ['/opt/rust/bin/cargo'], rustup_executable: ['/opt/rust/bin/rustup']};
const localRows = [
  ['local-workspace', '/opt/rust/bin/cargo clippy --workspace --all-targets', 'allow'],
  ['local-bin', '/opt/rust/bin/cargo build --locked --bin acme', 'allow'],
  ['local-toolchain-workspace', '/opt/rust/bin/cargo +stable test --workspace', 'allow'],
  ['local-rustup-bin', '/opt/rust/bin/rustup run stable cargo build --bin acme', 'allow'],
  ['local-workspace-root-outside', '/opt/rust/bin/cargo nextest run --workspace-root /outside', 'ask'],
  ['local-binaries-metadata-outside', '/opt/rust/bin/cargo nextest run --binaries-metadata /outside/binaries.json', 'ask'],
].map(([name, command, expected]) => ({name: `option-prefixes-${name}`, argv: command.split(' '), settings: local, expected}));

export const cases = {schema_version: 2, cases: [
  ...rows.map(([name, request, expected]) => ({name: `option-prefixes-${name}`, ...request, expected})),
  ...localRows,
]};

export const caseFiles = async () => [...await retainedCases(previous, []), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Rust permissions ${version}

\`--workspace\` and \`--bin\` are now declared in Cargo's fallback path-checking
grammars (\`*-cargo-unlisted\` and \`*-cargo-program\`), so commands such as
\`cargo tree --workspace\`, \`cargo clippy --locked --workspace --all-targets\` and
\`cargo build --locked --bin acme\` are allowed without asking.

Previously, Shield's \`unknown_options: skip\` check treated \`--workspace\` as a
possible abbreviation of \`--workspace-root\` and \`--bin\` as a possible
abbreviation of \`--binaries-metadata\`. Declaring \`--workspace\` as a flag and
\`--bin\` as an optional-value option covers both \`--bin NAME\`/\`--bin=NAME\` and
flag uses such as \`cargo init --bin\`, while \`--workspace-root\` and
\`--binaries-metadata\` pointing outside approved folders continue to ask.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- rust\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-option-prefixes.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
