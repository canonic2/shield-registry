const profiles = ['loose', 'recommended', 'strict'];
const policy = '.shield/config.yml';
const candidate = 'candidate.yml';
const ordinary = 'notes.txt';

function file(action, sources, destination = null) {
  return {kind: 'file', action, sources, destination, recursive: false, original_input: {}};
}

function argv(executable, args) {
  return {kind: 'argv', executable, arguments: args, original_input: {}};
}

function shell(source) {
  return {kind: 'shell', dialect: 'bash', dialect_version: null, source, original_input: {}};
}

export function shieldPolicyEditCases({symlinks = false} = {}) {
  const mutatesPolicy = [
    ['file-edit-config', file('write', [], policy)],
    ['file-edit-policy', file('write', [], '.shield/policy.yml')],
    ['file-edit-grouped-rules', file('write', [], '.config/shield/rules.yml')],
    ['file-edit-lock', file('write', [], '.shield/shield.local.lock')],
    ['shell-edit-ordinary-and-policy', shell('printf "%s\\n" sample > notes.txt; printf "%s\\n" sample > .shield/config.yml')],
    ['file-remove-policy', file('remove', [policy])],
    ['file-remove-policy-directory', {...file('remove', ['.config/shield']), recursive: true}],
    ...(symlinks ? [
      ['file-remove-policy-link', file('remove', ['.shield/config.local.yml'])],
      ['file-edit-through-policy-link', file('write', [], 'policy-alias.yml')],
    ] : []),
    ['file-move-policy', file('move', [policy], 'archived.yml')],
    ['file-replace-policy', file('copy', [candidate], policy)],
    ['argv-copy-into-policy', argv('cp', [candidate, policy])],
    ['shell-redirect-into-policy', shell('printf "%s\\n" sample > .shield/config.yml')],
  ];
  const inspectsPolicy = [
    ['file-read-policy', file('read', [policy])],
    ['gate-explain-policy', argv('gate', ['explain', policy])],
    ['gate-diff-policy', argv('gate', ['diff', '-r', 'main', '--', policy])],
    ['gate-diff-policy-without-separator', argv('gate', ['diff', '-r', 'main', policy])],
    ['gate-preview-discard-policy', argv('gate', ['discard', '-r', 'main', '--dry-run', '--', policy])],
  ];
  return {schema_version: 1, cases: profiles.flatMap(profile => [
    ...mutatesPolicy.map(([name, input]) => ({name: `${name}-${profile}`, profile, expected: 'ask', input})),
    ...inspectsPolicy.map(([name, input]) => ({name: `${name}-${profile}`, profile, expected: 'allow', input})),
    {name: `gate-discard-policy-${profile}`, profile, expected: profile === 'strict' ? 'deny' : 'ask',
      input: argv('gate', ['discard', '-r', 'main', '--', policy])},
    {name: `shell-edit-with-outside-target-${profile}`, profile, expected: 'deny',
      input: shell('printf "%s\\n" sample > .shield/config.yml; printf "%s\\n" sample > ../outside.txt')},
    {name: `file-edit-ordinary-${profile}`, profile, expected: profile === 'strict' ? 'ask' : 'allow',
      input: file('write', [], ordinary)},
  ])};
}
