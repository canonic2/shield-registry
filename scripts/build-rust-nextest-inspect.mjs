import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { nextestInspectCases } from './rust-nextest-inspect-cases.mjs';

export const version = '0.2.11';
export const previous = packDirectory('rust', '0.2.10');
export const destination = packDirectory('rust', version);

// Every Nextest family has a `*-nextest-list` rule; its prefix minus `list`
// is the family's route to `nextest` (cargo, +toolchain, rustup run, and the
// local-executable variants).
const families = ['', 'toolchain-', 'rustup-run-', 'local-', 'local-toolchain-', 'local-rustup-run-'];
const readOnly = {loose: 'allow', recommended: 'allow', strict: 'allow'};

function inspectRules(list) {
  const route = list.conditions.arguments.prefix.slice(0, -1);
  const leading = list.conditions.arguments.leading;
  const pathCheck = list.requirements.argument_paths.options['--manifest-path'];
  // Check every path option the rule accepts, including Cargo's leading ones.
  const paths = ['--manifest-path', '--config-file', '--user-config-file'];
  const rule = (id, grammar, reason) => {
    const arguments_ = {...grammar, ...(leading ? {leading: structuredClone(leading)} : {})};
    const accepted = [...arguments_.values, ...(leading?.values ?? [])];
    const checked = paths.filter(option => accepted.includes(option));
    const result = {id, conditions: {...structuredClone(list.conditions), arguments: arguments_}, decision: readOnly, reason};
    if (!checked.length) return result;
    return {...result,
      requirements: {argument_paths: {grammar: structuredClone(arguments_),
        options: Object.fromEntries(checked.map(option => [option, structuredClone(pathCheck)]))}},
      on_unmet: structuredClone(list.on_unmet)};
  };
  const id = list.id.replace(/-nextest-list$/, '');
  return [
    rule(`${id}-nextest-inspect`, {
      kind: 'options', prefix: route, flags: ['-V', '--version', '-h', '--help'], values: [], operands: false,
    }, 'Print the Nextest version or usage.'),
    // `show-config test-groups` builds and lists tests; it stays unmodelled.
    rule(`${id}-nextest-show-config-version`, {
      kind: 'options', prefix: [...route, 'show-config'],
      flags: ['--no-pager', '-v', '--verbose', '--override-version-check', '-h', '--help'],
      values: ['--color', '-P', '--profile', ...paths],
      operands: {match: {regex: 'version'}, min: 1, max: 1},
    }, 'Read the Nextest version requirements from approved configuration files.'),
  ];
}

export async function rustNextestInspectPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const family of families) {
    const index = pack.rules.findIndex(rule => rule.id === `${family}cargo-nextest-list`);
    if (index < 0) throw Error(`Missing ${family}cargo-nextest-list`);
    pack.rules.splice(index + 1, 0, ...inspectRules(pack.rules[index]));
  }
  return pack;
}

export async function rustNextestInspectCases() {
  return {schema_version: 1, cases: nextestInspectCases};
}

export const guide = `# canonic/rust ${version}

Requires Shield \`>=0.73.0, <1.0.0\`.

\`cargo nextest --version\`, \`-V\`, \`--help\` and \`-h\` are allowed in every
profile, through Cargo, a \`+toolchain\`, \`rustup run\` and reviewed local
executables, from an approved writable folder.

\`cargo nextest show-config version\` is allowed in every profile. Its
\`--manifest-path\`, \`--config-file\` and \`--user-config-file\` must be inside
approved read folders and outside protected files. \`--tool-config-file\` and
\`show-config test-groups\`, which builds and lists tests, still ask.

\`cargo nextest list\` keeps the decisions of \`cargo nextest run\`.

See [0.2.10](../0.2.10/README.md) for other decisions.

Generate with \`node scripts/build-rust-nextest-inspect.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/rust-nextest-inspect.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  const inherited = await caseFileNames(previous);
  for (const name of ['LICENSE', 'commands.json', ...inherited]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL(`cases-${inherited.length + 1}.json`, destination),
    JSON.stringify(await rustNextestInspectCases(), null, 2) + '\n');
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await rustNextestInspectPack()) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
