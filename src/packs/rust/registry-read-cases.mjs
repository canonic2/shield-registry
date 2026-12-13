// Independent expected decisions for Rust 0.2.13, in the order loose,
// recommended, strict.
const routine = ['allow', 'allow', 'ask'];
const ask = ['ask', 'ask', 'ask'];

export const registryReadRows = [
  ['search', ['cargo', 'search', 'acme-widgets', '--limit', '1', '--registry', 'crates-io'], routine],
  ['info', ['cargo', 'info', 'acme-widgets@1.2.3', '--registry', 'crates-io'], routine],
  ['equals', ['cargo', 'info', '--registry=crates-io', 'acme-widgets'], routine],
  ['private-registry', ['cargo', 'search', 'acme-widgets', '--registry', 'acme'], ask],
  ['private-registry-equals', ['cargo', 'info', '--registry=acme', 'acme-widgets'], ask],
  ['similar-registry', ['cargo', 'info', 'acme-widgets', '--registry', 'crates-io-mirror'], ask],
  ['toolchain-private-registry', ['cargo', '+nightly', 'info', 'acme-widgets', '--registry', 'acme'], ask],
  ['toolchain', ['cargo', '+nightly', 'info', 'acme-widgets', '--registry', 'crates-io'], routine],
  ['rustup-run', ['rustup', 'run', 'stable', 'cargo', 'search', 'acme-widgets', '--registry', 'crates-io'], routine],
  ['without-registry', ['cargo', 'search', 'acme-widgets'], routine],
  ['registry-url', ['cargo', 'search', 'acme-widgets', '--registry', 'https://registry.example.com'], ask],
  ['index', ['cargo', 'search', 'acme-widgets', '--index', 'https://registry.example.com/index'], ask],
  ['index-equals', ['cargo', 'info', 'acme-widgets', '--registry', 'crates-io', '--index=https://registry.example.com'], ask],
  ['token', ['cargo', 'search', 'acme-widgets', '--registry', 'crates-io', '--token', 'example'], ask],
  ['credential-provider', ['cargo', 'info', 'acme-widgets', '--credential-provider', 'example'], ask],
  ['publish', ['cargo', 'publish', '--registry', 'crates-io'], ask],
  ['publish-equals', ['cargo', 'publish', '--registry=crates-io'], ask],
  ['owner', ['cargo', 'owner', '--list', '--registry', 'crates-io'], ask],
  ['yank', ['cargo', 'yank', 'acme-widgets@1.2.3', '--registry', 'crates-io'], ask],
  ['login', ['cargo', 'login', '--registry', 'crates-io'], ask],
  ['install', ['cargo', 'install', 'info', '--registry', 'crates-io'], ask],
  ['toolchain-publish', ['cargo', '+nightly', 'publish', '--registry', 'crates-io'], ask],
  ['rustup-run-publish', ['rustup', 'run', 'stable', 'cargo', 'publish', '--registry', 'crates-io'], ask],
  ['registry-before-publish', ['cargo', '--registry', 'crates-io', 'publish'], ask],
  ['registry-equals-before-publish', ['cargo', '--registry=crates-io', 'publish'], ask],
  ['toolchain-registry-before-publish', ['cargo', '+nightly', '--registry=crates-io', 'publish'], ask],
  ['leading-option-publish', ['cargo', '--quiet', 'publish', '--registry', 'crates-io'], ask],
];

export const registryReadCases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  registryReadRows.map(([name, argv, decisions]) => ({name: `registry-read-${name}-${profile}`, profile, argv, expected: decisions[index]})))};
