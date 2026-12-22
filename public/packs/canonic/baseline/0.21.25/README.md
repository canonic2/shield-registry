# Baseline permissions 0.21.25

Checksums of files in approved folders are allowed after a command that may
change files, such as a build:

```sh
cargo build --locked; shasum -a 256 target/debug/acme
```

Earlier versions required proof that the file existed, which Shield can't give
there. This covers `shasum`, `sha1sum` to `sha512sum`, `md5sum`,
`b2sum`, `cksum` and `md5`. Files outside approved folders or in
protected ones such as `.ssh`, and checksum lists (`--check`), still ask.
So does `shasum` when a Perl variable such as `PERL5OPT` is set.

Setting variables with `env` no longer asks by itself:

```sh
env ACME_LOGS=logs PORT=3000 pnpm run dev
```

Shield decides the command after the variables, so `env ACME_MODE=1 rm -rf /`
is still denied. Variables that choose code to run, such as `PATH`, `HOME`,
`LD_PRELOAD` or one that a selected pack declares, still ask. So do `env -S`,
more than eight variables, and `env NAME=value` without a command, which prints
the environment.

Approval prompts no longer mention Strict, a profile that pack format 2 removed.

Baseline allows programs that no installed pack covers. When a command with such
a program asked for another reason, the prompt said "Strict asks before running
a program no installed pack covers". Shield now gives its own explanation, such
as a `cd` it couldn't resolve.

With Shield 0.91.0 or later, an unquoted IPv6 loopback URL is allowed like the
quoted one, as in `curl -s http://[::1]:8080/status`. Earlier Shield versions
ask for it. Quoting the URL works in both.

Other behavior follows [0.21.24](../0.21.24/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-profile-wording.test.mjs`.
