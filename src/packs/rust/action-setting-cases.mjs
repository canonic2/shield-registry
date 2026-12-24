// Independent expected decisions for the Rust 0.3.0 settings and Cargo fallback.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

const run = command => ({argv: command.split(' ')});

/** Retained cases that asked in 0.2.15 and are allowed by default. */
export const nowAllowed = ['clean-recommended', 'install-recommended', 'env-unlisted-command-recommended',
  // Aliases, plugins and forms the pack does not name.
  'topic-help-recommended', 'unknown-recommended', 'xtask-help-recommended', 'review-reasons-info-missing-crate-recommended',
  'compiler-metadata-xtask-help-recommended', 'compiler-metadata-xtask-install-recommended',
  'nextest-inspect-show-config-test-groups-recommended', 'nextest-inspect-show-config-no-command-recommended'];

const follows = [
  ['install', run('cargo install cargo-nextest --locked'), 'tool_installs'],
  ['install-version', run('cargo install --version 1.2.3 acme-tool'), 'tool_installs'],
  ['install-path', run('cargo install --path .'), 'tool_installs'],
  ['toolchain-install', run('cargo +stable install acme-tool'), 'tool_installs'],
  ['rustup-install', run('rustup run stable cargo install acme-tool'), 'tool_installs'],
  ['install-unlisted-option', run('cargo install acme-tool --no-track'), 'tool_installs'],
  ['install-after-options', run('cargo -q --locked install acme-tool --no-track'), 'tool_installs'],
  ['toolchain-install-after-options', run('cargo +stable -q --locked install acme-tool --no-track'), 'tool_installs'],
  ['binstall', run('cargo binstall acme-tool'), 'tool_installs'],
  ['publish', run('cargo publish'), 'package_publishing'],
  ['publish-package', run('cargo publish -p acme --locked'), 'package_publishing'],
  ['toolchain-publish', run('cargo +stable publish'), 'package_publishing'],
  ['publish-unlisted-option', run('cargo publish --future-option'), 'package_publishing'],
  ['toolchain-publish-after-options', run('cargo +stable -q --locked publish --future-option'), 'package_publishing'],
];

