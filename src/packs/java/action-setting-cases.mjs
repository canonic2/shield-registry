// Independent expected decisions for Java 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

/** Retained cases that still ask. Every other one is now allowed. */
export const stillAsk = [
  // Files outside the project, including agents, settings, caches and outputs.
  'native-agent', 'version-with-extra', 'heap-dump', 'compile-outside', 'runtime-image', 'diagnostic-dump', 'flight-output', 'maven-settings',
  'maven-repo', 'gradle-init-script', 'gradle-project-dir', 'gradle-user-home', 'gradle-java-home',
  // Wrappers and launchers from another folder.
  'absolute-wrapper', 'windows-wrapper', 'gradle-absolute-wrapper', 'gradle-windows-wrapper',
  // Network listeners, debuggers and consoles.
  'debug-listener', 'stat-daemon', 'debugger', 'core-debugger', 'console', 'webserver', 'registry',
  // Code or programs named on the command line.
  'jshell', 'jshell-startup', 'jshell-stdin', 'script-shell', 'maven-exec',
  // Keys and signing.
  'key-import', 'key-provider', 'sign',
  'gradle-scan', 'mcp-unclassified',
].map(name => `${name}-recommended`);

const follows = bothForms([
  ['mvn-deploy', 'mvn deploy', 'package_publishing'],
  ['mvn-deploy-options', 'mvn -B -DskipTests clean deploy', 'package_publishing'],
  ['mvnw-deploy', './mvnw deploy', 'package_publishing'],
  ['mvnd-deploy', 'mvnd deploy', 'package_publishing'],
  ['mvn-deploy-goal', 'mvn deploy:deploy-file -Dfile=target/acme.jar', 'package_publishing'],
  ['mvn-release', 'mvn release:perform', 'package_publishing'],
  ['mvn-central', 'mvn central-publishing:publish', 'package_publishing'],
  ['gradle-publish', 'gradle publish', 'package_publishing'],
  ['gradlew-publish', './gradlew publish', 'package_publishing'],
  ['gradle-publish-module', './gradlew :lib:publish', 'package_publishing'],
  ['gradle-publish-repository', './gradlew publishAllPublicationsToGitHubPackagesRepository', 'package_publishing'],
  ['gradle-publish-plugins', './gradlew publishPlugins', 'package_publishing'],
  ['gradle-publish-central', './gradlew publishToMavenCentral', 'package_publishing'],
  ['mvn-plugin', 'mvn org.example:acme-maven-plugin:1.0:run', 'package_execution'],
  ['mvn-plugin-latest', 'mvn org.example:acme-maven-plugin:run', 'package_execution'],
]);

