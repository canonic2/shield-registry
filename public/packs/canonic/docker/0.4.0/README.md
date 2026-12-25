# Docker permissions 0.4.0

Requires Shield `>=0.87.0, <1.0.0`.

Two settings decide whether common actions ask. Each is `allow` by default;
choose `ask` to review every request, as 0.3.2 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `image_pushes` | `push`, `image push`, `manifest` create, annotate and push, `buildx imagetools create`, builds with `--push`, and Compose `push` and `publish` | `login`, image signing, plugin pushes, `imagetools create` with `-f` or `--metadata-file`, `compose publish --with-env`, and builds that already asked |
| `volume_removal` | `volume rm` and `compose down -v` for the whole application | `volume prune`, `system prune`, and Compose `-v` on any other command |

Deleting a volume permanently deletes its data. On `compose run`, `-v` mounts a
host folder instead, so it still asks. So do `compose rm -v` and `compose down
-v SERVICE`.

Everything else carries forward from [0.3.2](../0.3.2/README.md).

Regenerate with `npm run build:pack -- docker`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/docker/docker-action-settings.test.mjs`.
