// Independent expected decisions for Android 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

/** Retained commands that still ask, by tool name. The other ones that asked are now allowed. */
export const stillAsk = [
  /^mcp$/, /^android-unmodeled/, /^adb\.(?:cmd|bat) /, /\/outside(?:\/|$| )/, /[ =]\.(?:git|env)\b/,
  // Another ADB server, wireless debugging, elevated access and system images.
  /^adb (?:-H|-L|-P|-a|--future)/, /^adb (?:connect|pair|tcpip|root|remount|disable-verity|sideload|keygen|bugreport)\b/, /^adb reboot bootloader/,
  // Incomplete, unknown or wrongly typed commands.
  /^adb$/, /^adb -s(?: \S+ version| \S+ shell)?$/, /^adb shell$/, /^adb (?:devices emulator|get-state shell|help install|version shell|sync|push -n|install-multi-package)/,
  /^adb install (?:--future|\.\/app\.aab|\.\/one\.apk)/, /^adb logcat -d ; reboot/,
  // Device data, system settings and anything the device shell would interpret.
  /^adb uninstall/, /^adb shell "?(?:-x|rm|setprop|settings put)\b/, /^adb shell pm (?:clear|grant)/, /^adb shell .*(?:'|>|\$\(|&&|;)/,
  /^adb shell dumpsys window \| grep/, /^adb shell input text "hello world/, /^adb pull \S+ \S+ \.\/build$/,
  // Emulator data, images and network, and AVD removal.
  /^emulator .*-(?:wipe-data|qemu|http-proxy)/, /^avdmanager (?:delete|move|create avd -f)/,
  /^sdkmanager --(?:licenses|proxy)/, /^apksigner (?:sign|--help)/, /^bundletool .*--ks/,
];

const follows = bothForms([
  ['install', 'adb install -r app/build/outputs/apk/debug/app-debug.apk', 'device_changes'],
  ['install-usb', 'adb -d install app-debug.apk', 'device_changes'],
  ['install-selected', 'adb -s RF8N325D5TE install app-debug.apk', 'device_changes'],
  ['push', 'adb push fixtures/photo.jpg /sdcard/photo.jpg', 'device_changes'],
  ['start', 'adb shell am start -n com.example.app/.MainActivity', 'device_changes'],
  ['input', 'adb -s RF8N325D5TE shell input tap 100 200', 'device_changes'],
  ['reboot', 'adb reboot', 'device_changes'],
  ['bundle-install', 'bundletool install-apks --apks=build/app.apks', 'device_changes'],
  ['sdk-platform', 'sdkmanager --install platform-tools', 'tool_installs'],
  ['sdk-update', 'sdkmanager --update', 'tool_installs'],
]).concat([
  ['sdk-package', shell("sdkmanager 'platforms;android-36'"), 'tool_installs'],
  ['device-quoted', shell("adb shell 'am start -n com.example.app/.MainActivity'"), 'device_changes'],
]);

