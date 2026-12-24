// Independent expected decisions for Apple 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

/**
 * Retained commands that still ask, without any `xcrun` in front. The other
 * retained cases that asked are now allowed.
 */
export const stillAsk = [
  // Not a command this pack knows, or a copy of one from another folder.
  /^mcp$/, /^\/outside\//, /^\S+-unrelated/, /^xcrun(?: --?(?:kill-cache|sdk|toolchain|future\S*))*$/, /^future-operation/,
  /^sh /, /^devicectl device uninstall/,
  // Files elsewhere or protected.
  /\/outside(?:\/|$| )/, /\.\.\//, /[ =]\.(?:shield|git|ssh)\//,
  // Keys, credentials and signing.
  /^security\b/, /^productsign\b/, /^codesign .*(?:--sign|--remove-signature)/, /^notarytool store-credentials/, /^altool .*--(?:generate-api-key|store-password)/,
  // The active Xcode, its license and its components.
  /^xcode-select\b/, /^xcodebuild .*-(?:license|runFirstLaunch|deleteComponent|prepareDeviceSupport|allowProvisioningUpdates)/,
  // Simulator and device data beyond the app under test.
  /^simctl (?:spawn|diagnose|keychain|pbpaste|pbsync|runtime add)\b/, /^devicectl (?:diagnose|manage)\b/, /^devicectl device (?:sysdiagnose|info authListing)/,
  /^idevice/,
  // Inline code, other sources and package ownership.
  /^swift$/, /^swift (?:repl|-e|-$|package --disable-sandbox|package config)/, /^swiftlint .*https:/, /^pod (?:repo (?:add|add-cdn|remove)|ipc repl)\b/,
  /^pod trunk (?:add-owner|delete|deprecate|register|remove-owner)/, /^pod spec yank/, /^pkgutil --forget/,
  // The formatter keeps its own path rules.
  /^swift-format\b/, /^swift format\b/,
];

const follows = bothForms([
  ['device-install', 'xcrun devicectl device install app --device ExampleDevice build/Acme.app', 'device_changes'],
  ['device-launch', 'xcrun devicectl device process launch --device ExampleDevice com.example.acme', 'device_changes'],
  ['device-launch-direct', 'devicectl device process launch --device ExampleDevice com.example.acme', 'device_changes'],
  ['device-options', 'xcrun devicectl --verbose device install app --device ExampleDevice build/Acme.app', 'device_changes'],
  ['device-reboot', 'xcrun devicectl device reboot --device ExampleDevice', 'device_changes'],
  ['device-copy', 'xcrun devicectl device copy to --device ExampleDevice --source fixtures/data --destination data', 'device_changes'],
  ['altool', 'xcrun altool --upload-app -f dist/Acme.ipa -t ios --apiKey EXAMPLE --apiIssuer example', 'app_uploads'],
  ['altool-package', 'altool --upload-package dist/Acme.ipa', 'app_uploads'],
  ['notarize', 'xcrun notarytool submit dist/Acme.zip --keychain-profile acme-profile --wait', 'app_uploads'],
  ['export-archive', 'xcodebuild -exportArchive -archivePath build/Acme.xcarchive -exportPath dist -exportOptionsPlist Export.plist', 'app_uploads'],
  ['pod-update', 'pod update Acme', 'package_additions'],
  ['swift-update', 'swift package update', 'package_additions'],
  ['swift-add', 'swift package add-dependency https://github.com/example/acme.git --from 1.0.0', 'package_additions'],
  ['swift-add-path', 'swift package --package-path tools add-dependency https://github.com/example/acme.git', 'package_additions'],
  ['pod-try', 'pod try Acme', 'package_execution'],
  ['swift-install', 'swift package experimental-install', 'tool_installs'],
  ['swift-sdk', 'swift sdk install https://example.com/sdk.artifactbundle.tar.gz', 'tool_installs'],
  ['download-platform', 'xcodebuild -downloadPlatform iOS', 'tool_installs'],
  ['pod-push', 'pod trunk push Acme.podspec', 'package_publishing'],
  ['pod-repo-push', 'pod repo push acme Acme.podspec', 'package_publishing'],
  ['swift-publish', 'swift package-registry publish acme.Library 1.0.0', 'package_publishing'],
]);