const always = [...bothForms([
  ['mvn-test', 'mvn -B test -Dtest=TokenServiceTest', 'allow'],
  ['mvn-verify', 'mvn -T 4 -pl web -am clean verify', 'allow'],
  ['mvn-install', 'mvn install -DskipTests', 'allow'],
  ['mvn-tree', 'mvn dependency:tree', 'allow'],
  ['mvn-plugin-prefix', 'mvn spring-boot:run', 'allow'],
  ['mvnw', './mvnw verify', 'allow'],
  ['gradle-build', 'gradle build', 'allow'],
  ['gradlew-test', './gradlew test --tests com.acme.LoginTest --console=plain', 'allow'],
  ['gradlew-module', './gradlew :app:assembleDebug', 'allow'],
  ['gradlew-nested', 'apps/web/gradlew check', 'allow'],
  ['gradlew-bare', 'gradlew check', 'allow'],
  ['gradlew-local', './gradlew publishToMavenLocal', 'allow'],
  ['gradlew-local-publication', './gradlew publishMavenPublicationToMavenLocal', 'allow'],
  ['gradlew-stop', './gradlew --stop', 'allow'],
  ['java-jar', 'java -Xmx2g -jar target/acme.jar --port 8080', 'allow'],
  ['java-class', 'java -cp target/classes:lib/acme.jar com.acme.Main', 'allow'],
  ['javac', 'javac -d target/classes src/Main.java', 'allow'],
  ['jar-list', 'jar tf target/acme.jar', 'allow'],
  ['jps', 'jps -l', 'allow'],
  ['jstack', 'jstack 1234', 'allow'],
  ['key-list', 'keytool -list -keystore config/dev.jks', 'allow'],
  ['verify-signature', 'jarsigner -verify target/acme.jar', 'allow'],
  ['debug-local', 'java -agentlib:jdwp=transport=dt_socket,server=y,address=127.0.0.1:5005 -jar target/acme.jar', 'allow'],
  // Files elsewhere.
  ['java-outside', 'java -jar /outside/acme.jar', 'ask'],
  ['java-classpath-outside', 'java -cp target/classes:/outside/lib.jar com.acme.Main', 'ask'],
  ['java-agent-outside', 'java -javaagent:/outside/agent.jar -jar target/acme.jar', 'ask'],
  ['java-argfile-outside', 'java @/outside/args', 'ask'],
  ['mvn-file-outside', 'mvn -f /outside/pom.xml test', 'ask'],
  ['gradlew-project-outside', './gradlew -p /outside build', 'ask'],
  ['gradlew-init-outside', './gradlew --init-script /outside/init.gradle build', 'ask'],
  ['gradlew-parent', '../acme/gradlew build', 'ask'],
  ['gradlew-outside', '/outside/acme/gradlew build', 'ask'],
  ['jar-secret', 'jar cf target/acme.jar .env', 'ask'],
  // Named risks.
  ['mvn-exec', 'mvn exec:exec -Dexec.executable=ls', 'ask'],
  ['mvn-other-repository', 'mvn deploy -DaltDeploymentRepository=acme::https://packages.example.com', 'ask'],
  ['mvn-remote-repositories', 'mvn dependency:get -DremoteRepositories=https://packages.example.com -Dartifact=org.example:acme:1.0', 'ask'],
  ['mvn-show-passwords', 'mvn help:effective-settings -DshowPasswords=true', 'ask'],
  ['mvn-encrypt', 'mvn --encrypt-password example', 'ask'],
  ['mvn-passphrase', 'mvn verify -Dgpg.passphrase=example', 'ask'],
  ['gradlew-scan', './gradlew build --scan', 'ask'],
  ['gradlew-distribution', './gradlew wrapper --gradle-distribution-url https://example.com/gradle.zip', 'ask'],
  ['debug-network', 'java -agentlib:jdwp=transport=dt_socket,server=y,address=0.0.0.0:5005 -jar target/acme.jar', 'ask'],
  ['jmx-network', 'java -Dcom.sun.management.jmxremote.port=9010 -jar target/acme.jar', 'ask'],
  ['jcmd-agent', 'jcmd 1234 ManagementAgent.start jmxremote.port=9010', 'ask'],
  ['jwebserver-network', 'jwebserver -b 0.0.0.0', 'ask'],
  ['jshell', 'jshell', 'ask'],
  ['key-generate', 'keytool -genkeypair -keystore config/dev.jks', 'ask'],
  ['key-list-password', 'keytool -list -keystore config/dev.jks -storepass example', 'ask'],
  ['key-default', 'keytool -delete -alias acme', 'ask'],
  ['sign', 'jarsigner -keystore config/dev.jks target/acme.jar acme', 'ask'],
  ['package-sign', 'jpackage --mac-sign --input target --main-jar acme.jar', 'ask'],
]),
['options-variable', shell('JAVA_TOOL_OPTIONS=-javaagent:/outside/agent.jar mvn test'), 'ask'],
['cwd-outside', shell('cd / && mvn test'), 'ask'],
];

export const actionSettingCases = settingCases('settings', ['package_execution', 'package_publishing'], {follows, always});
