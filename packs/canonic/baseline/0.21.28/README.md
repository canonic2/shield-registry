# Baseline permissions 0.21.28

Baseline's reviews of `docker rm`, `docker rmi`, `docker volume rm` and
`docker system prune` now apply only when no other pack decides the command.

| Request | 0.21.27 | 0.21.28 |
| --- | --- | --- |
| Without the Docker pack | Ask | Ask |
| `docker rm` and `docker rmi` with the Docker pack | Ask | Allow, as that pack decides |
| `docker volume rm` with the Docker pack | Ask | The pack's `volume_removal` setting decides |
| `docker system prune` with the Docker pack | Ask | Ask |

## tar with a folder

`tar -C FOLDER` no longer asks when the folder is approved:

| Request | 0.21.27 | 0.21.28 |
| --- | --- | --- |
| `tar -czf build/src.tar.gz -C src .` | Ask | Allow |
| `tar -xf build/src.tar -C build/acme` | Ask | Allow |
| `tar -xf build/src.tar`, or with `-C .` | Ask | Ask |

When creating, name members relative to the folder, without `..`. Extracting
can replace files, so it needs a folder below the project or another approved
write folder. Absolute names, renaming, followed links and lists of files still
ask, and options that run a program are still refused.

## cargo run

`cargo run` is allowed, as `cargo test` and `cargo build` were. Without the
Rust pack, `cargo publish`, `install`, `uninstall` and `yank` still ask.

Everything else follows [0.21.27](../0.21.27/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-docker-reviews.test.mjs`.
