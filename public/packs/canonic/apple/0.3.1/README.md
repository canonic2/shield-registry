# Apple development permissions 0.3.1

Apple and Baseline share the `signing_metadata` setting. It defaults to
`allow` for these exact queries with `security` or `/usr/bin/security`.

```sh
security find-identity -v -p codesigning
security find-certificate -a -c "Apple Development" -p
```

Choose `ask` to review these lookups of developer names, team identifiers
and public certificates.

The separate `provisioning_profiles` setting defaults to `allow` for
`security cms -D -i target/App.app/embedded.mobileprovision`. The resolved
file must exist inside a readable app bundle. Output goes to standard output.
Choose `ask` to review the team and device identifiers the profile may list.
The general profile decoder accepts other `.mobileprovision` inputs.
Shield can verify an existing input in a pipeline only when it recognizes
the other stages as read-only.

Other identity searches, keychain operations and signing artifacts keep
their [0.3.0 rules](../0.3.0/README.md).

Regenerate with `npm run build:pack -- apple`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-signing-metadata.test.mjs`.