const always = [...bothForms([
  ['emulator-install', 'adb -s emulator-5554 install app-debug.apk', 'allow'],
  ['emulator-install-short', 'adb -e install app-debug.apk', 'allow'],
  ['emulator-start', 'adb -s emulator-5554 shell am start -n com.example.app/.MainActivity', 'allow'],
  ['emulator-bundle', 'bundletool install-apks --apks=build/app.apks --device-id=emulator-5554', 'allow'],
  ['logcat', 'adb logcat -d -s ExampleTag', 'allow'],
  ['pull', 'adb pull /sdcard/screen.png build/screen.png', 'allow'],
  ['monkey', 'adb -e shell monkey -p com.example.app 500', 'allow'],
  ['run-as', 'adb -e shell run-as com.example.app ls files', 'allow'],
  ['cat', 'adb shell cat /proc/meminfo', 'allow'],
  ['forward-devtools', 'adb forward tcp:9222 localabstract:chrome_devtools_remote', 'allow'],
  ['emulator-console', 'adb -e emu geo fix 0 0', 'allow'],
  ['kill-server', 'adb kill-server', 'allow'],
  ['emulator-run', 'emulator -avd Example_API_36 -no-window -gpu swiftshader_indirect -memory 4096', 'allow'],
  ['zipalign', 'zipalign -f 4 build/app.apk build/aligned.apk', 'allow'],
  ['verify', 'apksigner verify --print-certs build/app.apk', 'allow'],
  ['bundle', 'bundletool build-apks --bundle=build/app.aab --output=build/app.apks', 'allow'],
  ['sdk-list', 'sdkmanager --list_installed', 'allow'],
  ['avd-list', 'avdmanager list avd', 'allow'],
  // Files elsewhere.
  ['install-outside', 'adb -e install /outside/app.apk', 'ask'],
  ['push-secret', 'adb -e push .env /sdcard/env', 'ask'],
  ['pull-outside', 'adb pull /sdcard/screen.png /outside/screen.png', 'ask'],
  ['align-outside', 'zipalign 4 build/app.apk /outside/app.apk', 'ask'],
  ['bundle-outside', 'bundletool build-apks --bundle=/outside/app.aab --output=build/app.apks', 'ask'],
  ['emulator-outside', 'emulator -avd Example -sdcard /outside/card.img', 'ask'],
  ['sdk-root', 'sdkmanager --sdk_root=/outside/sdk --list', 'ask'],
  // Named risks.
  ['shell-interactive', 'adb shell', 'ask'],
  ['shell-remove', 'adb -e shell rm -rf /sdcard/Download', 'ask'],
  ['shell-run-as-remove', 'adb -e shell run-as com.example.app rm -r files', 'ask'],
  ['shell-su', 'adb -e shell su 0 id', 'ask'],
  ['shell-sh', 'adb -e shell sh /data/local/tmp/run.sh', 'ask'],
  ['shell-find-delete', 'adb -e shell find /sdcard -delete', 'ask'],
  ['shell-find-exec', 'adb -e shell find /sdcard -exec rm {} +', 'ask'],
  ['shell-settings', 'adb -e shell settings put global airplane_mode_on 1', 'ask'],
  ['shell-clear', 'adb -e shell pm clear com.example.app', 'ask'],
  ['shell-cmd-clear', 'adb -e shell cmd package clear com.example.app', 'ask'],
  ['shell-content', 'adb shell content query --uri content://sms', 'ask'],
  ['uninstall', 'adb -e uninstall com.example.app', 'ask'],
  ['wireless', 'adb connect device.example:5555', 'ask'],
  ['root', 'adb root', 'ask'],
  ['reboot-bootloader', 'adb reboot bootloader', 'ask'],
  ['bugreport', 'adb bugreport build/report.zip', 'ask'],
  ['wipe', 'emulator -avd Example -wipe-data', 'ask'],
  ['avd-delete', 'avdmanager delete avd -n Example', 'ask'],
  ['avd-force', 'avdmanager create avd --force -n Example -k image', 'ask'],
  ['licenses', 'sdkmanager --licenses', 'ask'],
  ['sign', 'apksigner sign --ks config/debug.jks build/app.apk', 'ask'],
  ['bundle-sign', 'bundletool build-apks --bundle=build/app.aab --output=build/app.apks --ks=config/debug.jks', 'ask'],
]),
['pipe', shell("adb shell 'dumpsys window | grep mCurrentFocus'"), 'allow'],
['pipe-selected', shell('adb -s emulator-5554 shell "ps -A | grep com.example.app | head -5"'), 'allow'],
['pipe-shell', shell("adb shell 'cat /sdcard/run.sh | sh'"), 'ask'],
['pipe-redirect', shell("adb shell 'dumpsys window | grep Focus > /sdcard/out'"), 'ask'],
['pipe-chain', shell("adb shell 'getprop | grep ro; reboot'"), 'ask'],
['quoted-remove', shell("adb shell 'run-as com.example.app rm -r files'"), 'ask'],
['avd-create', shell("avdmanager create avd -n Example -k 'system-images;android-36;google_apis;x86_64'"), 'allow'],
];

export const actionSettingCases = settingCases('settings', ['device_changes', 'tool_installs'], {follows, always});
