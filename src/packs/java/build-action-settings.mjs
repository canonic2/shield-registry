// Java 0.3.0: allow JDK tools, Maven and Gradle in a project by default, ask for
// named risks, and let settings decide about publishing and remote plugins.
//
// 0.2.0 asked for everything but version and help output, `mvn test` and
// `./gradlew build` included. Its review of each tool stays as a fallback, so a
// form no Allow covers asks even when Baseline would allow an unknown program.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, option, outsideValue, readable, regex, rule, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('java', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('java', version);
export const settings = pickSettings('package_execution', 'package_publishing');
export const addedCapabilities = ['access-paths-v1', 'argument-paths-v1', 'fallback-rules-v1', 'location-v1', 'negated-selectors-v1', 'requirements-v1', 'unknown-options-v1'];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const packFields = {code_variables: ['JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS', 'JDK_JAVA_OPTIONS', 'JDK_JAVAC_OPTIONS'].map(name =>
  ({name, reason: 'Adds options to every Java program, including ones that load other code.'}))};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const maven = ['mvn', 'mvnw', 'mvnd'];
const gradle = ['gradle', 'gradlew'];
const launchers = ['java', 'javaw'];
// Tools whose words can name output files or folders.
const writers = ['javac', 'jar', 'javadoc', 'jlink', 'jpackage', 'jmod', 'jimage', 'jcmd', 'jfr', 'jmap'];
const readers = ['javap', 'jdeps', 'jdeprscan', 'jnativescan', 'jinfo', 'jps', 'jstack', 'jstat', 'jwebserver', 'serialver'];
const allowed = [...launchers, ...writers, ...readers, ...maven, ...gradle];
export const changedRules = [...allowed, 'keytool', 'jarsigner'].map(name => `${name}-operation`);

// A wrapper inside the project, by relative path.
const wrapper = name => ({regex: String.raw`^(?:\./)?(?:[A-Za-z0-9_-][^/\\\r\n]*/)*${name}(?:\.cmd|\.bat)?$`});
const executable = name => ['mvnw', 'gradlew'].includes(name) ? wrapper(name) : findEntry(old.rules, `${name}-operation`).conditions.executable;

