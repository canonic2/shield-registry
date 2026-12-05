import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { destination as previous } from './build-rust-review-reasons.mjs';

export const destination = new URL('../packs/canonic/rust/0.2.6/', import.meta.url);
const packFile = name => new URL(name, destination);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export async function rustCommandEnvironmentPack() {
  const pack = await read('pack.yml');
  pack.version = '0.2.6';
  pack.engines.shield = '>=0.66.0, <1.0.0';
  pack.capabilities.push('command-environment-v1');
  for (const rule of pack.rules.filter(rule => /(?:^|-)rustc-V$/.test(rule.id))) {
    const verboseVersion = structuredClone(rule);
    verboseVersion.id = rule.id.replace(/-V$/, '-verbose-version');
    const args = verboseVersion.conditions.arguments;
    const words = args.values ?? args.prefix;
    words[words.length - 1] = '-vV';
    pack.rules.push(verboseVersion);
  }
  for (const rule of pack.rules.filter(rule => /(?:^|-)cargo-nextest-run(?:-target-file)?$/.test(rule.id))) {
    rule.requirements.command_environment = { RUST_BACKTRACE: { exact: '1' } };
    rule.on_unmet.message += ' For shell assignments, use only RUST_BACKTRACE=1.';
  }
  return pack;
}

export function rustCommandEnvironmentCases(withBaseline = false, modelsEnvOptions = false) {
  const run = 'cargo nextest run --locked --lib acme::';
  const unmodeled = withBaseline ? 'deny' : 'ask';
  const cases = [];
  for (const profile of ['loose', 'recommended', 'strict']) {
    const routine = profile === 'strict' ? 'ask' : 'allow';
    const literalEnv = modelsEnvOptions ? routine : (profile === 'strict' ? unmodeled : 'allow');
    const reviewedEnv = modelsEnvOptions ? 'ask' : unmodeled;
    cases.push({ name: `rustc-verbose-version-${profile}`, profile, expected: 'allow',
      argv: ['rustc', '-vV'] });
    for (const [name, argv, expected] of [
      ['build', ['cargo', 'build', '--locked', '--package', 'example'], routine],
      ['metadata', ['cargo', 'metadata', '--format-version=1', '--no-deps', '--quiet'],
        withBaseline ? routine : 'allow'],
      ['xtask-help', ['cargo', 'xtask', '--help'], 'ask'],
    ]) cases.push({name: `${name}-${profile}`, profile, argv, expected});
    for (const [name, source, expected] of [
      ['plain', run, routine],
      ['shell-assignment', `RUST_BACKTRACE=1 ${run}`, routine],
      ['env-assignment', `env RUST_BACKTRACE=1 ${run}`, literalEnv],
      ['env-system-path', `/usr/bin/env RUST_BACKTRACE=1 ${run}`, literalEnv],
      ['env-unknown-value', `env RUST_BACKTRACE=other ${run}`, 'deny'],
      ['env-extra-assignment', `env RUST_BACKTRACE=1 RUSTC_WRAPPER=other ${run}`, 'deny'],
      ['env-code-loading-assignment', `env NODE_OPTIONS=--require=./other.js ${run}`, 'deny'],
      // Shield 0.73 parses these options before checking the child command
      // and its literal assignments. Other env options still follow review.
      ['env-unset', `env -u PATH RUST_BACKTRACE=1 ${run}`, modelsEnvOptions ? literalEnv : unmodeled],
      ['env-clear', `env -i RUST_BACKTRACE=1 ${run}`, modelsEnvOptions ? literalEnv : unmodeled],
      ['env-separator', `env -- RUST_BACKTRACE=1 ${run}`, modelsEnvOptions ? literalEnv : unmodeled],
      ['env-split', `env -S 'RUST_BACKTRACE=1 ${run}'`, unmodeled],
      ['env-change-directory', `env -C .. RUST_BACKTRACE=1 ${run}`, reviewedEnv],
      ['env-outside-manifest', `env RUST_BACKTRACE=1 ${run} --manifest-path=../Cargo.toml`, 'deny'],
      ['env-unlisted-command', 'env RUST_BACKTRACE=1 cargo clean', reviewedEnv],
    ]) cases.push({ name: `${name}-${profile}`, profile, expected,
      input: { kind: 'shell', dialect: 'bash', dialect_version: null, source, original_input: {} } });
  }
  return { schema_version: 1, cases };
}

export const guide = `# Rust permissions 0.2.6

Requires Shield \`>=0.66.0, <1.0.0\`.

The exact compiler identity query \`rustc -vV\` is allowed in every profile,
including the existing executable bindings and rustup routes.

Loose and Recommended allow \`env RUST_BACKTRACE=1 cargo nextest run\` and
\`RUST_BACKTRACE=1 cargo nextest run\` when the Nextest command meets the
existing path and argument checks. Shield checks the assignment on the
Cargo rule. The launcher form uses literal assignments with no env options.

To set a different supported backtrace mode, use the existing Nextest form
\`cargo nextest run --config 'env.RUST_BACKTRACE="full"'\`.

See [Rust 0.2.5](../0.2.5/README.md) for profiles and other commands.

Generate with \`node scripts/build-rust-command-environment.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/rust-command-environment.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', 'cases.json'])
    await copyFile(new URL(name, previous), packFile(name));
  // Keep the policy under Shield's registry artifact size limit.
  await writeFile(packFile('pack.yml'), JSON.stringify(await rustCommandEnvironmentPack()) + '\n');
  const inventory = await read('commands.json');
  for (const command of inventory.commands) {
    command.rule_ids = command.rule_ids.flatMap(id => /(?:^|-)rustc-V$/.test(id)
      ? [id, id.replace(/-V$/, '-verbose-version')] : [id]);
  }
  for (const [name, document] of [
    ['commands.json', inventory],
    ['cases-2.json', rustCommandEnvironmentCases()],
  ]) await writeFile(packFile(name), JSON.stringify(document, null, 2) + '\n');
  await writeFile(packFile('README.md'), guide);
}
