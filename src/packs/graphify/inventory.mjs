export default {
  name: 'graphify', title: 'Graphify', commands: ['graphify', 'graphify-mcp'],
  serverCommand: 'graphify-mcp', serverArgs: [],
  source: 'https://github.com/Graphify-Labs/graphify',
  tools: ['query_graph', 'get_node', 'get_neighbors', 'get_community', 'god_nodes', 'graph_stats',
    'shortest_path', 'affected', 'get_section', 'import_cycles', 'list_prs', 'get_pr_impact', 'triage_prs'],
};
