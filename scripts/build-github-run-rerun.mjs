import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubRunRerunCases } from './github-run-rerun-cases.mjs';

export const version = '0.11.12';
export const previous = packDirectory('github', '0.11.11');
export const destination = packDirectory('github', version);
export const rerunCasesFile = 'cases-8.json';
export const updatedCaseFiles = ['cases-2.json', 'cases-3.json'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export async function retainedRerunCases(name) {
  const document = await read(name);
  for (const row of document.cases) {
    if (row.name.startsWith('scoped-workflow-watch-rerun-')) {
      row.expected = row.profile === 'strict' ? 'ask' : 'allow';
    }
  }
  return document;
}

export async function githubRunRerunRelease() {
  const pack = await read('pack.yml');
  pack.version = version;
  const scope = pack.preconditions.find(gate => gate.id === 'cli-scope');
  const watch = pack.preconditions.find(gate => gate.id === 'cli-run-watch-scope');
  const route = scope.requires_any.find(({arguments: args}) =>
    args.kind === 'prefix' && args.values[0] === 'run' && args.values[1]?.one_of?.includes('watch'));
  // The general scope gate already has 16 alternatives. Use its existing
  // run route and check rerun arguments in a dedicated precondition.
  route.arguments.values[1].one_of.push('rerun');

  const prefix = ['run', 'rerun'];
  const scopedWatch = watch.requires_any[0].arguments;
  const grammar = {...scopedWatch, prefix, flags: ['--failed'], values: scopedWatch.leading.values};
  pack.preconditions.push({
    ...watch, id: 'cli-run-rerun-scope',
    conditions: {...watch.conditions, arguments: {...watch.conditions.arguments, values: prefix}},
    requires_any: [{arguments: grammar}],
    on_unmet: {decision: 'deny', message: 'For gh run rerun, supply one numeric run ID and name a listed repository with -R or --repo. Use --failed to retry failed jobs only.'},
  });

  const rule = {
    id: 'run-rerun',
    conditions: {...scope.conditions, arguments: grammar},
    decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
    reason: 'Retry an existing GitHub Actions run in a listed repository.',
  };
  const index = pack.rules.findIndex(rule => rule.id === 'run-watch');
  pack.rules.splice(index + 1, 0, rule);

  const commands = await read('commands.json');
  commands.commands.find(command => command.name === 'gh').rule_ids.push(rule.id);
  return {pack, commands};
}

const guide = `# canonic/github ${version}

Loose and Recommended allow \`gh run rerun RUN_ID --repo OWNER/REPO\` when the
repository is listed in the pack's \`repository\` setting. Use \`--failed\` to
retry failed jobs. \`-R\` also selects the repository. Strict asks. Repository
scope refuses implicit selection, unlisted repositories, nonnumeric run IDs,
and other rerun options. See the [GitHub CLI manual](https://cli.github.com/manual/gh_run_rerun).

Other decisions follow [0.11.11](../0.11.11/README.md).

Generate with \`node scripts/build-github-run-rerun.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-run-rerun.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const {pack, commands} = await githubRunRerunRelease();
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  for (const name of updatedCaseFiles) {
    await writeFile(new URL(name, destination), JSON.stringify(await retainedRerunCases(name), null, 2) + '\n');
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(commands, null, 2) + '\n');
  await writeFile(new URL(rerunCasesFile, destination), JSON.stringify(githubRunRerunCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
