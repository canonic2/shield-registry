import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {caseFileNames} from './fixture-files.mjs';
import {nodePackPreviewCases} from './node-pack-preview-cases.mjs';

export const previous = new URL('../packs/canonic/node/0.6.2/', import.meta.url);
export const candidate = new URL('../packs/canonic/node/0.6.3/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export async function nodePackPreviewRelease() {
  const pack = await read('pack.yml');
  pack.version = '0.6.3';
  const requiredFlags = ['--dry-run', '--ignore-scripts', '--offline', '--no-workspaces'];
  const grammar = {
    kind: 'options', prefix: ['pack'], flags: [...requiredFlags, '--json'],
    values: [{name: '--cache', match: {regex: '^[^-].*$'}}], operands: false,
    require_all: [...requiredFlags, '--cache'],
  };
  const protectedPaths = ['.git', '.shield', '.ssh', '.aws', '.codex', '.claude', '.agents', '.env', '.mcp.json'];
  const cachePath = {
    within: {root: 'project'},
    exclude: protectedPaths.map(path => ({root: 'project', path})),
  };
  const npm = pack.rules.find(rule => rule.id === 'npm-unlisted').conditions.executable;
  const rule = {
    id: 'npm-pack-local-preview',
    decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
    conditions: {
      domain: 'argv', executable: npm, cwd: {within: {root: 'project'}}, arguments: grammar,
    },
    requirements: {
      environment: {unset_or_empty: ['NODE_OPTIONS']},
      argument_paths: {grammar, options: {
        '--cache': {path: cachePath, recursive: true},
      }},
    },
    on_unmet: {decision: 'ask', message: 'Use a cache inside the project and an empty or unset NODE_OPTIONS.'},
    reason: 'Preview the current npm package offline without running lifecycle scripts or writing a tarball.',
  };
  pack.rules.push(rule);
  const commands = await read('commands.json');
  commands.commands.find(row => row.name === 'npm').rule_ids.push(rule.id);
  const inherited = await readFile(new URL('README.md', previous), 'utf8');
  const readme = inherited.replace('permissions 0.6.2', 'permissions 0.6.3')
    .replace('## Trusted project tests', `## npm package previews

Run the preview from the package directory. Loose and Recommended allow it.

\`\`\`sh
npm pack --dry-run --ignore-scripts --offline --no-workspaces --cache node_modules/.cache/npm-pack --json
\`\`\`

JSON output is optional. The cache must resolve inside the project and away
from protected paths. The command uses the project's trusted npm configuration
and stays subject to the host sandbox. Strict asks. Package operands, workspace
selection, script execution, archive creation, publishing and additional npm
configuration options retain review. Manager selection still applies.

See the npm CLI [pack command](https://github.com/npm/cli/blob/v11.20.0/lib/commands/pack.js)
and [pack implementation](https://github.com/npm/cli/blob/v11.20.0/workspaces/libnpmpack/lib/index.js).

## Trusted project tests`);
  return {pack, commands, readme};
}

async function build() {
  const {pack, commands, readme} = await nodePackPreviewRelease();
  const cases = await caseFileNames(previous);
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...cases]) {
    await copyFile(new URL(name, previous), new URL(name, candidate));
  }
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(commands, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), readme);
  await writeFile(new URL(`cases-${cases.length + 1}.json`, candidate),
    JSON.stringify({schema_version: 1, cases: nodePackPreviewCases}, null, 2) + '\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
