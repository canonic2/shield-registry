import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { nodeCommitlintEditCases } from './node-commitlint-edit-cases.mjs';

export const previous = new URL('../packs/canonic/node/0.6.4/', import.meta.url);
export const candidate = new URL('../packs/canonic/node/0.6.5/', import.meta.url);

export async function nodeCommitlintEditPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.6.5';
  pack.engines.shield = '>=0.65.1, <1.0.0';
  pack.capabilities.push('risk-token-exceptions-v1');

  for (const form of ['direct', 'manager']) {
    const stem = `ecosystem-${form}-commitlint`;
    const effects = pack.rules.find(rule => rule.id === `${stem}-effects`);
    const project = pack.rules.find(rule => rule.id === `${stem}-project-0`);
    const selection = project.requirements.argument_paths;
    const names = ['--edit', '-e'];
    // Commitlint resolves relative message paths against the Git root, which
    // may differ from Shield's effective cwd. Check only absolute paths here.
    const message = {regex: '^/[^*?\\[\\]{}!,\\r\\n]+$'};
    const values = names.map(name => ({name, match: message, repeat: 'forbid'}));
    effects.conditions.arguments.except_options = values.map(value => ({
      kind: 'options', prefix: selection.grammar.prefix,
      flags: ['--color', '--no-color', '--quiet', '-q', '--verbose', '-V', '--strict', '-s', '--default-config', '--legacy-output'],
      values: [value, '--config', '-g'], operands: false,
      short_clusters: false, short_attached: false, long_equals: true,
      require_all: [value.name],
    }));
    for (const grammar of [project.conditions.arguments, selection.grammar]) grammar.values.push(...values);
    for (const name of names) selection.options[name] = {
      kind: 'file', path: {...selection.options['--config'].path,
        exclude: [...selection.options['--config'].path.exclude, {root: 'project', path: '.agents'}]},
    };
  }
  return pack;
}

async function build() {
  const pack = await nodeCommitlintEditPack();
  const cases = await caseFileNames(previous);
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...cases]) {
    await copyFile(new URL(name, previous), new URL(name, candidate));
  }
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(pack) + '\n');
  await writeFile(new URL(`cases-${cases.length + 1}.json`, candidate),
    JSON.stringify({schema_version: 1, cases: nodeCommitlintEditCases}, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), `# Node permissions 0.6.5

Loose and Recommended allow \`commitlint --edit /absolute/path/to/message\`
and \`commitlint -e /absolute/path/to/message\` from an approved project,
including bare Yarn and pnpm shorthand, when the message resolves to a regular
file within approved read scope. Strict asks. Bare \`--edit\`, which reads Git
metadata, and relative paths, which commitlint resolves from the Git root,
still ask. Protected paths and requests with unmodeled options still ask.

Other decisions follow [0.6.4](../0.6.4/README.md).

Generate with \`node scripts/build-node-commitlint-edit.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/node-commitlint-edit.test.mjs\`.
`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
