import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubRunDownloadCases } from './github-run-download-cases.mjs';

export const version = '0.11.13';
export const previous = packDirectory('github', '0.11.12');
export const destination = packDirectory('github', version);
export const downloadCasesFile = 'cases-9.json';

export async function githubRunDownloadPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const scope = pack.preconditions.find(gate => gate.id === 'cli-scope');
  const runReads = scope.requires_any.find(({ arguments: args }) =>
    args?.kind === 'prefix' && args.values[0] === 'run' && args.values[1]?.one_of?.includes('watch'));
  runReads.arguments.values[1].one_of.push('download');

  const repo = ['-R', '--repo'];
  const names = ['-n', '--name'];
  const directories = ['-D', '--dir'];
  const prefix = ['run', 'download'];
  const leading = { flags: [], values: repo, interleaved: true };
  const command = { ...scope.conditions, arguments: { kind: 'prefix', leading, values: prefix } };
  const grammar = { kind: 'options', prefix, leading, flags: [],
    values: [...repo, ...directories.map(name => ({ name, match: { regex: '[^-][^\\r\\n]*' } })),
      ...names.map(name => ({ name, match: { regex: String.raw`[^\s*?\[\]{}\\-][^*?\[\]{}\\\r\n]*` } }))],
    operands: { match: { regex: '[1-9][0-9]*' }, min: 1, max: 1 },
  };
  const denied = message => ({ decision: 'deny', message });
  const gate = (id, arguments_, message) => ({ id: `cli-run-download-${id}`, conditions: command,
    requires_any: [{ arguments: arguments_ }], on_unmet: denied(message) });
  const bounds = [...repo, ...names, ...directories];
  pack.preconditions.push(
    gate('repo', { ...grammar, values: bounds, require_any: repo, operands: true },
      'For gh run download, pass -R or --repo with a repository in the GitHub repository setting.'),
    gate('run', { ...grammar, values: bounds }, 'For gh run download, use one positive numeric run ID and the supported repository, name and directory options. Wildcard --pattern/-p is unavailable.'),
    gate('name', { ...grammar, values: grammar.values.map(value => directories.includes(value.name) ? value.name : value), require_any: names },
      'For gh run download, pass one exact artifact name with --name or -n. Use a literal name without wildcard characters.'),
    gate('dir', { ...grammar, require_any: directories }, 'For gh run download, pass an explicit destination folder with --dir or -D.'),
    // The options grammar checks required options but permits repeats. With
    // separate flag/value tokens, exactly nine tokens permits only one of each.
    gate('single-artifact', { kind: 'sequence', prefix: [], rest: { kind: 'each', min: 9, max: 9,
      match: { not: { regex: '--.*=.*|-[^-].+|--' } } } },
    'For gh run download, pass the repository, exact artifact name and destination once each. Put a space between each option and its value.'),
  );

  const release = pack.rules.find(rule => rule.id === 'release-download');
  const path = release.requirements.argument_paths.options['--dir'].path;
  pack.rules.push({ id: 'run-download-repository-unconfigured', conditions: command,
    when: [{ var: 'repository', set: false }], decision: 'deny',
    reason: 'Configure the GitHub repository setting before downloading a named workflow artifact.' },
  { id: 'run-download', conditions: { ...command, arguments: grammar },
    when: scope.when, decision: 'ask', reason: 'Review extracting one named workflow artifact into the destination folder.',
    requirements: { cwd: release.requirements.cwd,
      argument_paths: { grammar, options: Object.fromEntries(directories.map(name => [name, { path, recursive: true }])) } },
    on_unmet: denied('gh run download extracts an archive. Choose an explicit approved writable destination folder away from Git, Shield and agent settings, and run from an approved working folder.'),
  });
  return pack;
}

const guide = `# canonic/github ${version}

Download one exact artifact from a numbered workflow run in a listed repository.

\`\`\`sh
gh run download 123456789 --repo acme/web --name deployment-evidence --dir dist/evidence
\`\`\`

Every profile asks before extracting the artifact. Use an explicit approved
writable destination folder outside protected state. The repository, artifact
name and destination options each take a separate value and may appear once.
Artifact patterns and downloads without a run ID or artifact name are refused.

See [0.11.12](../0.11.12/README.md) for the previous release.

Generate with \`node scripts/build-github-run-download.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-run-download.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const pack = await githubRunDownloadPack();
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'gh').rule_ids.push('run-download-repository-unconfigured', 'run-download');
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  for (const [name, document] of [['pack.yml', pack], ['commands.json', inventory], [downloadCasesFile, githubRunDownloadCases()]]) {
    await writeFile(new URL(name, destination), JSON.stringify(document) + '\n');
  }
  await writeFile(new URL('README.md', destination), guide);
}
