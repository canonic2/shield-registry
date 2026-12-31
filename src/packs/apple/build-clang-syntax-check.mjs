// Apple 0.3.2, issues #184 and #189.
// - #184: Allow read-only `xcrun [--sdk NAME] clang` and `clang++` syntax
//   checks when `-fsyntax-only` is present, source and local include/framework
//   paths are inside approved read folders, options come from a closed reviewed
//   list, and `DEVELOPER_DIR` / `TOOLCHAINS` are unset and declared in
//   `code_variables`.
// - #189: Accept `--verbose` as an optional numeric value (`--verbose` or
//   `--verbose=N`) on `codesign-investigate-verify`, `codesign-investigate-display`
//   and their `xcrun` counterparts, and exclude `--verify`, `--display` and `-d`
//   from `codesign-default` / `xcrun-codesign-default-*` so read-only
//   verification and display on approved read folders are not overridden by
//   `codesign-default`'s write-root check.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, readable, regex} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('apple', '0.3.1');
export const version = '0.3.2';
export const directory = packDirectory('apple', version);

export const addedRules = [
  'xcrun-clang-syntax-check',
  'xcrun-clang-syntax-check-sdk-sysroot',
  'xcrun-clang-requires-syntax-only',
];
export const changedCodesignRules = [
  'codesign-investigate-verify',
  'xcrun-codesign-investigate-verify',
  'codesign-investigate-display',
  'xcrun-codesign-investigate-display',
  'codesign-default',
  'xcrun-codesign-default-0',
  'xcrun-codesign-default-1',
  'xcrun-codesign-default-2',
  'xcrun-codesign-default-3',
];
export const addedCapabilities = ['code-variables-v1', 'environment-unset-or-empty-v1'];
export const codeVariables = [
  {name: 'DEVELOPER_DIR', reason: 'Selects an alternate Xcode developer directory and toolchain.'},
  {name: 'TOOLCHAINS', reason: 'Selects an alternate Xcode toolchain.'},
];

const sdkName = '(?:macosx|iphoneos|iphonesimulator|appletvos|appletvsimulator|watchos|watchsimulator|xros|xrsimulator|driverkit)(?:[0-9]+(?:\\.[0-9]+)*)?';
const xcodeSdkPath = '/(?:Applications/Xcode(?:[A-Za-z0-9._ -]*\\.app)?/Contents/Developer/Platforms/[A-Za-z0-9_.-]+\\.platform/Developer/SDKs/[A-Za-z0-9_.-]+\\.sdk|Library/Developer/CommandLineTools/SDKs/[A-Za-z0-9_.-]+\\.sdk)';

const sdkOption = {name: '--sdk', match: regex(sdkName)};
const safeNonPathValues = [
  // Only safe -f flags; leaves out -fplugin=, -fpass-plugin=, -fmodules-cache-path=, etc.
  {name: '-f', match: {one_of: [
    'syntax-only', 'objc-arc', 'no-objc-arc', 'modules', 'no-modules',
    'objc-exceptions', 'exceptions', 'no-exceptions', 'rtti', 'no-rtti',
    'blocks', 'no-blocks', 'objc-weak', 'objc-arc-exceptions',
    'color-diagnostics', 'no-color-diagnostics', 'diagnostics-show-option',
    'caret-diagnostics', 'strict-aliasing', 'no-strict-aliasing', 'PIC', 'pic',
  ]}},
  // Warning flags only; excludes -Wp,..., -Wl,..., -Wa,... (which contain commas).
  {name: '-W', match: regex('(?:no-)?(?:error(?:=[A-Za-z0-9_+-]+)?|[A-Za-z][A-Za-z0-9_+-]*)')},
  // Language standard (-std=..., --std=...).
  {name: '-s', match: regex('td=[A-Za-z0-9_+.-]+')},
  {name: '--std', match: regex('[A-Za-z0-9_+.-]+')},
  // Target selection (-target TRIPLE or --target=TRIPLE).
  {name: '-t', match: 'arget'},
  {name: '--target', match: regex('[A-Za-z0-9][A-Za-z0-9._-]*')},
  // Explicit source language.
  {name: '-x', match: {one_of: ['c', 'c++', 'c-header', 'c++-header', 'objective-c', 'objective-c++', 'objective-c-header', 'objective-c++-header']}},
  // Macro definitions / undefinitions.
  {name: '-D', match: regex('[A-Za-z_][A-Za-z0-9_]*(?:=[A-Za-z0-9_./+-]*)?')},
  {name: '-U', match: regex('[A-Za-z_][A-Za-z0-9_]*')},
  // Deployment target version flags.
  {name: '-m', match: regex('(?:ios-simulator-version-min|iphoneos-version-min|macosx-version-min|tvos-version-min|watchos-version-min|appletvos-version-min|appletvsimulator-version-min|xros-version-min|xrsimulator-version-min)=[0-9]+(?:\\.[0-9]+)*')},
];
const safeFlags = ['-w', '-P'];
// Source file operands (and any -target triple / approved -isysroot path); rejects @FILE and -*.
const sourceOperands = {match: regex('[^@-].*'), min: 1, max: 256};

