// Expectations follow launcher semantics, independently of the builder.
export const trustedCaseNames = ['shell-trusted-exec-recommended', 'shell-trusted-container-exec-recommended',
  'shell-trusted-shell-recommended', 'shell-trusted-detach-keys-recommended'];
const settings = {docker_contexts: ['desktop-linux'], docker_trusted_exec_contexts: ['desktop-linux']};
export const compatibilityCases = () => ({schema_version: 2, cases: [
  ['unknown-child', 'docker --context desktop-linux exec app acme-unknown', 'allow'],
  ['shell-child', "docker --context=desktop-linux container exec app sh -c 'acme-unknown'", 'allow'],
  ['no-selection', 'docker exec app acme-unknown', 'ask'],
  ['unselected', 'docker --context other exec app acme-unknown', 'ask'],
  ['repeated', 'docker --context desktop-linux --context desktop-linux exec app acme-unknown', 'ask'],
  ['host', 'docker --context desktop-linux -H unix:///other.sock exec app acme-unknown', 'ask'],
  ['env-outside', 'docker --context desktop-linux exec --env-file /outside/env app acme-unknown', 'ask'],
  ['env-protected', 'docker --context desktop-linux exec --env-file .env app acme-unknown', 'ask'],
  ['privileged', 'docker --context desktop-linux exec --privileged app acme-unknown', 'ask'],
  ['unknown-option', 'docker --context desktop-linux exec --future app acme-unknown', 'ask'],
  ['host-tail', 'docker --context desktop-linux exec app acme-unknown; acme-host-unknown', 'ask'],
].map(([name, source, expected]) => ({name, settings: structuredClone(settings),
  input: {kind: 'shell', dialect: 'bash', dialect_version: null, source, original_input: {}}, expected}))});
