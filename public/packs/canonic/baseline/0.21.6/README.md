# Baseline permissions 0.21.6

All profiles allow Shield's session mode tools on a
[matching Shield connection](../0.19.0/README.md#shield-mcp):

- `session_mode_show` returns how a session handles policy Asks and Denies.
- `session_mode_set` makes a session stricter at once, such as
  `deny-asks`. A looser mode (`allow-asks`, `allow-all`, or `default`
  from `deny-asks`) opens Shield's confirmation form, and the mode changes
  only when the user accepts it. An agent cannot answer that form, so the
  host is not asked first.

Shield refuses an unknown mode or a missing session before changing anything.
Connections that do not match, such as another project, a wrapper or HTTP,
still ask.

The operator commands `shield session mode`, `shield session grant` and
`shield session token` stay reserved for the terminal, and their help is
allowed. Shield refuses an agent's `shield session mode set` and
`shield session token create` itself in every profile, so an agent cannot
loosen its own session from a shell.

Shield 0.69.0 and later provide these tools. Older Shield versions do not list
them, so the rules have no effect there. This release keeps the Shield
`>=0.66.0, <1.0.0` engine range.

Other rules and requirements match [Baseline 0.21.5](../0.21.5/README.md).

Generate with `node scripts/build-baseline-session-modes.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-session-modes.test.mjs`.

Licensed under MIT.
