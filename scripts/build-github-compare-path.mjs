import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';

export const version = '0.11.11';
export const previous = packDirectory('github', '0.11.10');
export const destination = packDirectory('github', version);
export const compareCasesFile = 'cases-7.json';

// A segment may contain dots alongside another character, or consist of
// three or more dots. Split off query strings and fragments before testing
// segments so a suffix cannot disguise a trailing `.` or `..`.
const forbidden = String.raw`%{}\\\s`;
const pathStops = `/${forbidden}?#`;
const segment = String.raw`(?:\.*[^.${pathStops}][^${pathStops}]*|\.{3,})?`;
const repositoryPath = `repos/${segment}(?:/${segment})*(?:[?#][^${forbidden}]*)?`;

export async function githubComparePathPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const gate = pack.preconditions.find(item => item.id === 'cli-api-path');
  gate.requires_any[0].arguments.operands.match.regex = repositoryPath;
  return pack;
}

export function githubComparePathCases() {
  const root = 'repos/acme/widgets';
  const comparison = `${root}/compare/main...0123456789abcdef0123456789abcdef01234567`;
  const requests = [
    ['compare-jq', comparison, ['--jq', '{status, ahead_by, behind_by}'], 'allow'],
    ['compare-get', comparison, ['-X', 'GET'], 'allow'],
    ['compare-dotted-refs', `${root}/compare/release.1...release.2`, [], 'allow'],
    ['compare-query', `${comparison}?page=2`, [], 'allow'],
    ['other-repo', 'repos/outside/widgets/compare/main...release', [], 'deny'],
    ['other-host', comparison, ['--hostname', 'outside.example'], 'deny'],
    ['dot-segment', `${root}/./compare/main...release`, [], 'deny'],
    ['parent-segment', `${root}/compare/../main...release`, [], 'deny'],
    ['trailing-dot-query', `${root}/compare/.?page=2`, [], 'deny'],
    ['trailing-parent-query', `${root}/compare/..?page=2`, [], 'deny'],
    ['trailing-parent-fragment', `${root}/compare/..#ref`, [], 'deny'],
    ['encoded-dot-segment', `${root}/compare/%2e%2e/main...release`, [], 'deny'],
    ['backslash', `${root}/compare/main...release\\branch`, [], 'deny'],
    ['placeholder', `${root}/compare/{branch}...release`, [], 'deny'],
    ['compare-post', comparison, ['-X', 'POST'], 'ask'],
    ['compare-jq-env', comparison, ['--jq', 'env.HOME'], 'ask'],
  ];
  return {
    schema_version: 1,
    cases: ['loose', 'recommended', 'strict'].flatMap(profile => requests.map(([name, endpoint, options, expected]) => ({
      name: `scoped-${name}-${profile}`,
      profile,
      variables: { repository: ['acme/widgets'] },
      argv: ['gh', 'api', endpoint, ...options],
      expected,
    }))),
  };
}

const guide = `# canonic/github ${version}

Scoped REST reads accept GitHub compare ranges such as
\`gh api repos/acme/widgets/compare/main...release\`. A path segment containing
only one or two dots is refused, including before a query or fragment.
Repository scope and the existing REST method and output checks apply.

See [0.11.10](../0.11.10/README.md) for the previous release.

Generate with \`node scripts/build-github-compare-path.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-compare-path.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubComparePathPack()) + '\n');
  await writeFile(new URL(compareCasesFile, destination), JSON.stringify(githubComparePathCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