const always = [...bothForms([
  ['build', 'xcodebuild -scheme Acme -configuration Debug build', 'allow'],
  ['test', 'xcodebuild test -project Acme.xcodeproj -scheme Acme -derivedDataPath build/derived CODE_SIGNING_ALLOWED=NO', 'allow'],
  ['xcrun-build', 'xcrun xcodebuild -list', 'allow'],
  ['swift-build', 'swift build -c release', 'allow'],
  ['swift-test', 'swift test --filter LoginTests --parallel', 'allow'],
  ['swift-run', 'swift run acme --port 8080', 'allow'],
  ['swift-package-path', 'swift build --package-path tools', 'allow'],
  ['swift-resolve', 'swift package resolve', 'allow'],
  ['xcrun-swift', 'xcrun swift test', 'allow'],
  ['sdk-swiftc', 'xcrun --sdk iphonesimulator swiftc -typecheck Sources/Main.swift', 'allow'],
  ['sdk-path', 'xcrun --sdk iphoneos --show-sdk-path', 'allow'],
  ['find', 'xcrun --find swiftc', 'allow'],
  ['pod-install', 'pod install --repo-update', 'allow'],
  ['swiftlint', 'swiftlint lint --strict Sources', 'allow'],
  ['openurl', 'xcrun simctl openurl booted acme://settings', 'allow'],
  ['push', 'xcrun simctl push booted com.example.acme fixtures/push.json', 'allow'],
  ['simulator-log', 'xcrun simctl spawn booted log stream --level debug', 'allow'],
  ['simulator-create', 'xcrun simctl create AcmeTest iPhone-17', 'allow'],
  ['device-list', 'xcrun devicectl list devices', 'allow'],
  ['notary-log', 'xcrun notarytool log ExampleSubmission --keychain-profile acme-profile', 'allow'],
  ['staple', 'xcrun stapler staple dist/Acme.app', 'allow'],
  ['coverage', 'xcrun xccov view --report --json build/Acme.xcresult', 'allow'],
  ['version', 'agvtool what-version', 'allow'],
  // Destructive forms stay refused, including beside the new Allows.
  ['simulator-erase', 'xcrun simctl erase all', 'deny'],
  ['simulator-delete', 'xcrun simctl delete unavailable', 'deny'],
  ['simulator-delete-direct', 'simctl delete all', 'deny'],
  ['simulator-uninstall', 'xcrun simctl uninstall booted com.example.acme', 'deny'],
  ['device-uninstall', 'xcrun devicectl device uninstall app --device ExampleDevice com.example.acme', 'deny'],
  ['device-unpair', 'xcrun devicectl manage unpair --device ExampleDevice', 'deny'],
  ['simulator-runtime-delete', 'xcrun simctl runtime --set simulators delete all', 'deny'],
  ['device-uninstall-options', 'xcrun devicectl -q device --timeout 5 uninstall app --device ExampleDevice com.example.acme', 'deny'],
  ['simulator-defaults-delete', 'xcrun simctl spawn booted defaults delete com.example.acme', 'ask'],
  ['simulator-delete-outside', 'xcrun simctl --set=/outside delete all', 'deny'],
  ['device-unpair-outside', 'devicectl -j/outside/x.json manage unpair --device ExampleDevice', 'deny'],
  ['simulator-uninstall-keychain', 'simctl uninstall booted keychain', 'deny'],
  ['simulator-spawn-set', 'xcrun simctl --set=simulators spawn booted sh', 'ask'],
  ['keychain-delete', 'security delete-keychain build/acme.keychain', 'deny'],
  // Files elsewhere.
  ['project-outside', 'xcodebuild -project /outside/Acme.xcodeproj build', 'ask'],
  ['derived-outside', 'xcodebuild -scheme Acme -derivedDataPath /outside/derived build', 'ask'],
  ['setting-outside', 'xcodebuild -scheme Acme SYMROOT=/outside/build', 'ask'],
  ['package-outside', 'swift build --package-path /outside', 'ask'],
  ['package-outside-attached', 'swift build --package-path=/outside', 'ask'],
  ['archive-outside', 'xcrun altool --upload-app -f /outside/Acme.ipa', 'ask'],
  ['notarize-secret', 'xcrun notarytool submit .env --keychain-profile acme-profile', 'ask'],
  ['copy-secret', 'xcrun devicectl device copy to --device ExampleDevice --source .env --destination data', 'ask'],
  // Named risks.
  ['provisioning', 'xcodebuild -scheme Acme -allowProvisioningUpdates build', 'ask'],
  ['macro-validation', 'xcodebuild -scheme Acme -skipMacroValidation build', 'ask'],
  ['license', 'xcodebuild -license accept', 'ask'],
  ['xcrun-license', 'xcrun xcodebuild -license accept', 'ask'],
  ['switch', 'xcode-select --switch Xcode.app', 'ask'],
  ['repl', 'swift repl', 'ask'],
  ['inline', 'swift -e 1', 'ask'],
  ['sandbox', 'swift build --disable-sandbox', 'ask'],
  ['plugin-network', 'swift package plugin --allow-network-connections all acme', 'ask'],
  ['spawn', 'xcrun simctl spawn booted sh', 'ask'],
  ['clipboard', 'xcrun simctl pbpaste booted', 'ask'],
  ['simulator-keychain', 'xcrun simctl keychain booted reset', 'ask'],
  ['sysdiagnose', 'xcrun devicectl device sysdiagnose --device ExampleDevice', 'ask'],
  ['pair', 'xcrun devicectl manage pair --device ExampleDevice', 'ask'],
  ['sign', 'codesign --force --sign ExampleIdentity build/Acme.app', 'ask'],
  ['sign-short', 'codesign -fs ExampleIdentity build/Acme.app', 'ask'],
  ['xcrun-sign', 'xcrun codesign -s ExampleIdentity build/Acme.app', 'ask'],
  ['sign-package', 'pkgbuild --root build/root --sign ExampleIdentity dist/Acme.pkg', 'ask'],
  ['certificates', 'security find-certificate -a', 'ask'],
  ['notary-password', 'xcrun notarytool submit dist/Acme.zip --apple-id me@example.com --password example', 'ask'],
  ['altool-password', 'xcrun altool --upload-app -f dist/Acme.ipa -u me@example.com -p example', 'ask'],
  ['trunk-owner', 'pod trunk add-owner Acme me@example.com', 'ask'],
  ['pod-source', 'pod repo add acme https://example.com/specs.git', 'ask'],
  ['swift-mirror', 'swift package config set-mirror --original example --mirror example', 'ask'],
  ['xcrun-unknown', 'xcrun acme-tool run', 'ask'],
]),
['destination', shell("xcodebuild test -scheme Acme -destination 'platform=iOS Simulator,name=iPhone 17'"), 'allow'],
['cwd-outside', shell('cd / && xcodebuild build'), 'ask'],
];

export const actionSettingCases = settingCases('settings',
  ['device_changes', 'app_uploads', 'package_additions', 'tool_installs', 'package_execution', 'package_publishing'], {follows, always});
