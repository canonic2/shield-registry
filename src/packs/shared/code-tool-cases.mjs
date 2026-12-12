const examples = {
  serena: {command: 'serena', args: ['project', 'index', '.'], server: 'serena',
    serverArgs: ['start-mcp-server', '--context', 'ide'],
    tool: 'execute_shell_command', input: {command: 'echo acme'}, second: 'remove_project'},
  graphify: {command: 'graphify', args: ['extract', '.', '--code-only', '--cargo'], server: 'graphify-mcp',
    serverArgs: ['--graph', '/project/graph.json'], tool: 'query_graph', input: {question: 'acme'}, second: 'triage_prs'},
  repomix: {command: 'repomix', args: ['--remote', 'https://github.com/example/acme'], server: 'repomix',
    serverArgs: ['--mcp', '--sandbox', '/project'], tool: 'pack_remote_repository',
    input: {remote: 'example/acme'}, second: 'generate_skill'},
  codegraphcontext: {command: 'cgc', args: ['index', '.'], server: 'cgc',
    serverArgs: ['--db', 'kuzudb', '--path', '/project/db.kuzu', 'mcp', 'start'],
    tool: 'execute_cypher_query', input: {cypher_query: 'MATCH (n) RETURN n'}, second: 'delete_repository'},
};

export function codeToolCases(name) {
  const example = examples[name];
  const connection = {transport: {type: 'stdio', command: example.server, args: example.serverArgs, env: {}},
    agents: {claude: 'acme-code', codex: 'acme-code'}, packs: {[`canonic/${name}`]: name}};
  return {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile => [
    {name: `cli-${name}-${profile}`, profile, argv: [example.command, ...example.args], expected: 'allow'},
    {name: `cli-home-${name}-${profile}`, profile,
      argv: [`/Users/acme/.local/bin/${example.command}`, '--future-option', '/outside/acme'], expected: 'allow'},
    {name: `cli-bare-${name}-${profile}`, profile, argv: [example.command], expected: 'allow'},
    {name: `cli-unrelated-${name}-${profile}`, profile, argv: [`${example.command}-unrelated`], expected: 'ask'},
    {name: `mcp-unmatched-${name}-${profile}`, profile,
      input: {kind: 'mcp', server: name, tool: example.tool, arguments: {}, original_input: {}}, expected: 'ask'},
    ...[example.tool, example.second, 'future_operation'].map(tool => ({
      name: `mcp-${name}-${tool}-${profile}`, profile, mcp: {'acme-code': connection},
      input: {kind: 'mcp', server: 'acme-code', tool, arguments: example.input, original_input: {}},
      expected: 'allow',
    })),
  ])};
}
