# Apple development permissions 0.1.2

Routine investigation and a bounded simulator app loop are Allow in Loose and
Recommended, and Ask in Strict. Explicit host paths must resolve within approved
roots, outside credentials, policy, Git metadata and agent settings. Unknown
options retain review. Codex executable prefixes hand commands to Shield; they
do not authorize them independently.

Examples:

```sh
idevicesyslog -u ExampleDevice --no-colors -m Interruption
idevicesyslog -p 'Acme|ReportCrash' --output reports/device.log
idevice_id -l
ideviceinfo --simple --key ProductVersion
xcrun simctl boot ExampleDevice
xcrun simctl bootstatus booted -b
xcrun simctl install booted build/Acme.app
xcrun simctl launch booted com.example.acme
xcrun devicectl device info processes --device ExampleDevice
xcrun xcresulttool get test-results summary --path build/Acme.xcresult
xcrun xccov view --report --json build/Acme.xcresult
codesign --verify --deep build/Acme.app
otool -L build/Acme
```

## Development and investigation sweep

| Family | Routine coverage | Review boundary |
| --- | --- | --- |
| iPhone logging | `idevicesyslog` stream filters, process list, checked output files | Archive extraction and unknown options |
| libimobiledevice discovery | `idevice_id`, name reads, `ideviceinfo --simple` queries | Renaming, automatic pairing, backup/restore, device configuration and recovery |
| Simulator loop | Boot, bootstatus, individual shutdown, app/container metadata, checked screenshots, install from approved paths, launch without app arguments, terminate | Shutdown all, erase/delete, app data resets, privacy/keychain changes, media, URLs and arbitrary `spawn` commands |
| Physical device investigation | `devicectl device info` apps, services, details, displays, files, lock state and processes; checked JSON/log output | Pairing, install/launch/process control, notification posting, copies, profiles and reboot |
| Instruments | List devices, templates and instruments | Attach/record/inject, trace imports/exports and file writes |
| Results and coverage | Current `xcresulttool get test-results` summary/tests/test-details/activities and metadata reads; `xccov view` | Attachments export, result mutation/merge and unlisted legacy syntax |
| Signatures and binary metadata | `codesign --display/--verify`, stdout entitlements, `dwarfdump --uuid`, `otool -L/-l/-h/-hv`, `lipo -info/-archs` | Signing/removing signatures, generated binaries, arbitrary symbol/process inspection and unlisted options |
| Xcode and Swift | Tool identity/help, SDK lookup and existing formatter rules | Builds/tests/run, manifests, macros/plugins, dependency resolution and project queries that can resolve packages or evaluate manifests |
| CocoaPods and SwiftLint | Existing identity/help policy | Ruby plugins/Podfiles, inherited or remote lint configuration, fixes and generated files |
| Keychain, distribution and host setup | Keychain-list/default/login queries, signing identity listing, provisioning-profile decode from approved files | Secret reads, key/trust changes, uploads, notarization, installer creation, Xcode selection, component downloads and installation |
| Other macOS investigation | No blanket permission for `log`, `sample`, `spindump`, `lldb`, `instruments`, `plutil`, `defaults`, `launchctl`, `system_profiler`, `ioreg`, `vmmap`, `leaks` or `fs_usage` | These tools combine reads with private process/system inspection, executable expressions, privileged operations or host writes; bounded rules require a separate reviewed extension |

Build/test and dependency commands are normal development, but this release
does not establish execution trust for them. They continue to Ask in Loose and
Recommended and Deny in Strict. A future execution setting must cover scripts,
manifests, plugins, environment and explicit input/output paths together.

`idevicecrashreport` moves reports off the phone by default. Even its `--keep`
form can materialize links from the device; it needs a reviewed acquisition
boundary rather than a blanket read allowance. This pack does not authorize it.

The sweep covers every executable in the existing Apple inventory and the
adjacent investigation families above. It is a policy and command-interface
audit; it does not run builds or capture data from connected devices.

## Evidence and validation

See Apple's [command-line tool reference](https://developer.apple.com/documentation/xcode/xcode-command-line-tool-reference),
the installed tools' help, and upstream libimobiledevice manuals for
[syslog](https://github.com/libimobiledevice/libimobiledevice/blob/master/docs/idevicesyslog.1),
[information](https://github.com/libimobiledevice/libimobiledevice/blob/master/docs/ideviceinfo.1) and
[crash reports](https://github.com/libimobiledevice/libimobiledevice/blob/master/docs/idevicecrashreport.1).
Other existing policy follows [0.1.0](../0.1.0/README.md) and
[0.1.1](../0.1.1/README.md). Requires Shield `>=0.85.0, <1.0.0`.

Regenerate with `npm run build:pack -- apple`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/apple-investigation.test.mjs`.
Source changes do not activate policy in consuming projects. Publication and a
confirmed Shield pack update are separate operations.
