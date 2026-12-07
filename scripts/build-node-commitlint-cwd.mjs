// Node 0.6.10: Commitlint's `--cwd DIR` (`-d DIR`) was a risk token, so
// `commitlint --cwd packages/example ...` always asked, even when the folder is
// inside the project (issue #65).
//
// Commitlint runs Git and looks for its configuration from DIR, and resolves a
// relative `--config` against DIR. Shield resolves argument paths from the
// launch folder, so it can check a relative configuration only when the two
// folders are the same. The new rules therefore allow `--cwd` with a literal
// folder inside the project (not a protected folder), only with absolute
// `--config` and `--edit` paths. Those are checked as before: a configuration
// in approved read scope, and a message that is a regular file there. Other
// accepted options are Git history bounds and display flags. A relative
// configuration, an outside or protected folder, a repeated folder, operands
// and any other option still ask.
//
// Directory options can't express this. In `yarn commitlint --cwd DIR` the
// executable is Yarn, whose own leading `--cwd` is already declared as one, and
// a regular rule already decides the request as written.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { nodeCommitlintCwdCases } from './node-commitlint-cwd-cases.mjs';

export const version = '0.6.10';
export const previous = new URL('../packs/canonic/node/0.6.9/', import.meta.url);
export const candidate = new URL(`../packs/canonic/node/${version}/`, import.meta.url);
export const directoryNames = ['--cwd', '-d'];
export const cwdRuleId = (form, name) => `ecosystem-${form}-commitlint-cwd${name === '-d' ? '-short' : ''}`;
export const cwdRuleIds = ['direct', 'manager'].flatMap(form => directoryNames.map(name => cwdRuleId(form, name)));

// Literal paths only: no glob, brace, history, list, variable or command
// characters, and no leading dash or `~`.
const literal = '[^-~*?\\[\\]{}!,$`\\r\\n][^*?\\[\\]{}!,$`\\r\\n]*';
const absolute = '^/[^*?\\[\\]{}!,\\r\\n]+$';
// `--last` is a boolean that selects the last commit; `--print-config` is
// accepted only bare, so no word follows it as a format.
const displayFlags = ['--color', '--no-color', '--quiet', '-q', '--verbose', '-V', '--strict', '-s', '--print-config',
  '--last', '-l'];

function cwdGrammar(prefix, name) {
  const other = directoryNames.find(candidate => candidate !== name);
  return {
    kind: 'options', prefix: structuredClone(prefix),
    flags: displayFlags,
    values: [
      {name, match: {regex: literal}, repeat: 'forbid'},
      {name: other, match: {regex: literal}},
      ...['--config', '-g'].map(option => ({name: option, match: {regex: absolute}, repeat: 'forbid'})),
      ...['--edit', '-e'].map(option => ({name: option, match: {regex: absolute}, repeat: 'forbid'})),
      ...['--from', '-f', '--to', '-t'].map(option => ({name: option, match: {regex: literal}})),
    ],
    operands: false, short_clusters: false, short_attached: false, long_equals: true,
    require_all: [name], forbid: [other],
  };
}

export async function nodeCommitlintCwdPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const form of ['direct', 'manager']) {
    const stem = `ecosystem-${form}-commitlint`;
    const effects = pack.rules.find(rule => rule.id === `${stem}-effects`);
    const projectIndex = pack.rules.findIndex(rule => rule.id === `${stem}-project-0`);
    const project = pack.rules[projectIndex];
    const prefix = project.conditions.arguments.prefix;
    const paths = project.requirements.argument_paths.options;
    // The general project rule no longer matches a folder option: the new
    // rules decide it, so the general rule can't check paths from the wrong folder.
    for (const grammar of [project.conditions.arguments, project.requirements.argument_paths.grammar]) {
      grammar.values.push(...directoryNames);
      grammar.forbid = [...directoryNames];
    }
    const rules = directoryNames.map(name => {
      const grammar = cwdGrammar(prefix, name);
      effects.conditions.arguments.except_options.push(structuredClone(grammar));
      return {
        id: cwdRuleId(form, name),
        conditions: {domain: 'argv', executable: structuredClone(project.conditions.executable),
          cwd: structuredClone(project.conditions.cwd), arguments: grammar},
        decision: structuredClone(project.decision),
        reason: 'Run Commitlint from a literal folder inside the project, with checked absolute configuration and ' +
          'message paths. Strict reviews project execution.',
        requirements: {
          cwd: structuredClone(project.requirements.cwd),
          argument_paths: {grammar: structuredClone(grammar), options: {
            [name]: {path: {...structuredClone(paths['--config'].path), within: {root: 'project'},
              exclude: [...structuredClone(paths['--edit'].path.exclude)]}},
            '--config': structuredClone(paths['--config']), '-g': structuredClone(paths['-g']),
            '--edit': structuredClone(paths['--edit']), '-e': structuredClone(paths['-e']),
          }},
        },
        on_unmet: {decision: 'ask', message: 'Commitlint --cwd needs a literal folder inside the project, outside ' +
          'protected paths, and absolute configuration and message paths in approved scope.'},
      };
    });
    pack.rules.splice(projectIndex + 1, 0, ...rules);
  }
  return pack;
}

export async function nodeCommitlintCwdInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of inventory.commands) for (const form of ['direct', 'manager']) {
    const at = command.rule_ids.indexOf(`ecosystem-${form}-commitlint-project-0`);
    if (at >= 0) command.rule_ids.splice(at + 1, 0, ...directoryNames.map(name => cwdRuleId(form, name)));
  }
  return inventory;
}

const guide = `# Node permissions ${version}

Loose and Recommended allow Commitlint with \`--cwd DIR\` or \`-d DIR\` when DIR is
a literal folder inside the project, outside protected paths such as \`.git\`
and \`.shield\`. This applies directly and through Yarn or pnpm. Strict asks.

\`\`\`sh
yarn commitlint --cwd packages/example --config /path/to/project/commitlint.config.mjs --print-config
yarn commitlint --cwd packages/example --from HEAD~3 --to HEAD
yarn commitlint -d packages/example --edit /path/to/scratch/commit-msg.txt
\`\`\`

\`--config\` and \`--edit\` must be absolute paths, checked as before: the
configuration within approved read scope, and the message a regular file there.
Commitlint resolves relative values against DIR, while Shield checks paths from
the folder the command starts in. So a relative configuration such as
\`--config ../../commitlint.config.mjs\` still asks. Other accepted options are
\`--from\`, \`--to\`, \`--last\` and display flags. Outside or protected folders,
repeated folders, operands and other options still ask.

Other decisions follow [0.6.9](../0.6.9/README.md).

Generate with \`node scripts/build-node-commitlint-cwd.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/node-commitlint-cwd.test.mjs\`.
`;

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await nodeCommitlintCwdPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await nodeCommitlintCwdInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(nodeCommitlintCwdCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}
