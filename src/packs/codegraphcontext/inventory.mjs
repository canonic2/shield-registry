export default {
  name: 'codegraphcontext', title: 'CodeGraphContext', commands: ['cgc', 'codegraphcontext'],
  serverCommand: 'cgc', serverArgs: ['mcp', 'start'],
  source: 'https://github.com/CodeGraphContext/CodeGraphContext/blob/main/src/codegraphcontext/tool_definitions.py',
  tools: ['add_code_to_graph', 'check_job_status', 'list_jobs', 'find_code', 'analyze_code_relationships',
    'watch_directory', 'execute_cypher_query', 'add_package_to_graph', 'find_dead_code',
    'calculate_cyclomatic_complexity', 'find_most_complex_functions', 'list_indexed_repositories',
    'delete_repository', 'visualize_graph_query', 'list_watched_paths', 'unwatch_directory', 'load_bundle',
    'search_registry_bundles', 'get_repository_stats', 'discover_codegraph_contexts', 'switch_context',
    'list_graphs', 'generate_report', 'find_java_spring_endpoints', 'find_java_spring_beans',
    'find_datasource_nodes', 'simulate_metrics', 'simulate_architectural_change', 'analyze_architectural_evolution'],
};
