import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubRunDownloadAllCases } from './github-run-download-all-cases.mjs';

export const version = '0.11.22';
export const previous = packDirectory('github', '0.11.21');
export const destination = packDirectory('github', version);
export const casesFile = 'cases-17.json';

export async function githubRunDownloadAllPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const gate = suffix => pack.preconditions.find(row => row.id === `cli-run-download-${suffix}`);
  const rule = pack.rules.find(row => row.id === 'run-download');
  const grammar = rule.conditions.arguments;
  const repo = ['-R', '--repo'];
  const dirs = ['-D', '--dir'];
  const names = ['-n', '--name'];
  const repoOnly = { ...grammar, values: repo };
  const withDir = { ...grammar, values: grammar.values.filter(value => !names.includes(value.name)), require_any: dirs };
  const named = { ...grammar, require_any: names };

  const nameGate = gate('name');
  nameGate.requires_any.push({ arguments: repoOnly }, { arguments: withDir });
  nameGate.on_unmet.message = 'For gh run download, omit the artifact name for all artifacts or pass one exact name without wildcard characters.';
  const dirGate = gate('dir');
  // With no --dir, the working folder is the extraction destination. The
  // nonempty relative path excludes the root of an approved write location.
  const cwd = rule.requirements.cwd;
  dirGate.requires_any.push({ arguments: repoOnly, cwd: { ...cwd, match: { regex: '.+' } } });
  dirGate.on_unmet.message = 'For gh run download, use --dir or -D with an approved destination folder, or run the download from an approved writable subfolder.';

  // Each shape has one run operand and exactly one of each required option.
  // Keep the separate-token check so attached values cannot hide duplicates.
  const countGate = gate('single-artifact');
  const count = (id, shape, tokens) => ({
    ...countGate,
    id,
    conditions: { ...countGate.conditions, arguments: shape },
    requires_any: [{ arguments: { ...countGate.requires_any[0].arguments,
      rest: { ...countGate.requires_any[0].arguments.rest, min: tokens, max: tokens } } }],
    on_unmet: { decision: 'deny', message: 'For gh run download, pass each option once and put a space between the option and its value.' },
  });
  const at = pack.preconditions.indexOf(countGate);
  pack.preconditions.splice(at, 1, count(countGate.id, named, 9),
    count('cli-run-download-all-with-dir', withDir, 7), count('cli-run-download-all-in-cwd', repoOnly, 5));
  rule.reason = 'Review extracting workflow artifacts into the destination folder.';
  rule.on_unmet.message = 'gh run download extracts archives. Choose an approved writable destination folder away from Git, Shield and agent settings.';
  return pack;
}

export async function retainedCases(name) {
  const bytes = await readFile(new URL(name, previous));
  if (name !== 'cases-9.json') return bytes;
  const document = JSON.parse(bytes);
  for (const row of document.cases) {
    if (row.name.startsWith('run-download-no-name-')) row.expected = 'ask';
  }
  return JSON.stringify(document) + '\n';
}

const guide = `# canonic/github ${version}

Download all artifacts from a numbered workflow run in a listed repository:

\`\`\`sh
gh run download 123456789 -R acme/web --dir dist/evidence
\`\`\`

From an approved writable subfolder, \`gh run download 123456789 -R acme/web\`
uses that folder. Use \`--dir\` from the project root. Every profile asks before
extraction. For a single named artifact, supply \`--name\` and \`--dir\`.

Use GitHub CLI 2.102.0 or later for symlink-safe extraction, or extract into
a newly created private folder. [GitHub CLI advisory](https://github.com/cli/cli/security/advisories/GHSA-39wj-f2f4-978v).

See [0.11.21](../0.11.21/README.md) for other decisions.

Generate with \`node scripts/build-github-run-download-all.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-run-download-all.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', 'commands.json']) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const name of await caseFileNames(previous)) await writeFile(new URL(name, destination), await retainedCases(name));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubRunDownloadAllPack()) + '\n');
  await writeFile(new URL(casesFile, destination), JSON.stringify(githubRunDownloadAllCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
