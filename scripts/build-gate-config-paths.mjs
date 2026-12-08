import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {packDirectory} from './build-selector-compaction.mjs';
import {caseFileNames} from './fixture-files.mjs';
import {gateConfigPathCases, retainedGateConfigRefusals} from './gate-config-path-cases.mjs';

export const version = '0.2.19';
export const previous = packDirectory('gate', '0.2.18');
export const destination = packDirectory('gate', version);

export async function gateConfigPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const status = pack.rules.find(rule => rule.id === 'status');
  const {grammar: projectGrammar, options} = status.requirements.argument_paths;
  const path = structuredClone(options['--project'].path);
  path.exclude.push({root: 'project', path: '.env'}, {root: 'project', path: '.mcp.json'});
  const grammar = {
    ...projectGrammar, prefix: [{not: {one_of: ['docs', 'help']}}],
    flags: [...projectGrammar.flags, '--help', '-h'], forbid: ['--help', '-h'], require_all: ['--config'],
  };
  const docs = ['docs_list', 'docs_read', 'docs_search', 'gate_docs_list', 'gate_docs_read', 'gate_docs_search'];
  const mcpTools = [...new Set(pack.rules.map(rule => rule.conditions.tool)
    .filter(tool => typeof tool === 'string' && !docs.includes(tool)))];
  const reason = 'An alternate Gate policy file controls project ownership and repository operations.';
  const on_unmet = {decision: 'deny', message: 'Select a Gate policy file inside approved read roots and outside protected folders.'};
  pack.preconditions.push(
    {id: 'gate-cli-config-path', reason, on_unmet,
      conditions: {domain: 'argv', executable: status.conditions.executable, arguments: grammar},
      requires_any: [{argument_paths: {grammar, options: {'--config': {path}}}}]},
    {id: 'gate-mcp-config-path', reason, on_unmet,
      conditions: {domain: 'mcp', server: 'gate', tool: {one_of: mcpTools},
        fields: {'/config': {text: {not: {exact: ''}}}}},
      requires_any: [{field_paths: {'/config': {absolute: true, path}}}]},
  );
  pack.version = version;
  return pack;
}

const guide = `# canonic/gate ${version}

An explicit \`--config\` option or MCP \`config\` field selects a policy file
that controls repository ownership and operations. Shield now requires the
file to be inside approved read roots and outside protected locations. CLI
paths can be relative to the invocation directory. MCP paths are absolute.
Bundled documentation and built-in CLI help don't read the policy file.
This also applies to retained operations that read a policy file. Gate can
read an explicit policy during preview, before deciding whether to apply it.
Select an approved policy file or add its folder to Shield's read roots through
review before retrying.

Gate 0.38.0 can remove branches whose changes are already in a kept ref,
including after a squash merge. Force-removing branches with unique changes
still requires review. Network defaults still select bound remotes. The
prior [operation decisions](../0.2.18/README.md) apply.

The checked Gate 0.38.0 source still omits \`worktree_repair\`, as documented
in the [retirement ledger](../0.2.6/README.md#retained-compatibility). Moved and
copied worktrees need no repair command. The older form and its independent
fixtures are retained, with the new configuration path boundary. Removal is
deferred pending published feature-release evidence.

Generate with \`node scripts/build-gate-config-paths.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/gate-config-paths.test.mjs\`.
`;

export async function build() {
  const retained = await caseFileNames(previous);
  const refused = new Set(retainedGateConfigRefusals);
  const fixtures = await Promise.all(retained.map(async name => {
    const source = await readFile(new URL(name, previous), 'utf8');
    const fixture = JSON.parse(source);
    let changed = false;
    for (const row of fixture.cases) {
      if (refused.delete(row.name) && row.expected !== 'deny') {
        row.expected = 'deny';
        changed = true;
      }
    }
    return [name, changed ? JSON.stringify(fixture, null, 2) + '\n' : source];
  }));
  if (refused.size) throw Error(`Missing Gate config fixtures: ${[...refused].join(', ')}`);
  await mkdir(destination, {recursive: true});
  await Promise.all([
    ...['LICENSE', 'commands.json']
      .map(name => copyFile(new URL(name, previous), new URL(name, destination))),
    ...fixtures.map(([name, source]) => writeFile(new URL(name, destination), source)),
    writeFile(new URL('pack.yml', destination), JSON.stringify(await gateConfigPack()) + '\n'),
    writeFile(new URL(`cases-${retained.length + 1}.json`, destination), JSON.stringify(gateConfigPathCases, null, 2) + '\n'),
    writeFile(new URL('README.md', destination), guide),
  ]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
