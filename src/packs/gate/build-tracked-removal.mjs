import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {gateTrackedRemovalCases} from './tracked-removal-cases.mjs';

export const version = '0.2.22';
export const previous = packDirectory('gate', '0.2.21');
export const directory = packDirectory('gate', version);

export async function gateTrackedRemovalPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const add = pack.rules.find(rule => rule.id === 'add');
  const {executable, cwd} = add.conditions;
  const {leading} = add.conditions.arguments;
  const prefix = {
    domain: 'argv', executable,
    arguments: {kind: 'prefix', values: ['rm'], leading},
  };
  const options = {
    kind: 'options', prefix: ['rm'], leading,
    flags: ['--json', '--cached'], values: ['--project', '--config', '-r', '--repo'],
    operands: true,
  };
  const paths = {match: {regex: '(?s).*'}, min: 1};
  const cached = {...options, operands: paths, require_all: ['--cached']};
  const working = {...options, operands: paths, forbid: ['--cached']};
  const help = {
    ...options, flags: [...options.flags, '--help', '-h'], require_any: ['--help', '-h'],
  };
  pack.version = version;
  pack.preconditions.push({
    id: 'rm-argument-boundary', conditions: prefix,
    reason: 'Gate removal must have a verifiable mode and file selection.',
    on_unmet: {decision: 'deny', message: 'Use gate rm [-r ID] [--cached] -- FILE with explicit worktree-relative files. For help, use gate rm --help.'},
    requires_any: [{arguments: options}, {arguments: help}],
  });
  pack.rules.push(
    {id: 'rm-working-files', conditions: {...prefix, arguments: working},
      decision: {loose: 'ask', recommended: 'ask', strict: 'ask'},
      reason: 'Delete the named tracked working files and stage their removal. Use --cached to keep the files.'},
    {id: 'rm-cached', conditions: {...prefix, arguments: cached}, decision: add.decision,
      requirements: {cwd},
      on_unmet: {decision: 'ask', message: 'Run Gate from an approved writable project or review changing the selected index.'},
      reason: 'Stage tracked file deletions without changing the working files.'},
    {id: 'rm-no-paths', conditions: {...prefix, arguments: {...options, operands: false}}, decision: add.decision,
      reason: 'Report Gate usage when no tracked files were named.'},
    {id: 'rm-help', conditions: {...prefix, arguments: help}, decision: add.decision,
      reason: 'Print Gate removal help.'},
  );
  return pack;
}

const guide = `# canonic/gate ${version}

Reviewed against Gate 0.39.0. Requires Shield \`>=0.82.0, <1.0.0\`.

\`gate rm\` asks in every profile before deleting tracked working files. The
index-only form, \`gate rm --cached\`, is allowed in approved writable projects
in every profile. Gate checks literal worktree-relative paths, ownership and
Git changes before either operation. Shield checks the invocation folder and
explicit project and policy paths. Built-in help and a call with no file
operands can run so Gate can show usage. If Shield cannot resolve the option
structure, use the documented invocation with literal paths after \`--\`.

The usual fetch and push decisions apply when Gate infers a bound remote.
Branch removal keeps the ordinary decision for branches whose changes are
already in a kept ref. Forced removal retains its review and Strict refusal.
Ordinary recovery can restore files from an interrupted removal without
replacing an existing working file.

Gate 0.39.0 exposes 62 MCP tools, including \`docs_list\`, \`docs_read\` and
\`docs_search\`. The pack also keeps the reviewed \`gate_docs_*\` aliases and
\`worktree_repair\` for older Gate installs. Retirement is deferred pending
three published Gate feature releases after the first verified published
absence. See [0.2.21](../0.2.21/README.md) for agent permissions and the
[retirement ledger](../0.2.6/README.md#retained-compatibility) for earlier
retirements.

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-tracked-removal.test.mjs\`.
`;

export async function build() {
  const fixtures = await caseFileNames(previous);
  const pack = await gateTrackedRemovalPack();
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'gate').rule_ids.push(
    ...pack.rules.filter(rule => rule.id.startsWith('rm-')).map(rule => rule.id));
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', ...fixtures])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', directory), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, directory), JSON.stringify(gateTrackedRemovalCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
