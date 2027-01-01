// Rust 0.3.2, issues #183, #191 and #192:
// - #183: allow `rustfmt --help=<topic>` (and `-h=<topic>`) across direct,
//   `rustup run <toolchain> rustfmt`, and local-executable routes, and allow
//   `rustfmt --print-config default|minimal|current` without a file path
//   (stdout only, cwd within read roots), while keeping `--print-config MODE PATH`
//   and config/override flags at Ask.
// - #191: permit `--config skip_children=true` (and `--config=skip_children=true`)
//   in `*-rustfmt-files` and exempt that exact closed form from
//   `*-rustfmt-execution-overrides` via `except_options`, keeping other `--config`
//   values, `--config-path`, `-Z`, `@file` at Ask and outside/protected `.rs`
//   files at Deny.
// - #192: declare non-path Cargo and Nextest value options (including `-E`,
//   `--filter-expr`, `--filterset`, `-p`, `--package`, `--features`, etc.) and
//   optional target selectors (`--test`, `--example`, `--bench`) on the twelve
//   Cargo fallback `argument_paths` grammars (`*-cargo-unlisted` and
//   `*-cargo-program`) so long filter expressions (>255 bytes) are not checked
//   as filesystem paths while keeping path-option and path-operand checks intact.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('rust', '0.3.1');
export const version = '0.3.2';
export const directory = packDirectory('rust', version);

export const addedRules = [
  'rustfmt-help-topic',
  'rustup-run-rustfmt-help',
  'local-rustfmt-help-topic',
  'local-rustup-run-rustfmt-help',
  'rustfmt-print-config-stdout',
  'rustup-run-rustfmt-print-config-stdout',
  'local-rustfmt-print-config-stdout',
  'local-rustup-run-rustfmt-print-config-stdout',
];
export const rustfmtRoutes = ['', 'rustup-run-', 'local-', 'local-rustup-run-'];
export const cargoFallbackRoutes = ['', 'toolchain-', 'rustup-run-', 'local-', 'local-toolchain-', 'local-rustup-run-'];
export const cargoFallbackRules = cargoFallbackRoutes.flatMap(route => [`${route}cargo-unlisted`, `${route}cargo-program`]);
export const nonPathCargoValues = [
  '-E', '--filter', '--filter-expr', '--filterset',
  '-p', '--package', '--features', '-F', '--exclude',
  '--profile', '--cargo-profile',
  '--test-threads', '--stress-count', '--stress-duration',
  '--partition', '--build-jobs', '--color', '--cargo-message-format',
  '-j', '--jobs', '--retries', '--no-tests', '--max-fail',
  '--show-progress', '--status-level', '--final-status-level',
  '--failure-output', '--success-output',
  '--message-format', '--message-format-version',
  '--platform-filter', '--flaky-result', '--max-progress-running',
  '--run-ignored', '--rerun',
];
export const cargoOptionalTargetValues = ['--test', '--example', '--bench'];
export const nowAllowed = ['rustfmt-inline-config-recommended'];

const toolchain = {regex: '[A-Za-z0-9][A-Za-z0-9._-]*'};
const helpTopic = {regex: '^(?:--help|-h)=[A-Za-z0-9._-]+$'};
const helpOrTopic = {regex: '^(?:--help|-h)(?:=[A-Za-z0-9._-]+)?$'};
const printConfigModes = {one_of: ['default', 'minimal', 'current']};
const skipChildrenOption = {name: '--config', match: 'skip_children=true', repeat: 'all'};

