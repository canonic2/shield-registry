# canonic/docker 0.3.0

This release is in pack format 2 and requires Shield `>=0.87.0, <1.0.0`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.

Variables are now settings, with the same names and values: `docker_contexts`,
`docker_trusted_exec_contexts`, `codex_host_docker_version`.

Shield recognizes reviewed Docker releases by their exact bytes for checked
container reads and for commands on contexts listed in
`docker_trusted_exec_contexts`. Shield 0.87.0 recognizes only the format 1
releases, so until a Shield release reviews this one, those commands ask, such
as `docker --context acme exec app make test` with `acme` listed. Other
decisions are unchanged.

Rules, settings and coverage otherwise follow [0.2.2](../0.2.2/README.md).

Regenerate with `npm run build:pack -- docker`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`.
