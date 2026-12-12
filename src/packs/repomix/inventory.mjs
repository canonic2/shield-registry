export default {
  name: 'repomix', title: 'Repomix', commands: ['repomix'],
  serverCommand: 'repomix', serverArgs: ['--mcp'],
  source: 'https://repomix.com/guide/mcp-server',
  tools: ['pack_codebase', 'pack_remote_repository', 'read_repomix_output', 'grep_repomix_output',
    'file_system_read_file', 'file_system_read_directory', 'attach_packed_output', 'generate_skill'],
};
