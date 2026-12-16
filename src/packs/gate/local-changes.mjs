// Gate 0.2.24: allow operations whose only risk is losing local work in the
// project, when the project is inside the approved writable roots.
//
// Discarding changes, removing tracked files, force-removing branches,
// sessions or worktrees and force-adding ignored files change only the
// project's own files, index and refs. Loose and Recommended allow them when
// the working folder and any `--project`, `-C`, worktree folder or MCP
// `project` are inside the writable roots, and keep their earlier decision
// otherwise. Strict keeps its decision. Remote URL changes, leased pushes to
// other destinations, agent setup and the MCP server launch keep their review.

const protectedFolders = ['.git', '.shield', '.aws', '.ssh', '.codex', '.claude']
  .map(path => ({root: 'project', path}));
const writable = {within: {root: 'write'}, exclude: protectedFolders};
const message = 'Local changes are allowed inside the approved writable project. Select a project and worktree inside the approved writable roots, or approve this request.';

// CLI rules; `operand` marks the worktree folder the command names.
export const localChangeCli = {
  'discard': {},
  'rm-working-files': {},
  'add-force': {},
  'branch-remove-force': {},
  'session-remove-confirm': {},
  'worktree-remove-confirm': {operand: true},
  'worktree-remove-discard': {operand: true},
  'worktree-remove-branch': {operand: true},
};

export const localChangeMcp = [
  'mcp-discard',
  'mcp-add-force',
  'mcp-branch_remove-force',
  'mcp-session_remove',
  'mcp-session_remove-project',
  'mcp-worktree_remove-discard',
  'mcp-worktree_remove-discard-dry-run',
  'mcp-worktree_remove-branch',
  'mcp-worktree_remove-discard-and-branch',
];

// Gate's `worktree remove -f` and `--force` are aliases of `--discard-changes`.
const discardAliases = ['--discard-changes', '-f', '--force'];

// Outside the writable roots the earlier decision applies, and a requirement
// that fails never allows.
function relax(rule, requirements) {
  const unmet = Object.fromEntries(Object.entries(rule.decision)
    .map(([profile, decision]) => [profile, decision === 'allow' ? 'ask' : decision]));
  rule.on_unmet = {decision: unmet, message};
  rule.decision = {loose: 'allow', recommended: 'allow', strict: rule.decision.strict};
  rule.requirements = requirements;
}

function grammarOf(args) {
  const {require_any, require_all, forbid, ...grammar} = structuredClone(args);
  return grammar;
}

export function allowLocalChanges(pack) {
  const rules = new Map(pack.rules.map(rule => [rule.id, rule]));
  const get = id => rules.get(id) ?? (() => { throw new Error(`Gate rule ${id} is missing`); })();
  // Gate's shared grammar for the leading project options of any operation.
  const projectGrammar = pack.preconditions.find(entry => entry.id === 'gate-project-option')
    .requires_any[0].argument_paths.grammar;

  const discard = get('worktree-remove-discard').conditions.arguments;
  discard.flags = [...new Set([...discard.flags, '--force'])];
  discard.require_any = discardAliases;
  for (const id of ['worktree-remove-confirm', 'worktree-remove-branch']) {
    const args = get(id).conditions.arguments;
    args.flags = [...new Set([...args.flags, ...discardAliases])];
    args.forbid =[...new Set([...(args.forbid ?? []), ...discardAliases])];
  }

  for (const [id, {operand}] of Object.entries(localChangeCli)) {
    const rule = get(id);
    const paths = {
      grammar: operand ? grammarOf(rule.conditions.arguments) : structuredClone(projectGrammar),
      options: {'--project': {path: writable}, '-C': {path: writable}},
    };
    if (operand) paths.operands = {path: writable};
    relax(rule, {cwd: {within: {root: 'write'}}, argument_paths: paths});
  }

  // Without `project` the call acts on the server's own project, so the rule
  // allows. Shield cannot match an omitted field, so a twin that matches an
  // explicit `project` checks it is an absolute writable folder; when it is
  // not, the twin's Ask ties with the Allow and wins.
  const check = {field_paths: {'/project': {absolute: true, path: writable}}};
  const twins = [];
  for (const id of localChangeMcp) {
    const rule = get(id);
    if (rule.conditions.fields?.['/project']) {
      relax(rule, check);
      continue;
    }
    const twin = structuredClone(rule);
    twin.id = `${id}-explicit-project`;
    twin.conditions.fields = {...twin.conditions.fields, '/project': {not: {exact: null}}};
    relax(twin, check);
    rule.decision = {loose: 'allow', recommended: 'allow', strict: rule.decision.strict};
    twins.push([rule, twin]);
  }
  for (const [rule, twin] of twins) pack.rules.splice(pack.rules.indexOf(rule) + 1, 0, twin);
  return pack;
}
