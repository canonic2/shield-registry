const requests = [
  ['working', ['rm', '-r', 'acme', '--', 'docs/old.md'], 'ask'],
  ['working-cached-filename', ['rm', '-r', 'acme', '--', '--cached'], 'ask'],
  ['working-cached-repo-value', ['rm', '--repo=--cached', '--', 'docs/old.md'], 'ask'],
  ['working-options-out-of-order', ['--json', 'rm', 'docs/old.md', '--repo', 'acme'], 'ask'],
  ['working-literal-line-break', ['rm', '--', 'docs/old\nnotes.md'], 'ask'],
  ['cached', ['rm', '--cached', '-r', 'acme', '--', 'docs/old.md'], 'allow'],
  ['cached-late', ['rm', 'docs/old.md', '--cached', '--repo=acme'], 'allow'],
  ['cached-literal-line-break', ['rm', '--cached', '--', 'docs/old\nnotes.md'], 'allow'],
  ['without-path', ['rm', '-r', 'acme'], 'allow'],
  ['cached-without-path', ['rm', '--cached', '-r', 'acme'], 'allow'],
  ['cached-with-unfamiliar-option', ['rm', '--cached', '--future-option', 'docs/old.md'], 'deny'],
  ['cached-with-malformed-flag', ['rm', '--cached=false', 'docs/old.md'], 'deny'],
  ['working-with-unfamiliar-option', ['rm', '--future-option', 'docs/old.md'], 'deny'],
  ['cached-outside-project', ['--project=/outside/acme', 'rm', '--cached', 'docs/old.md'], 'ask'],
  ['cached-protected-project', ['rm', '--cached', '--project=.shield', 'docs/old.md'], 'ask'],
  ['cached-outside-config', ['rm', '--cached', '--config=/outside/gate.yml', 'docs/old.md'], 'deny'],
  ['working-protected-config', ['rm', '--config=.shield/config.yml', 'docs/old.md'], 'deny'],
  ['help', ['rm', '--help'], 'allow'],
  ['help-short', ['rm', '-h'], 'allow'],
  ['help-cached', ['rm', '--cached', '--help'], 'allow'],
  ['help-with-path', ['rm', 'docs/old.md', '--help'], 'allow'],
  ['help-literal-filename', ['rm', '--', '--help'], 'ask'],
];

const bound = {type: 'stdio', command: '/Users/acme/.local/bin/gate', args: ['mcp', 'serve'], env: {}};
const mcp = {gate: {transport: bound, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};
const toolRequests = [
  ['fetch-inferred-remote', 'fetch', {repo: 'acme', branches: ['feature']}, 'allow'],
  ['fetch-preview-inferred-remote', 'fetch_preview', {repo: 'acme', branches: ['feature']}, 'allow'],
  ['push-inferred-remote', 'push', {repo: 'acme', branch: 'feature'}, 'allow', 'ask'],
  ['push-preview-inferred-remote', 'push_preview', {repo: 'acme', branch: 'feature'}, 'allow'],
  ['branch-remove', 'branch_remove', {repo: 'acme', branches: ['squash-merged']}, 'allow'],
  ['branch-remove-force', 'branch_remove', {repo: 'acme', branches: ['unique'], force: true}, 'ask', 'deny'],
  ['recover', 'recover', {}, 'allow'],
  ['recover-outside-project', 'recover', {project: '/outside/acme'}, 'ask'],
  ['recover-outside-config', 'recover', {config: '/outside/gate.yml'}, 'deny'],
  ['docs', 'docs_read', {path: 'cli.md'}, 'allow'],
  ['retained-docs', 'gate_docs_read', {path: 'cli.md'}, 'allow'],
];

export const gateTrackedRemovalCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...requests.map(([name, args, expected]) => ({
      name: `gate-rm-${name}-${profile}`, profile, argv: ['gate', ...args], expected,
    })),
    ...toolRequests.map(([name, tool, args, ordinary, strict = ordinary]) => ({
      name: `gate-mcp-${name}-${profile}`, profile, mcp,
      input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}},
      expected: profile === 'strict' ? strict : ordinary,
    })),
  ]),
};