function syntaxRule(id, executable, prefix, {interleaved = false, includeApprovedSysroot = false} = {}) {
  const pathValues = ['-I', '-F', ...(includeApprovedSysroot ? ['--sysroot'] : [])];
  const values = [...safeNonPathValues, ...pathValues, ...(includeApprovedSysroot ? [{name: '-i', match: 'sysroot'}] : [])];
  const leading = interleaved
    ? {flags: safeFlags, values: [sdkOption, ...safeNonPathValues], interleaved: true, short_clusters: false, short_attached: true}
    : {flags: [], values: [sdkOption], short_clusters: false, short_attached: false};
  const grammar = {
    kind: 'options',
    prefix,
    leading,
    flags: safeFlags,
    values,
    operands: sourceOperands,
    ...(interleaved ? {} : {require_all: ['-f']}),
    short_clusters: false,
    short_attached: true,
  };
  const optionPaths = Object.fromEntries(pathValues.map(name => [name, structuredClone(readable)]));
  return {
    id,
    decision: 'allow',
    reason: 'Check C, C++ or Objective-C++ syntax with xcrun clang -fsyntax-only without writing files or loading plugins.',
    // Keep argument_paths in conditions so an outside-project Xcode SDK path
    // in `-isysroot` simply falls through to `xcrun-clang-syntax-check-sdk-sysroot`
    // instead of emitting an unmet Ask that overrides it.
    conditions: {
      domain: 'argv',
      executable: structuredClone(executable),
      cwd: {within: {root: 'read'}},
      environment: {unset_or_empty: ['DEVELOPER_DIR', 'TOOLCHAINS']},
      arguments: structuredClone(grammar),
      argument_paths: {
        grammar,
        options: optionPaths,
        operands: structuredClone(readable),
      },
    },
  };
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const cap of addedCapabilities) {
    if (!pack.capabilities.includes(cap)) pack.capabilities.push(cap);
  }
  pack.code_variables = structuredClone(codeVariables);
  // #189: support `--verbose` and `--verbose=N` on codesign verify/display,
  // and keep read-only verify/display out of `codesign-default`'s write check.
  for (const id of ['codesign-investigate-verify', 'xcrun-codesign-investigate-verify',
    'codesign-investigate-display', 'xcrun-codesign-investigate-display']) {
    const rule = findEntry(pack.rules, id);
    for (const grammar of [rule.conditions.arguments, rule.requirements.argument_paths.grammar]) {
      grammar.flags = grammar.flags.filter(flag => flag !== '--verbose');
      grammar.optional_values ??= [];
      grammar.optional_values.push('--verbose');
    }
  }
  for (const id of ['codesign-default', 'xcrun-codesign-default-0', 'xcrun-codesign-default-1',
    'xcrun-codesign-default-2', 'xcrun-codesign-default-3']) {
    const rule = findEntry(pack.rules, id);
    rule.conditions.arguments.rest.match = {not: regex('(?s)(?:--entitlements|--verify|--display|-d)')};
  }
  const executable = findEntry(pack.rules, 'xcrun-review').conditions.executable;
  const compiler = {one_of: ['clang', 'clang++']};
  const sdkPath = regex(xcodeSdkPath);
  pack.rules.push(
    syntaxRule('xcrun-clang-syntax-check', executable, [compiler], {includeApprovedSysroot: true}),
    syntaxRule('xcrun-clang-syntax-check-sdk-sysroot', executable, [compiler, '-isysroot', sdkPath], {interleaved: true}),
    // Require `-fsyntax-only` specifically whenever the syntax-check Allow rules match.
    {
      id: 'xcrun-clang-requires-syntax-only',
      decision: 'ask',
      reason: 'Review xcrun clang invocations without -fsyntax-only, which can compile or link output files.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(executable),
        arguments: {
          kind: 'options',
          prefix: [compiler],
          leading: {flags: [], values: [sdkOption], short_clusters: false, short_attached: false},
          flags: [],
          values: [{name: '-f', match: {not: 'syntax-only'}}],
          operands: true,
          unknown_options: 'skip',
          short_clusters: false,
          short_attached: true,
        },
      },
    },
  );
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const xcrun = index.commands.find(entry => entry.name === 'xcrun');
  for (const id of addedRules) {
    if (!xcrun.rule_ids.includes(id)) xcrun.rule_ids.push(id);
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

const simSdk = '/Applications/Xcode.app/Contents/Developer/Platforms/iPhoneSimulator.platform/Developer/SDKs/iPhoneSimulator26.2.sdk';
const cltSdk = '/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk';

const allowRows = [
  ['issue-request', 'xcrun --sdk iphonesimulator clang -fsyntax-only -Wall -fobjc-arc -std=c++20 -target arm64-apple-ios16.4-simulator ios/View.mm'],
  ['clang-bare', 'xcrun clang -fsyntax-only ios/View.mm'],
  ['clangxx', 'xcrun --sdk macosx clang++ -fsyntax-only -Wall -Wextra -std=c++20 -I include -F ios/Frameworks ios/View.mm'],
  ['flags-before-syntax-only', 'xcrun --sdk iphonesimulator clang -Wall -fobjc-arc -fsyntax-only -x objective-c++ -fmodules ios/View.mm'],
  ['target-equals', 'xcrun --sdk iphonesimulator clang -fsyntax-only --target=arm64-apple-ios16.4-simulator -DDEBUG=1 ios/View.mm'],
  ['approved-isysroot', 'xcrun clang -fsyntax-only -isysroot sdks/local.sdk ios/View.mm'],
  ['xcode-isysroot', `xcrun --sdk iphonesimulator clang -fsyntax-only -Wall -isysroot ${simSdk} ios/View.mm`],
  ['clt-isysroot-before', `xcrun clang++ -isysroot ${cltSdk} -fsyntax-only -std=c++20 ios/View.mm`],
];

const askRows = bothForms([
  ['no-syntax-only', 'xcrun --sdk iphonesimulator clang -Wall -fobjc-arc ios/View.mm', 'ask'],
  ['no-syntax-only-sdk-sysroot', `xcrun --sdk iphonesimulator clang -Wall -fobjc-arc -isysroot ${simSdk} ios/View.mm`, 'ask'],
  ['plugin', 'xcrun --sdk iphonesimulator clang -fsyntax-only -fplugin=plugin.dylib ios/View.mm', 'ask'],
  ['pass-plugin', 'xcrun --sdk iphonesimulator clang -fsyntax-only -fpass-plugin=pass.dylib ios/View.mm', 'ask'],
  ['xclang-load', 'xcrun --sdk iphonesimulator clang -fsyntax-only -Xclang -load -Xclang plugin.dylib ios/View.mm', 'ask'],
  ['output-file', 'xcrun --sdk iphonesimulator clang -fsyntax-only -o out.o ios/View.mm', 'ask'],
  ['depfile-mf', 'xcrun --sdk iphonesimulator clang -fsyntax-only -MF deps.d ios/View.mm', 'ask'],
  ['cdb-mj', 'xcrun --sdk iphonesimulator clang -fsyntax-only -MJ compdb.json ios/View.mm', 'ask'],
  ['serialize-diagnostics', 'xcrun --sdk iphonesimulator clang -fsyntax-only -serialize-diagnostics out.dia ios/View.mm', 'ask'],
  ['modules-cache-path', 'xcrun --sdk iphonesimulator clang -fsyntax-only -fmodules-cache-path=/outside/cache ios/View.mm', 'ask'],
  ['wp-passthrough', 'xcrun --sdk iphonesimulator clang -fsyntax-only -Wp,-MD,/outside/deps.d ios/View.mm', 'ask'],
  ['response-file', 'xcrun --sdk iphonesimulator clang -fsyntax-only @args.rsp ios/View.mm', 'ask'],
  ['config-file', 'xcrun --sdk iphonesimulator clang -fsyntax-only --config clang.cfg ios/View.mm', 'ask'],
  ['toolchain', 'xcrun --toolchain org.swift.59 clang -fsyntax-only ios/View.mm', 'ask'],
  ['custom-sdk', 'xcrun --sdk /outside/custom.sdk clang -fsyntax-only ios/View.mm', 'ask'],
  ['outside-source', 'xcrun --sdk iphonesimulator clang -fsyntax-only /outside/View.mm', 'ask'],
  ['protected-source', 'xcrun --sdk iphonesimulator clang -fsyntax-only .env', 'ask'],
  ['outside-include', 'xcrun --sdk iphonesimulator clang -fsyntax-only -I /outside/include ios/View.mm', 'ask'],
  ['outside-framework', 'xcrun --sdk iphonesimulator clang -fsyntax-only -F /outside/Frameworks ios/View.mm', 'ask'],
  ['outside-isysroot', 'xcrun --sdk iphonesimulator clang -fsyntax-only -isysroot /outside/custom.sdk ios/View.mm', 'ask'],
  ['outside-include-before', 'xcrun --sdk iphonesimulator clang -I /outside/include -fsyntax-only ios/View.mm', 'ask'],
]);

const codesignRows = bothForms([
  ['verify-verbose', 'codesign --verify --deep --strict --verbose README.md', 'allow'],
  ['verify-verbose-level', 'codesign --verify --deep --strict --verbose=2 README.md', 'allow'],
  ['verify-short-verbose', 'codesign --verify --deep --strict -vv README.md', 'allow'],
  ['display-verbose-level', 'codesign --display --verbose=2 README.md', 'allow'],
  ['display-short-verbose-level', 'codesign -d --verbose=4 README.md', 'allow'],
  ['xcrun-verify-verbose-level', 'xcrun codesign --verify --deep --strict --verbose=2 README.md', 'allow'],
  ['xcrun-display-verbose-level', 'xcrun codesign --display --verbose=2 README.md', 'allow'],
  ['verify-verbose-outside-value', 'codesign --verify --verbose=/outside/x README.md', 'ask'],
  ['verify-outside', 'codesign --verify --deep --strict --verbose=2 /outside/App.app', 'ask'],
  ['display-outside', 'codesign --display --verbose=2 /outside/App.app', 'ask'],
]);

export const cases = {
  schema_version: 2,
  cases: [
    // Shell inputs carry an environment map so `unset_or_empty` for DEVELOPER_DIR/TOOLCHAINS can be verified.
    ...allowRows.map(([name, command]) => ({name: `clang-syntax-${name}`, input: {kind: 'shell', dialect: 'bash', dialect_version: null, source: command, original_input: {}}, expected: 'allow'})),
    ...askRows.map(([name, request, expected]) => ({name: `clang-syntax-${name}`, ...request, expected})),
    ...codesignRows.map(([name, request, expected]) => ({name: `codesign-read-${name}`, ...request, expected})),
    {
      name: 'clang-syntax-developer-dir-env',
      input: {
        kind: 'shell',
        dialect: 'bash',
        dialect_version: null,
        source: 'DEVELOPER_DIR=/outside/Developer xcrun --sdk iphonesimulator clang -fsyntax-only ios/View.mm',
        original_input: {},
      },
      expected: 'ask',
    },
    {
      name: 'clang-syntax-toolchains-env',
      input: {
        kind: 'shell',
        dialect: 'bash',
        dialect_version: null,
        source: 'TOOLCHAINS=swift xcrun --sdk iphonesimulator clang -fsyntax-only ios/View.mm',
        original_input: {},
      },
      expected: 'ask',
    },
  ],
};

export const caseFiles = async () => [...await retainedCases(previous, []), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Apple development permissions ${version}

\`xcrun [--sdk NAME] clang\` and \`clang++\` syntax checks with \`-fsyntax-only\`
are now allowed without asking when source files and local \`-I\` / \`-F\` /
\`-isysroot\` paths stay inside approved read folders (or standard Xcode /
Command Line Tools SDK directories for \`-isysroot\`) and options come from a
reviewed read-only set (\`-W…\`, \`-std=\`, \`-target\`, \`-x\`, \`-fobjc-arc\`,
\`-fmodules\`, \`-D\`, \`-U\`, deployment-target flags).

\`\`\`sh
xcrun --sdk iphonesimulator clang -fsyntax-only -Wall -fobjc-arc -std=c++20 -target arm64-apple-ios16.4-simulator ios/View.mm
\`\`\`

Options that load code (\`-fplugin=\`, \`-fpass-plugin=\`, \`-Xclang -load\`), write
files (\`-o\`, \`-MF\`, \`-MJ\`, \`-serialize-diagnostics\`, \`-fmodules-cache-path=\`,
\`-Wp,…\`), read response or configuration files (\`@FILE\`, \`--config\`), select a
custom \`--toolchain\` or non-standard \`--sdk\`, set \`DEVELOPER_DIR\` or
\`TOOLCHAINS\`, or reference paths outside approved read folders continue to ask.

## Read-only \`codesign\` verification and display

\`codesign --verify\` and \`codesign --display\` (directly and through \`xcrun\`)
now accept \`--verbose=N\` (such as \`--verbose=2\`) in addition to bare
\`--verbose\` and \`-v\`/\`-vv\`. \`codesign-default\` and \`xcrun-codesign-default-*\`
exclude \`--verify\`, \`--display\` and \`-d\` so read-only checks against binaries
in approved read-only folders (\`access_paths.read\`) are no longer overridden
by \`codesign-default\`'s write-root requirement.

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with \`npm run build:pack -- apple\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-clang-syntax-check.test.mjs\`.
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
