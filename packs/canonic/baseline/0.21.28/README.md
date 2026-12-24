# Baseline permissions 0.21.28

Baseline's reviews of `docker rm`, `docker rmi`, `docker volume rm` and
`docker system prune` now apply only when no other pack decides the command.

| Request | 0.21.27 | 0.21.28 |
| --- | --- | --- |
| Without the Docker pack | Ask | Ask |
| `docker rm` and `docker rmi` with the Docker pack | Ask | Allow, as that pack decides |
| `docker volume rm` with the Docker pack | Ask | The pack's `volume_removal` setting decides |
| `docker system prune` with the Docker pack | Ask | Ask |

Everything else follows [0.21.27](../0.21.27/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-docker-reviews.test.mjs`.