const printConfigStdout = prefix => ({
  kind: 'options',
  prefix,
  flags: [],
  values: [{name: '--print-config', match: printConfigModes, repeat: 'forbid'}],
  require_all: ['--print-config'],
  operands: false,
});

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  // 1. Issue #191: permit `--config skip_children=true` on rustfmt file rules
  //    and exempt that exact closed form from rustfmt execution overrides.
  for (const route of rustfmtRoutes) {
    const filesRule = findEntry(pack.rules, `${route}rustfmt-files`);
    filesRule.conditions.arguments.values.push(structuredClone(skipChildrenOption));
    filesRule.requirements.argument_paths.grammar.values.push(structuredClone(skipChildrenOption));

    const overridesRule = findEntry(pack.rules, `${route}rustfmt-execution-overrides`);
    const skipChildrenException = {...structuredClone(filesRule.conditions.arguments), require_all: ['--config']};
    overridesRule.conditions.arguments.except_options = [structuredClone(skipChildrenException)];

    if (route === 'rustup-run-' || route === 'local-rustup-run-') {
      const topRule = findEntry(pack.rules, route === 'rustup-run-' ? 'rustup-execution-overrides' : 'local-rustup-execution-overrides');
      topRule.conditions.arguments.except_options.push(skipChildrenException);
    }
  }

  // 2. Issue #192: declare non-path value options in Cargo fallback grammars so
  //    long filter expressions (-E / --filter-expr > 255 bytes) are not passed
  //    to operand path checks.
  for (const id of cargoFallbackRules) {
    const grammar = findEntry(pack.rules, id).requirements.argument_paths.grammar;
    for (const option of nonPathCargoValues) {
      if (!grammar.values.includes(option)) grammar.values.push(option);
    }
    grammar.optional_values ??= [];
    for (const option of cargoOptionalTargetValues) {
      if (!grammar.optional_values.includes(option)) grammar.optional_values.push(option);
    }
  }

  // 3. Issue #183: rustfmt topic help and stdout --print-config.
  const rustfmtExe = structuredClone(findEntry(pack.rules, 'rustfmt-files').conditions.executable);
  const rustupExe = structuredClone(findEntry(pack.rules, 'rustup-run-rustfmt-files').conditions.executable);
  const localRustfmtExe = structuredClone(findEntry(pack.rules, 'local-rustfmt-files').conditions.executable);
  const localRustupExe = structuredClone(findEntry(pack.rules, 'local-rustup-run-rustfmt-files').conditions.executable);
  const rustupPrefix = ['run', structuredClone(toolchain), 'rustfmt'];

  pack.rules.push(
    {
      id: 'rustfmt-help-topic',
      decision: 'allow',
      reason: 'Print rustfmt built-in help for a topic.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(rustfmtExe),
        arguments: {kind: 'sequence', prefix: [helpTopic], rest: {kind: 'none'}},
      },
    },
    {
      id: 'rustup-run-rustfmt-help',
      decision: 'allow',
      reason: 'Print rustfmt built-in help or topic help through rustup.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(rustupExe),
        arguments: {kind: 'sequence', prefix: [...rustupPrefix, helpOrTopic], rest: {kind: 'none'}},
      },
    },
    {
      id: 'local-rustfmt-help-topic',
      decision: 'allow',
      reason: 'Print rustfmt built-in help for a topic.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(localRustfmtExe),
        arguments: {kind: 'sequence', prefix: [helpTopic], rest: {kind: 'none'}},
      },
    },
    {
      id: 'local-rustup-run-rustfmt-help',
      decision: 'allow',
      reason: 'Print rustfmt built-in help or topic help through rustup.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(localRustupExe),
        arguments: {kind: 'sequence', prefix: [...rustupPrefix, helpOrTopic], rest: {kind: 'none'}},
      },
    },
    {
      id: 'rustfmt-print-config-stdout',
      decision: 'allow',
      reason: 'Print rustfmt configuration to standard output without writing a file.',
      conditions: {
        domain: 'argv',
        executable: rustfmtExe,
        cwd: {within: {root: 'read'}},
        arguments: printConfigStdout([]),
      },
    },
    {
      id: 'rustup-run-rustfmt-print-config-stdout',
      decision: 'allow',
      reason: 'Print rustfmt configuration to standard output through rustup without writing a file.',
      conditions: {
        domain: 'argv',
        executable: rustupExe,
        cwd: {within: {root: 'read'}},
        arguments: printConfigStdout(rustupPrefix),
      },
    },
    {
      id: 'local-rustfmt-print-config-stdout',
      decision: 'allow',
      reason: 'Print rustfmt configuration to standard output without writing a file.',
      conditions: {
        domain: 'argv',
        executable: localRustfmtExe,
        cwd: {within: {root: 'read'}},
        arguments: printConfigStdout([]),
      },
    },
    {
      id: 'local-rustup-run-rustfmt-print-config-stdout',
      decision: 'allow',
      reason: 'Print rustfmt configuration to standard output through rustup without writing a file.',
      conditions: {
        domain: 'argv',
        executable: localRustupExe,
        cwd: {within: {root: 'read'}},
        arguments: printConfigStdout(rustupPrefix),
      },
    },
  );
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const rustfmt = index.commands.find(command => command.name === 'rustfmt');
  for (const id of ['rustfmt-help-topic', 'rustfmt-print-config-stdout']) {
    if (rustfmt && !rustfmt.rule_ids.includes(id)) rustfmt.rule_ids.push(id);
  }
  const rustup = index.commands.find(command => command.name === 'rustup');
  for (const id of ['rustup-run-rustfmt-help', 'rustup-run-rustfmt-print-config-stdout']) {
    if (rustup && !rustup.rule_ids.includes(id)) rustup.rule_ids.push(id);
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

const paired = rows => rows.flatMap(([name, argv, source, ...rest]) => [
  [name, {argv}, ...rest], [`${name}-shell`, shell(source), ...rest]]);

// 280+ byte Nextest filter expression exceeding NAME_MAX (255 bytes).
const longFilterExpr = Array.from({length: 15}, (_, i) => `test(${String.fromCharCode(97 + i).repeat(10)})`).join(' | ');

const rows = [
  ...bothForms([
    // #183: rustfmt topic help & stdout --print-config
    ['help-config', 'rustfmt --help=config', 'allow'],
    ['help-file-lines', 'rustfmt --help=file-lines', 'allow'],
    ['help-short-config', 'rustfmt -h=config', 'allow'],
    ['help-plain', 'rustfmt --help', 'allow'],
    ['rustup-help', 'rustup run stable rustfmt --help', 'allow'],
    ['rustup-help-config', 'rustup run stable rustfmt --help=config', 'allow'],
    ['rustup-h-config', 'rustup run nightly rustfmt -h=config', 'allow'],
    ['print-config-default', 'rustfmt --print-config default', 'allow'],
    ['print-config-minimal', 'rustfmt --print-config minimal', 'allow'],
    ['print-config-current', 'rustfmt --print-config current', 'allow'],
    ['print-config-equals', 'rustfmt --print-config=default', 'allow'],
    ['rustup-print-config-default', 'rustup run stable rustfmt --print-config default', 'allow'],
    ['rustup-print-config-current', 'rustup run stable rustfmt --print-config current', 'allow'],
    ['print-config-path', 'rustfmt --print-config default rustfmt.toml', 'ask'],
    ['print-config-minimal-path', 'rustfmt --print-config minimal rustfmt.toml', 'ask'],
    ['print-config-current-path', 'rustfmt --print-config current src/lib.rs', 'ask'],
    ['rustup-print-config-path', 'rustup run stable rustfmt --print-config default rustfmt.toml', 'ask'],
    ['print-config-unknown-mode', 'rustfmt --print-config unknown', 'ask'],
    ['print-config-with-config-path', 'rustfmt --print-config current --config-path /outside/rustfmt.toml', 'ask'],
    ['help-with-extra-file', 'rustfmt --help=config src/lib.rs', 'ask'],
    ['help-empty-topic', 'rustfmt --help=', 'ask'],
    // #191: rustfmt --config skip_children=true
    ['skip-children-separate', 'rustfmt --edition 2024 --config skip_children=true src/lib.rs', 'allow'],
    ['skip-children-check', 'rustfmt --edition 2024 --check --config skip_children=true src/lib.rs', 'allow'],
    ['skip-children-equals', 'rustfmt --edition 2024 --config=skip_children=true src/lib.rs', 'allow'],
    ['rustup-skip-children', 'rustup run stable rustfmt --edition 2024 --config skip_children=true src/lib.rs', 'allow'],
    ['rustup-skip-children-equals', 'rustup run stable rustfmt --check --config=skip_children=true src/lib.rs', 'allow'],
    ['skip-children-false', 'rustfmt --edition 2024 --config skip_children=false src/lib.rs', 'ask'],
    ['skip-children-multi-key', 'rustfmt --edition 2024 --config skip_children=true,max_width=100 src/lib.rs', 'ask'],
    ['skip-children-other-key', 'rustfmt --edition 2024 --config max_width=100 src/lib.rs', 'ask'],
    ['skip-children-second-config', 'rustfmt --config skip_children=true --config max_width=100 src/lib.rs', 'ask'],
    ['skip-children-with-z', 'rustfmt --config skip_children=true -Z unstable-options src/lib.rs', 'ask'],
    ['skip-children-with-config-path', 'rustfmt --config skip_children=true --config-path rustfmt.toml src/lib.rs', 'ask'],
    ['skip-children-with-at-file', 'rustfmt --config skip_children=true @files.txt', 'ask'],
    ['skip-children-no-files', 'rustfmt --config skip_children=true', 'ask'],
    ['skip-children-outside-file', 'rustfmt --edition 2024 --config skip_children=true /outside/lib.rs', 'deny'],
    ['skip-children-protected-file', 'rustfmt --edition 2024 --config skip_children=true .shield/lib.rs', 'deny'],
    // #192: negative path boundaries preserved on cargo-unlisted / nextest
    ['nextest-manifest-outside', 'cargo nextest run --manifest-path /outside/Cargo.toml', 'deny'],
    ['nextest-target-dir-outside', 'cargo nextest run --target-dir /outside', 'deny'],
    ['cargo-unlisted-operand-outside', 'cargo tree /outside/Cargo.toml', 'ask'],
    ['cargo-unlisted-operand-protected', 'cargo tree .shield/config.yml', 'ask'],
  ]),
  ...paired([
    // #192: long Nextest -E / --filter-expr / --filterset (>255 bytes)
    ['nextest-long-short-e', ['cargo', 'nextest', 'run', '--locked', '--offline', '-E', longFilterExpr], `cargo nextest run --locked --offline -E '${longFilterExpr}'`, 'allow'],
    ['nextest-long-filter-expr', ['cargo', 'nextest', 'run', '--locked', '--filter-expr', longFilterExpr], `cargo nextest run --locked --filter-expr '${longFilterExpr}'`, 'allow'],
    ['nextest-long-filter-expr-equals', ['cargo', 'nextest', 'run', `--filter-expr=${longFilterExpr}`], `cargo nextest run --filter-expr='${longFilterExpr}'`, 'allow'],
    ['nextest-long-filterset', ['cargo', 'nextest', 'run', '--filterset', longFilterExpr], `cargo nextest run --filterset '${longFilterExpr}'`, 'allow'],
    ['nextest-list-long-e', ['cargo', 'nextest', 'list', '-E', longFilterExpr], `cargo nextest list -E '${longFilterExpr}'`, 'allow'],
    ['toolchain-nextest-long-e', ['cargo', '+stable', 'nextest', 'run', '--locked', '-E', longFilterExpr], `cargo +stable nextest run --locked -E '${longFilterExpr}'`, 'allow'],
    ['rustup-nextest-long-e', ['rustup', 'run', 'stable', 'cargo', 'nextest', 'run', '--locked', '-E', longFilterExpr], `rustup run stable cargo nextest run --locked -E '${longFilterExpr}'`, 'allow'],
    ['nextest-long-e-manifest-outside', ['cargo', 'nextest', 'run', '-E', longFilterExpr, '--manifest-path', '/outside/Cargo.toml'], `cargo nextest run -E '${longFilterExpr}' --manifest-path /outside/Cargo.toml`, 'deny'],
    ['nextest-long-e-target-outside', ['cargo', 'nextest', 'run', '-E', longFilterExpr, '--target-dir', '/outside'], `cargo nextest run -E '${longFilterExpr}' --target-dir /outside`, 'deny'],
  ]),
];

const local = {
  cargo_executable: ['/opt/rust/bin/cargo'],
  rustfmt_executable: ['/opt/rust/bin/rustfmt'],
  rustup_executable: ['/opt/rust/bin/rustup'],
};
const localRows = [
  ['local-help-config', ['/opt/rust/bin/rustfmt', '--help=config'], 'allow'],
  ['local-print-config-default', ['/opt/rust/bin/rustfmt', '--print-config', 'default'], 'allow'],
  ['local-print-config-path', ['/opt/rust/bin/rustfmt', '--print-config', 'default', 'rustfmt.toml'], 'ask'],
  ['local-rustup-help-config', ['/opt/rust/bin/rustup', 'run', 'stable', 'rustfmt', '--help=config'], 'allow'],
  ['local-rustup-print-config', ['/opt/rust/bin/rustup', 'run', 'stable', 'rustfmt', '--print-config', 'current'], 'allow'],
  ['local-rustup-print-config-path', ['/opt/rust/bin/rustup', 'run', 'stable', 'rustfmt', '--print-config', 'default', 'rustfmt.toml'], 'ask'],
  ['local-skip-children', ['/opt/rust/bin/rustfmt', '--edition', '2024', '--config', 'skip_children=true', 'src/lib.rs'], 'allow'],
  ['local-skip-children-equals', ['/opt/rust/bin/rustfmt', '--check', '--config=skip_children=true', 'src/lib.rs'], 'allow'],
  ['local-skip-children-other', ['/opt/rust/bin/rustfmt', '--config', 'max_width=100', 'src/lib.rs'], 'ask'],
  ['local-skip-children-outside', ['/opt/rust/bin/rustfmt', '--config', 'skip_children=true', '/outside/lib.rs'], 'deny'],
  ['local-rustup-skip-children', ['/opt/rust/bin/rustup', 'run', 'stable', 'rustfmt', '--config', 'skip_children=true', 'src/lib.rs'], 'allow'],
  ['local-nextest-long-e', ['/opt/rust/bin/cargo', 'nextest', 'run', '--locked', '-E', longFilterExpr], 'allow'],
  ['local-toolchain-nextest-long-e', ['/opt/rust/bin/cargo', '+stable', 'nextest', 'run', '-E', longFilterExpr], 'allow'],
  ['local-rustup-nextest-long-e', ['/opt/rust/bin/rustup', 'run', 'stable', 'cargo', 'nextest', 'run', '-E', longFilterExpr], 'allow'],
  ['local-nextest-long-e-outside', ['/opt/rust/bin/cargo', 'nextest', 'run', '-E', longFilterExpr, '--manifest-path', '/outside/Cargo.toml'], 'deny'],
].map(([name, argv, expected]) => ({name: `rustfmt-help-${name}`, argv, settings: local, expected}));

export const cases = {
  schema_version: 2,
  cases: [
    ...rows.map(([name, request, expected]) => ({name: `rustfmt-help-${name}`, ...request, expected})),
    ...localRows,
  ],
};

export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Rust permissions ${version}

## \`rustfmt --help=TOPIC\`, stdout \`--print-config\`, and \`--config skip_children=true\`

- \`rustfmt --help=TOPIC\` and \`rustfmt -h=TOPIC\` (such as \`rustfmt --help=config\`)
  are now allowed across direct \`rustfmt\`, \`rustup run TOOLCHAIN rustfmt\`, and
  configured local executables.
- \`rustfmt --print-config default|minimal|current\` (and \`--print-config=MODE\`)
  without a path operand prints configuration to standard output and is now
  allowed from approved readable folders.
- \`rustfmt --config skip_children=true\` and \`--config=skip_children=true\` (with
  optional \`--edition\`, \`--check\`, \`-v\`/\`--verbose\`, \`-q\`/\`--quiet\`) are now
  allowed on \`.rs\` files inside approved write folders across direct, \`rustup run\`,
  and local-executable routes, while other \`--config\` values, \`--config-path\`,
  \`-Z\`, \`@file\`, and \`--print-config MODE FILE\` continue to ask and outside or
  protected \`.rs\` files remain denied.

## Long Cargo and Nextest non-path option values

- Non-path Cargo and Nextest value options (such as \`-E\`, \`--filter-expr\`,
  \`--filterset\`, \`-p\`/\`--package\`, \`--features\`, \`--profile\`, \`--test-threads\`,
  \`--status-level\`, \`--final-status-level\`, and optional target selectors
  \`--test\`, \`--example\`, \`--bench\`) are now declared in the twelve Cargo
  fallback \`argument_paths\` grammars (\`*-cargo-unlisted\` and \`*-cargo-program\`),
  so \`cargo nextest run -E '...'\` expressions longer than 255 bytes are no longer
  validated as filesystem paths while \`--manifest-path\`, \`--target-dir\`,
  \`--workspace-root\`, and outside or protected file operands continue to ask.

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with \`npm run build:pack -- rust\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-rustfmt-help.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    commands: await commandIndex(),
    guide: guide(),
  });
}

if (isMain(import.meta.url)) await build();
