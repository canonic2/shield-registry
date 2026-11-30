import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {nextestCases} from './rust-nextest-cases.mjs';

export const previous = new URL('../packs/canonic/rust/0.2.2/', import.meta.url);
export const destination = new URL('../packs/canonic/rust/0.2.3/', import.meta.url);

const diagnostics = {name: '--config', match: {
  regex: `env\\.(RUST_BACKTRACE|RUST_LIB_BACKTRACE)[ \\t]*=[ \\t]*("(0|1|full)"|'(0|1|full)')`,
}};
const runnerFlags = ['--no-pager', '-h', '--help', '--all', '--ff', '--nff', '--no-input-handler',
  '--ignore-rust-version', '--future-incompat-report', '--override-version-check', '--unit-graph'];
const runnerValues = ['-P', '--platform-filter', '--flaky-result', '--max-progress-running', '--message-format-version'];
const historyId = {regex: 'latest|[a-fA-F0-9]{1,32}|[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}'};

function nextestRun(grammar) {
  grammar.flags.push(...runnerFlags);
  grammar.values.push(...runnerValues, {name: '-R', match: historyId}, {name: '--rerun', match: historyId}, diagnostics);
  grammar.optional_values = ['--timings'];
  grammar.leading?.values.push(diagnostics);
  return grammar;
}

export async function rustPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.2.3';
  pack.engines.shield = '>=0.65.1, <1.0.0';
  pack.capabilities.push('risk-token-exceptions-v1');
  pack.capabilities.sort();
  const rules = new Map(pack.rules.map(rule => [rule.id, rule]));
  for (const rule of rules.values()) {
    if (!/-nextest-run(?:-target-file)?$/.test(rule.id)) continue;
    const grammar = nextestRun(rule.conditions.arguments);
    rule.requirements.argument_paths.grammar = structuredClone(grammar);
  }
  // Generic Cargo and rustup scanners also inspect nested routes. Exempt a
  // diagnostic only when the entire corresponding Nextest route parses.
  const routes = new Map([
    ['cargo', ['cargo', 'toolchain-cargo']], ['toolchain-cargo', ['toolchain-cargo']],
    ['rustup', ['rustup-run-cargo']], ['rustup-run-cargo', ['rustup-run-cargo']],
  ]);
  for (const bound of ['', 'local-']) {
    for (const [guard, lanes] of routes) {
      rules.get(`${bound}${guard}-execution-overrides`).conditions.arguments.except_options = lanes.flatMap(lane =>
        ['', '-target-file'].map(suffix => {
          const grammar = structuredClone(rules.get(`${bound}${lane}-nextest-run${suffix}`).conditions.arguments);
          grammar.require_all = [...(grammar.require_all ?? []), '--config'];
          return grammar;
        }));
    }
  }
  return pack;
}

export async function rustCases() {
  const fixtures = JSON.parse(await readFile(new URL('cases.json', previous)));
  fixtures.cases.push(...nextestCases);
  return fixtures;
}

export async function guide() {
  const prior = await readFile(new URL('README.md', previous), 'utf8');
  return prior.replace('# Rust permissions 0.2.2', '# Rust permissions 0.2.3')
    .replace('>=0.55.0, <1.0.0', '>=0.65.1, <1.0.0')
    .replace('build-rust-development.mjs', 'build-rust-nextest.mjs')
    .replace('rust-development.test.mjs', 'rust-nextest.test.mjs')
    .replace('Configuration overrides, custom debuggers and tracers, and reusing archived\nbuilds through Nextest run or list require review.', `Nextest runs can set Rust backtraces with \`--config 'env.RUST_BACKTRACE="full"'\`.
The same test filters, reporting flags and path checks apply with backtraces
enabled. Cargo config overrides for compilers, runners and other settings,
custom debuggers or tracers, and archived builds require review. This pack needs
Shield with the risk-token-exceptions-v1 capability.`);
}

async function build() {
  await mkdir(destination, {recursive: true});
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await rustPack()) + '\n');
  await writeFile(new URL('cases.json', destination), JSON.stringify(await rustCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), await guide());
  for (const name of ['commands.json', 'LICENSE']) await copyFile(new URL(name, previous), new URL(name, destination));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
