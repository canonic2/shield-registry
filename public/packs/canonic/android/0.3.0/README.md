# Android permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

The app test loop, emulators and SDK tooling run without asking:

```sh
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell 'dumpsys window | grep mCurrentFocus'
emulator -avd Example_API_36 -no-window
bundletool build-apks --bundle=build/app.aab --output=build/app.apks
```

The Java pack covers Gradle.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| `device_changes` | `allow` | Installing with `adb` or `bundletool`, copying files to a device, starting and driving apps, and restarting it |
| `tool_installs` | `allow` | Installing, updating and removing SDK packages with `sdkmanager` |
| `app_packages` | none | The apps agents may uninstall, clear and change permissions for |

With `device_changes` set to `ask`, commands for a named emulator still run
without asking: use `adb -e`, `adb -s emulator-5554` or
`--device-id=emulator-5554`. Without a selector, Shield cannot tell which
device ADB would use, so it asks. Gradle tasks such as `installDebug` are not
covered.

## Asks with any setting

- a file outside the approved folders, or a protected one such as `.env`;
- signing keys;
- uninstalling, clearing or changing permissions of an app that
  `app_packages` does not list;
- an interactive device shell, `su`, `sh`, `rm`, system settings, and
  redirections or chained commands in the device shell;
- wireless debugging, another ADB server, `adb root`, sideloading and bug
  reports;
- erasing an emulator's data, and deleting, moving or replacing a virtual
  device;
- SDK licenses and proxies.

Regenerate with `npm run build:pack -- android`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/android/android-action-settings.test.mjs`.
