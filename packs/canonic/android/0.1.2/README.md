# Android development permissions 0.1.2

Requires Shield `>=0.85.0, <1.0.0`.

## App testing with ADB and the emulator

Loose and Recommended allow the commands an agent runs to install, drive and
inspect an app on a test device or emulator. Strict denies them, as it does
every other ADB and emulator operation.

```sh
adb devices -l
adb -s emulator-5554 wait-for-device
adb -s emulator-5554 install -r -t app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.example.app/.MainActivity
adb shell input tap 540 1200
adb shell input text hello
adb exec-out screencap -p > screenshot.png
adb shell uiautomator dump /sdcard/window.xml
adb pull /sdcard/window.xml build/window.xml
adb logcat -d -v time
adb shell pm list packages com.example
adb shell "dumpsys activity activities"
adb reverse tcp:8081 tcp:8081
adb shell am force-stop com.example.app
emulator -list-avds
emulator -avd Example_API_36 -no-window -no-snapshot -no-audio
```

| Operation | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| `devices`, `get-state`, `get-serialno`, `get-devpath`, `wait-for-*` and `start-server` | Allow | Allow | Deny |
| `install` and `install-multiple` of APKs in approved folders | Allow | Allow | Deny |
| `push` from an approved folder and `pull` into one | Allow | Allow | Deny |
| `logcat` | Allow | Allow | Deny |
| `shell` or `exec-out` with `am start`, `force-stop`, `kill` or `instrument`, `input`, `screencap`, `screenrecord`, `uiautomator`, `dumpsys`, `getprop`, `logcat`, `wm`, `ls`, `ps`, `pidof`, `pm list`, `pm path`, `pm dump`, `settings get` and `settings list` | Allow | Allow | Deny |
| `forward` and `reverse` of `tcp:PORT` pairs, and their `--list` and `--remove` forms | Allow | Allow | Deny |
| `uninstall`, and `shell pm clear`, `uninstall`, `grant`, `revoke` and `reset-permissions`, for apps in `app_packages` | Allow | Allow | Deny |
| `emulator -list-avds`, and `emulator -avd NAME` or `@NAME` with display, snapshot, GPU, memory and port options | Allow | Allow | Deny |
| Everything else | Ask | Ask | Deny |

One device selector can come first: `-s SERIAL`, `-t ID`, `-d` or `-e`.
`adb devices` starts the local ADB server when it isn't running.

### The device shell

The device shell joins the words after `shell` into one command line and
parses it again. Each word must be plain: letters, digits and
`_ @ % + = : , . / -`. The whole command can also be one quoted word whose
words are plain. Spaces inside a word, quotes, globs such as `*`, and shell
operators such as `;`, `&&`, `|`, `>` and `$(...)` on the device ask, so use
the host shell for pipes and redirection:

```sh
adb shell dumpsys window | grep mCurrentFocus
```

Input and activity commands act on the selected device as its user would.
Choose a test device or an emulator. Shell commands not listed here, such as
`rm`, `setprop`, `settings put`, `cmd`, `monkey` and `run-as`, ask.

### Apps the agent may reset

Uninstalling an app or clearing its data deletes the data it holds on the
device. Name the apps an agent may reset in the `app_packages` setting,
usually the builds of the app under test:

```sh
shield pack configure canonic/android --set 'app_packages=["com.example.app","com.example.app.debug"]'
```

Without the setting, and for other apps, these commands ask.

### Still reviewed

- Server options that choose another server or listen on the network, such as
  `-H`, `-P`, `-L` and `-a`, and `kill-server`.
- APKs, push sources and pull destinations outside approved folders or in
  protected ones such as `.git` and `.env`.
- `install-multi-package`, `sideload`, `bugreport`, `sync`, `emu`, `backup`
  and `restore`.
- `connect`, `pair`, `tcpip`, `root`, `unroot`, `remount`, `disable-verity`,
  `reboot` and `keygen`.
- Port forwarding with other socket kinds, such as `localabstract:` or `jdwp:`.
- Emulator options that name files, wipe data, set a proxy or DNS, or pass
  QEMU options, such as `-wipe-data`, `-datadir`, `-system`, `-http-proxy` and
  `-qemu`.
- `.bat` and `.cmd` launchers, which can run other code first.

Inherited server settings such as `ANDROID_SERIAL` and `ADB_SERVER_SOCKET`
remain host configuration.

Other decisions follow [0.1.1](../0.1.1/README.md) and
[0.1.0](../0.1.0/README.md).

Generate with `npm run build:pack -- android`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/android-device-queries.test.mjs`.