function newRules() {
  const inProject = {within: {root: 'write'}};
  const allow = (id, name, args, check) => {
    const entry = rule(id, executable(name), args, {decision: 'allow', reason: 'Run Java tooling in the project. Rules for known risks ask first.', ...check});
    entry.conditions.cwd = inProject;
    return entry;
  };
  // `-javaagent:/x`, `a.jar:/x` in a class path, and `@/x` argument files.
  const embedded = regex(String.raw`(?s)(?:.*:(?:/[^/]|~|\.\./)|@(?:/|~|\.\./)).*`);
  const only = (word, forbid) => ({kind: 'sequence', prefix: [word], rest: {kind: 'each', min: 0, max: 64, match: {not: regex(`(?:${forbid.join('|')})(?:[:=].*)?`)}}});
  const publishMaven = regex(String.raw`(?:.*:)?deploy(?:-file)?|site-deploy|(?:.*:)?(?:maven-)?release(?:-plugin)?(?::[^:]+)?:(?:prepare|perform|stage|branch)|(?:.*:)?(?:nexus-staging|central-publishing|jreleaser)(?:-maven-plugin)?(?::[^:]+)?:[\w-]+`);
  const publishGradle = regex(String.raw`(?:.*:)?(?:publish(?:\w*Repository|Plugins|\w*Sonatype|\w*MavenCentral|\w*Central\w*)?|upload\w*|closeAndRelease\w*|jreleaser\w*|release)`);
  // Coordinates name a plugin the project need not declare.
  const plugin = regex(String.raw`[\w.-]+:[\w.-]+:[^:]+:[\w-]+|[\w-]+\.[\w.-]+:[\w.-]+:[\w-]+`);
  const secret = regex(String.raw`(?s)-[PD][^=]*(?:[Pp]assw|[Pp]assphrase|[Tt]oken|[Ss]ecret|[Cc]redential)[^=]*=.*`);
  return [
    ...allowed.flatMap(name => [
      allow(`${name}-default`, name, {kind: 'any'}, wordCheck({short_clusters: false, words: writers.includes(name) ? writable : readable})),
      rule(`${name}-outside-value`, executable(name), contains([outsideValue, embedded]), {reason: 'Review a file outside the project. Use a project-relative path.'}),
    ]),
    allow('keytool-read', 'keytool', only({one_of: ['-list', '-printcert']}, ['-storepass', '-keypass', '-providerclass', '-providerpath', '-addprovider', '-sslserver']), wordCheck({short_clusters: false})),
    allow('jarsigner-verify', 'jarsigner', only('-verify', ['-storepass', '-keypass', '-providerClass', '-providerPath', '-addprovider']), wordCheck({short_clusters: false})),

    ...maven.flatMap(name => [
      rule(`${name}-publication`, executable(name), contains([publishMaven]), {setting: 'package_publishing', reason: 'Publish the project to a repository.'}),
      rule(`${name}-remote-plugin`, executable(name), contains([plugin]), {setting: 'package_execution', reason: 'Download and run a Maven plugin.'}),
      rule(`${name}-program`, executable(name), contains([regex(String.raw`(?:.*:)?exec(?:-maven-plugin)?(?::[^:]+)?:exec`)]), {reason: 'Run another program through Maven.'}),
      rule(`${name}-other-source`, executable(name), contains([regex('(?s)-D(?:altDeploymentRepository|altReleaseDeploymentRepository|altSnapshotDeploymentRepository|remoteRepositories|distributionUrl)=.*')]),
        {reason: 'Use another repository.'}),
      rule(`${name}-credentials`, executable(name), contains([secret, regex('-DshowPasswords(?:=.*)?'), regex('(?s)(?:--encrypt-(?:master-)?password|-emp|-ep)(?:=.*)?')]), {reason: 'Pass, encrypt or show credentials.'}),
    ]),
    ...gradle.flatMap(name => [
      rule(`${name}-publication`, executable(name), contains([publishGradle]), {setting: 'package_publishing', reason: 'Publish the project to a repository.'}),
      rule(`${name}-scan`, executable(name), contains(['--scan']), {reason: 'Upload details of this build to a scan server.'}),
      rule(`${name}-other-source`, executable(name), contains(option('--gradle-distribution-url')), {reason: 'Use another Gradle distribution.'}),
      rule(`${name}-credentials`, executable(name), contains([secret]), {reason: 'Pass credentials on the command line.'}),
    ]),
    ...launchers.map(name => rule(`${name}-network`, executable(name), contains([
      regex(String.raw`-(?:agentlib:|Xrun)jdwp.*address=(?:\*|0\.0\.0\.0|\[?::\]?).*`), regex(String.raw`-Dcom\.sun\.management\.jmxremote\.(?:port|rmi\.port)=.*`)]),
    {reason: 'Open a debugger or management port to the network.'})),
    rule('jcmd-management-agent', executable('jcmd'), contains(['ManagementAgent.start']), {reason: 'Open a management port to the network.'}),
    rule('jwebserver-network', executable('jwebserver'), contains(['-b', ...option('--bind-address')]), {reason: 'Serve files on another network address.'}),
    rule('jpackage-sign', executable('jpackage'), contains(['--mac-sign']), {reason: 'Sign a package with a stored key.'}),
  ];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  Object.assign(pack, structuredClone(packFields));
  pack.settings = structuredClone(settings);
  pack.capabilities = [...new Set([...pack.capabilities, 'settings-v1', 'code-variables-v1', ...addedCapabilities])];
  for (const id of changedRules) findEntry(pack.rules, id).fallback = true;
  pack.rules.push(...structuredClone(built));
  return pack;
}

/** The command index, with each new rule beside the review of its tool. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) command.rule_ids.push(...addedRules.filter(id => id.startsWith(`${command.name}-`)));
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const nowAllowed = askedExcept(await caseDocuments(previous), stillAsk);
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Java permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

Maven, Gradle, their wrappers and the everyday JDK tools run in the approved
write folders without asking, unless a rule below asks. 0.2.0 asked for
everything but version and help output:

\`\`\`sh
mvn -B clean verify
./gradlew :app:test --tests com.acme.LoginTest
java -jar target/acme.jar
javac -d target/classes src/Main.java
\`\`\`

These run project code: tests, build scripts, plugins and annotation
processors. Run a wrapper by a relative path, such as \`./gradlew\` or
\`apps/web/mvnw\`; an absolute path asks.

## Settings

Each is \`allow\` by default; choose \`ask\` to review every request.

| Setting | Covers |
| --- | --- |
| \`package_publishing\` | \`mvn deploy\` and \`release:perform\`, Gradle \`publish\` tasks. Publishing to the local Maven repository never asks |
| \`package_execution\` | A Maven plugin named by its coordinates, such as \`org.example:plugin:1.0:run\` |

Other language packs use the same names. A build script can publish from any
task, so the first setting covers the usual task names only.

## Asks with any setting

- a file outside the approved folders, or a protected one such as \`.env\`,
  including class paths, agents, init scripts and \`-D\` or \`-P\` values;
- \`mvn exec:exec\`, \`jshell\` and \`jrunscript\`;
- another deployment repository or Gradle distribution;
- \`gradle --scan\`, which uploads details of the build;
- passwords and tokens on the command line, \`-DshowPasswords\`, keystore changes
  and signing;
- debuggers, and debugger, management or web server ports open to the network;
- an inline \`JAVA_TOOL_OPTIONS\`, \`_JAVA_OPTIONS\`, \`JDK_JAVA_OPTIONS\` or
  \`JDK_JAVAC_OPTIONS\` assignment.

Regenerate with \`npm run build:pack -- java\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/java/java-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
