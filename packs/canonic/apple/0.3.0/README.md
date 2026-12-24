# Apple permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

Builds, tests, simulators and inspection run in the approved write folders
without asking, directly or through `xcrun`:

```sh
xcodebuild test -scheme Acme -destination 'platform=iOS Simulator,name=iPhone 17'
swift test
pod install
xcrun simctl openurl booted acme://settings
```

These run project code: build scripts, tests, macros, manifests and Podfiles.

## Settings

Each is `allow` by default; choose `ask` to review every request.

| Setting | Covers |
| --- | --- |
| `device_changes` | Installing, launching and controlling apps on a physical device, copying files to it, and restarting it with `devicectl` |
| `app_uploads` | `altool` uploads, `notarytool submit`, and `xcodebuild -exportArchive`, whose options file can upload the build |
| `package_additions` | `pod update`, `swift package update` and `add-dependency` |
| `tool_installs` | Xcode platforms and components, Swift SDKs, `swift package experimental-install` |
| `package_execution` | `pod try` |
| `package_publishing` | `pod trunk push`, `pod repo push`, `swift package-registry publish` |

`xcodebuild test` can also run on a physical device, which Shield cannot tell
from the command, so `device_changes` does not cover it.

## Asks with any setting

- a file outside the approved folders, or a protected one such as `.env`;
- signing, provisioning updates, and most `security` commands;
- passwords on the command line, and creating or storing credentials;
- `xcode-select` changes, the Xcode license and first launch;
- skipping macro or plugin validation, and plugins outside their sandbox;
- inline Swift, other package sources, and changes to a published pod;
- `simctl spawn` for programs other than `log`, `defaults` and
  `notifyutil`, simulator keychains, and reading the clipboard;
- device diagnostics and pairing;
- `xcrun` with a tool this pack does not cover.

Deleting or erasing simulators, uninstalling apps, unpairing devices and
deleting keychain items stay refused.

Regenerate with `npm run build:pack -- apple`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-action-settings.test.mjs`.
