// Independent expected decisions for the Rust 0.3.0 settings.
import {settingCases} from '../shared/action-settings.mjs';

const run = command => ({argv: command.split(' ')});

/** Retained cases that asked in 0.2.15 and are allowed by default. */
export const nowAllowed = ['clean-recommended', 'install-recommended', 'env-unlisted-command-recommended'];

const follows = [
  ['install', run('cargo install cargo-nextest --locked'), 'tool_installs'],
  ['install-version', run('cargo install --version 1.2.3 acme-tool'), 'tool_installs'],
  ['install-path', run('cargo install --path .'), 'tool_installs'],
  ['toolchain-install', run('cargo +stable install acme-tool'), 'tool_installs'],
  ['rustup-install', run('rustup run stable cargo install acme-tool'), 'tool_installs'],
  ['publish', run('cargo publish'), 'package_publishing'],
  ['publish-package', run('cargo publish -p acme --locked'), 'package_publishing'],
  ['toolchain-publish', run('cargo +stable publish'), 'package_publishing'],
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
];

export const actionSettingCases = settingCases('settings', ['tool_installs', 'package_publishing'], {follows, always});
