// Baseline 0.21.9 allows uuidgen's output-only forms and preserves the signed base release.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {uuidgenCases} from './baseline-uuidgen-cases.mjs';

export const version = '0.21.9';
export const previous = new URL('../packs/canonic/baseline/0.21.8/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
export const retained = ['LICENSE', 'cases.json', 'cases-2.json', 'cases-3.json',
  'cases-4.json', 'cases-5.json', 'cases-6.json', 'cases-7.json', 'cases-8.json'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export const uuidgenRule = {
  id: 'uuidgen',
  conditions: {
    domain: 'argv',
    executable: {one_of: ['uuidgen', '/bin/uuidgen', '/usr/bin/uuidgen']},
    arguments: {
      kind: 'options',
      prefix: [],
      flags: ['-r', '--random', '-t', '--time', '-6', '--time-v6', '-7', '--time-v7',
        '-m', '--md5', '-s', '--sha1', '-x', '--hex', '-h', '--help', '-V', '--version'],
      values: [
        {name: '-n', match: {regex: '.+'}},
        {name: '--namespace', match: {regex: '.+'}},
        {name: '-N', match: {regex: '.+'}},
        {name: '--name', match: {regex: '.+'}},
        {name: '-C', match: {regex: '[1-9][0-9]{0,3}'}},
        {name: '--count', match: {regex: '[1-9][0-9]{0,3}'}},
      ],
      operands: false,
    },
  },
  decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
  reason: 'Print generated UUIDs to stdout.',
};

export const uuidgenHeaderRule = {
  id: 'uuidgen-header',
  conditions: {domain: 'argv', executable: uuidgenRule.conditions.executable,
    arguments: {kind: 'exact', values: ['-hdr']}},
  decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
  reason: 'Print a generated UUID as a C header declaration.',
};

export async function uuidgenRelease() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.rules.push(uuidgenRule, uuidgenHeaderRule);
  const inventory = await read('commands.json');
  inventory.commands.push({name: 'uuidgen', rule_ids: [uuidgenRule.id, uuidgenHeaderRule.id]});
  return {'pack.yml': pack, 'commands.json': inventory,
    'cases-9.json': {schema_version: 1, cases: uuidgenCases()}};
}

export const guide = `# Baseline permissions ${version}

\`uuidgen\` is allowed in every profile when it only prints UUIDs: no
arguments, macOS \`-hdr\`, and util-linux's kind, format, help and version
options, including \`--namespace\`/\`--name\` for hash-based UUIDs and
\`--count\` from 1 to 9999. Operands and other options remain unclassified and
are denied.

See [Baseline 0.21.8](../0.21.8/README.md) for the preceding release.

Generate with \`node scripts/build-baseline-uuidgen.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-uuidgen.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of retained) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const [name, document] of Object.entries(await uuidgenRelease()))
    await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
