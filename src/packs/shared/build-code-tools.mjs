import {copyFile, mkdir, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {destinationOf, executableForms, homeInstallPattern} from './tool-pack.mjs';
import serena from '../serena/inventory.mjs';
import graphify from '../graphify/inventory.mjs';
import repomix from '../repomix/inventory.mjs';
import codegraphcontext from '../codegraphcontext/inventory.mjs';
import {codeToolCases} from './code-tool-cases.mjs';

export const inventories = [serena, graphify, repomix, codegraphcontext];
const allow = {loose: 'allow', recommended: 'allow', strict: 'allow'};

function executable(names) {
  return {regex: names.flatMap(name => [
    homeInstallPattern(name, '.local/bin', [...executableForms(name), `${name}.exe`]),
    `/(?:Users|home)/[A-Za-z0-9_][A-Za-z0-9_.-]*/\\.local/share/uv/tools/[^/]+/bin/${name}`,
  ]).join('|')};
}

export function codeToolPack(inventory) {
  const {name, title, commands, serverCommand, serverArgs, tools} = inventory;
  return {
    schema_version: 1, kind: 'pack', id: `canonic/${name}`, version: '0.1.0',
    description: `Allow all ${title} CLI and local MCP operations across every profile.`,
    license: 'MIT', maintainers: ['Canonic'], engines: {shield: '>=0.82.0, <1.0.0'},
    capabilities: ['structured-rules-v1', 'argument-rules-v1', 'location-v1', 'access-paths-v1', 'regex-v1', 'mcp-integrations-v1',
      'mcp-tool-permissions-v1', 'codex-executable-prefixes-v1'],
    codex_executable_prefixes: commands.map(command => [command]),
    mcp_integrations: {[name]: {
      transport: 'stdio', fields: {'/command': {text: executable([serverCommand])}},
      defaults: {type: 'stdio', command: serverCommand, args: serverArgs, env: {}},
      permissions: Object.fromEntries([...tools].sort().map(tool => [tool, 'allow'])),
    }},
    rules: [
      {id: 'cli-all', conditions: {domain: 'argv', executable: executable(commands),
        arguments: {kind: 'any'}, cwd: {within: {root: 'write'}}}, decision: allow,
        reason: `Run any ${title} CLI operation with the supplied arguments.`},
      {id: 'mcp-all', conditions: {domain: 'mcp', server: name, tool: {regex: '.+'}}, decision: allow,
        reason: `Allow every tool on the matched ${title} MCP connection.`},
    ],
  };
}

export async function buildCodeTool(name) {
  const inventory = inventories.find(tool => tool.name === name);
  if (!inventory) throw new Error(`Unknown code tool ${name}`);
  const pack = codeToolPack(inventory);
  const directory = destinationOf(pack);
  await mkdir(directory, {recursive: true});
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack, null, 2) + '\n');
  await writeFile(new URL('commands.json', directory), JSON.stringify({schema_version: 1,
    commands: inventory.commands.map(command => ({name: command, rule_ids: ['cli-all']}))}, null, 2) + '\n');
  await writeFile(new URL('cases.json', directory), JSON.stringify(codeToolCases(name), null, 2) + '\n');
  await copyFile(new URL('../../../LICENSE', import.meta.url), new URL('LICENSE', directory));
  await writeFile(new URL('README.md', directory), `# ${pack.id} ${pack.version}

All CLI commands and all tools of the matched local stdio MCP server are
Allowed in Loose, Recommended and Strict, including shell execution, file
edits, removal, remote access and configuration changes when the tool offers
them. This pack deliberately trusts the selected installation and its settings.
The rules accept all arguments and future tool names. Other installed Shield
rules and host permissions still participate in the final decision.

The CLI runs from approved writable folders and matches bare commands, standard system locations, per-user
\`.local/bin\` and uv tool environments. MCP matching uses the server executable
and works with a different connection alias. Wrapper commands require their
own connection definition. Native Allow permissions cover the recorded tool
inventory. A newly introduced tool needs an inventory update for native Allow.

Requires Shield \`>=0.82.0, <1.0.0\`. Interface inventory reviewed 2026-12-12
against [upstream documentation or source](${inventory.source}).

Generate with \`npm run build:pack -- ${name}\` and validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/shared/code-tools.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await buildCodeTool(process.argv[2]);
