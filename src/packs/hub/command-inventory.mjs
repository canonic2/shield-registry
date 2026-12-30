// Public leaves observed in Hub 0.81.0's CLI help. The focused test walks the
// installed CLI independently to detect missing or changed commands.
export const publicCommands = {
  task: ['show', 'update', 'history', 'export', 'import', 'step list', 'step next', 'step add', 'step update',
    'step remove', 'check add', 'check update', 'check remove', 'note add', 'note update', 'note remove'],
  agent: ['start', 'list', 'show', 'message', 'stop', 'report', 'watch', 'wait', 'attach'],
  plugin: ['list', 'show', 'enable', 'disable', 'reset', 'binding list', 'binding add', 'binding remove', 'context show',
    'prepare', 'launch', 'workflow run', 'workflow resume', 'workflow list', 'workflow show', 'workflow reconcile',
    'workflow abandon', 'check'],
  proxy: ['login', 'logout', 'projects', 'status', 'deliveries', 'endpoint create', 'endpoint rename', 'endpoint pause',
    'endpoint resume', 'endpoint delete', 'route create', 'route update', 'route delete', 'revoke', 'connect'],
  mcp: ['add', 'app create', 'auth setup', 'auth logout', 'auth list', 'auth show', 'auth headers', 'auth manager status',
    'auth manager stop', 'auth manager drain', 'catalog show', 'catalog probe', 'catalog import', 'serve', 'setup'],
  setup: [],
  config: ['secrets-sync', 'check', 'plan', 'schema'],
  secret: ['approve'],
  init: [],
  workspace: ['prepare', 'attach', 'create', 'remove', 'data-reset', 'list', 'show'],
  shell: [],
  process: ['pause', 'resume', 'stats', 'list', 'run', 'exec', 'restart', 'stop', 'forget', 'logs', 'url',
    'gateway enable', 'gateway disable', 'gateway status'],
  status: [],
  docs: ['list', 'search', 'read'],
  operation: ['list', 'show', 'cancel'],
  manager: ['blocker list', 'status', 'stop', 'drain'],
  doctor: [],
};

export const namedCommands = Object.entries(publicCommands).flatMap(([name, leaves]) =>
  leaves.length ? leaves.map(leaf => [name, ...leaf.split(' ')]) : [[name]]);

export const groupHelpCommands = [...new Set(namedCommands.flatMap(words =>
  words.slice(1).map((_, index) => words.slice(0, index + 1).join(' '))))]
  .map(group => [...group.split(' '), 'help']);

// Added by Hub 0.95.0 (`process recreate`, `hook approve`) and 0.97.0 (`update`).
// No rule names them yet, so Hub 0.3.0 asks about them as unlisted.
export const laterCommands = [['process', 'recreate'], ['hook', 'approve'], ['hook', 'help'], ['update']];
export const laterTools = ['process_recreate'];

export const compatibleCommands = [['secrets', 'approve'], ['process', 'shell']];

export const privateCommands = [
  '__mcp-worker', '__mcp-installation', 'process-guard', 'hook-child', 'agent-terminal-owner', 'process-gateway',
  'terminal-child', 'sandbox-child', 'manager start', 'mcp workspace-headers', 'mcp workspace-launch',
  'mcp auth manager serve', 'mcp auth manager transport', 'mcp auth manager standby',
];
