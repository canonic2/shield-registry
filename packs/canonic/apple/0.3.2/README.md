# Apple development permissions 0.3.2

`xcrun [--sdk NAME] clang` and `clang++` syntax checks with `-fsyntax-only`
are now allowed without asking when source files and local `-I` / `-F` /
`-isysroot` paths stay inside approved read folders (or standard Xcode /
Command Line Tools SDK directories for `-isysroot`) and options come from a
reviewed read-only set (`-W…`, `-std=`, `-target`, `-x`, `-fobjc-arc`,
`-fmodules`, `-D`, `-U`, deployment-target flags).

```sh
xcrun --sdk iphonesimulator clang -fsyntax-only -Wall -fobjc-arc -std=c++20 -target arm64-apple-ios16.4-simulator ios/View.mm
```

Options that load code (`-fplugin=`, `-fpass-plugin=`, `-Xclang -load`), write
files (`-o`, `-MF`, `-MJ`, `-serialize-diagnostics`, `-fmodules-cache-path=`,
`-Wp,…`), read response or configuration files (`@FILE`, `--config`), select a
custom `--toolchain` or non-standard `--sdk`, set `DEVELOPER_DIR` or
`TOOLCHAINS`, or reference paths outside approved read folders continue to ask.

## Read-only `codesign` verification and display

`codesign --verify` and `codesign --display` (directly and through `xcrun`)
now accept `--verbose=N` (such as `--verbose=2`) in addition to bare
`--verbose` and `-v`/`-vv`. `codesign-default` and `xcrun-codesign-default-*`
exclude `--verify`, `--display` and `-d` so read-only checks against binaries
in approved read-only folders (`access_paths.read`) are no longer overridden
by `codesign-default`'s write-root requirement.

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with `npm run build:pack -- apple`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-clang-syntax-check.test.mjs`.