const always = [
  ['publish-dry-run', run('cargo publish --dry-run'), 'allow'],
  ['clean', run('cargo clean'), 'allow'],
  ['clean-package', run('cargo clean -p acme'), 'allow'],
  ['clean-toolchain', run('cargo +stable clean'), 'allow'],
  ['clean-outside', run('cargo clean --target-dir /outside'), 'deny'],
  ['add', run('cargo add serde'), 'allow'],
  // The source or registry is not the one Cargo uses by default.
  ['install-git', run('cargo install --git https://example.com/acme.git'), 'ask'],
  ['install-registry', run('cargo install --registry acme acme-tool'), 'ask'],
  ['install-index', run('cargo install --index https://example.com/index acme-tool'), 'ask'],
  ['install-config', run('cargo install --config build.rustc-wrapper="x" acme-tool'), 'ask'],
  ['install-root-outside', run('cargo install --root /outside acme-tool'), 'deny'],
  ['publish-registry', run('cargo publish --registry acme'), 'ask'],
  ['publish-token', run('cargo publish --token example'), 'ask'],
  ['publish-outside', run('cargo publish --manifest-path /outside/Cargo.toml'), 'ask'],
  ['yank', run('cargo yank --version 1.0.0 acme'), 'ask'],
  ['login', run('cargo login'), 'ask'],

  // Aliases, plugins and options the pack does not name.
  ...bothForms([
    ['xtask', 'cargo xtask check-notices', 'allow'],
    ['xtask-options', 'cargo xtask adapter-test --file tests/native.mjs --filter setup', 'allow'],
    ['xtask-toolchain', 'cargo +nightly xtask check-notices', 'allow'],
    ['xtask-rustup', 'rustup run nightly cargo xtask check-notices', 'allow'],
    ['xtask-after-options', 'cargo --locked -q xtask check-notices', 'allow'],
    ['xtask-named-login', 'cargo xtask login', 'allow'],
    ['plugin', 'cargo machete', 'allow'],
    ['unlisted-option', 'cargo build --timings', 'allow'],
    ['help-topic', 'cargo help xtask', 'allow'],
    ['test-filter', 'cargo test publish -- --nocapture', 'allow'],
    ['test-filter-after-option', 'cargo --locked test login', 'allow'],
    ['run-program-option', 'cargo run -- --output=/tmp/acme', 'allow'],
    ['test-program-option', 'cargo test -- --logfile=/tmp/acme', 'allow'],
    ['run-program-operand', 'cargo run -- /tmp/acme', 'allow'],
    ['run-program-operand-after-option', 'cargo -q run --timings -- /tmp/acme', 'allow'],
    ['test-build-outside', 'cargo test --timings --target-dir /outside', 'ask'],
    ['watch', 'cargo watch -x test', 'allow'],
    ['release-preview', 'cargo release patch', 'allow'],
    ['xtask-outside', 'cargo xtask install --prefix /outside', 'ask'],
    ['xtask-outside-attached', 'cargo xtask install --prefix=/outside', 'ask'],
    ['xtask-protected', 'cargo xtask check .env', 'ask'],
    ['xtask-config', 'cargo --config alias.xtask="run" xtask check', 'ask'],
    ['build-outside', 'cargo build --artifact-dir /outside', 'ask'],
    ['build-outside-attached', 'cargo build --artifact-dir=/outside', 'ask'],
    ['xtask-outside-after-option', 'cargo -q xtask install --prefix=/outside', 'ask'],
    ['nextest-external-archive', 'cargo nextest run --archive-file=/outside/a.tar.zst', 'ask'],
    ['install-git-after-options', 'cargo +stable -q --locked install --git https://example.com/acme.git', 'ask'],
    ['add-git', 'cargo add --git https://example.com/acme.git acme', 'ask'],
    ['add-git-attached', 'cargo add --git=https://example.com/acme.git acme', 'ask'],
    ['yank-after-options', 'cargo -q --locked yank acme@1.0.0', 'ask'],
    ['yank-toolchain', 'cargo +stable yank acme@1.0.0', 'ask'],
    ['owner', 'cargo owner --add acme-user acme', 'ask'],
    ['uninstall', 'cargo uninstall acme-tool', 'ask'],
    ['uninstall-rustup', 'rustup run stable cargo uninstall acme-tool', 'ask'],
    ['login-toolchain-after-options', 'cargo +stable -q --locked login', 'ask'],
    ['nextest-self-update', 'cargo nextest self update', 'ask'],
    ['nextest-debugger', 'cargo nextest run --debugger acme-debugger', 'ask'],
    ['watch-command', 'cargo watch -s acme-command', 'ask'],
    ['release-execute', 'cargo release patch --execute', 'ask'],
    ['workspace-publish', 'cargo workspaces publish patch', 'ask'],
  ]),
  // As an agent runs it, from a package folder.
  ['xtask-in-package', shell('cd src && cargo xtask check-notices'), 'allow'],
  ['xtask-outside-folder', shell('cd /outside && cargo xtask check-notices'), 'ask'],
  ['build-outside-folder', shell('cd /outside && cargo build'), 'ask'],
];

export const actionSettingCases = settingCases('settings', ['tool_installs', 'package_publishing'], {follows, always});

// The same decisions for the executables a project names in its settings.
const local = {cargo_executable: ['/opt/rust/bin/cargo'], rustup_executable: ['/opt/rust/bin/rustup']};
for (const [name, command, expected] of [
  ['xtask', '/opt/rust/bin/cargo xtask check-notices', 'allow'],
  ['xtask-toolchain', '/opt/rust/bin/cargo +nightly xtask check-notices', 'allow'],
  ['xtask-rustup', '/opt/rust/bin/rustup run nightly cargo xtask check-notices', 'allow'],
  ['xtask-outside', '/opt/rust/bin/cargo xtask install --prefix /outside', 'ask'],
  ['yank', '/opt/rust/bin/cargo yank acme@1.0.0', 'ask'],
  ['uninstall-rustup', '/opt/rust/bin/rustup run stable cargo uninstall acme-tool', 'ask'],
]) actionSettingCases.cases.push({name: `settings-local-${name}`, ...run(command), settings: local, expected});
