# Java permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

Maven, Gradle, their wrappers and the everyday JDK tools run in the approved
write folders without asking, unless a rule below asks. 0.2.0 asked for
everything but version and help output:

```sh
mvn -B clean verify
./gradlew :app:test --tests com.acme.LoginTest
java -jar target/acme.jar
javac -d target/classes src/Main.java
```

These run project code: tests, build scripts, plugins and annotation
processors. Run a wrapper by a relative path, such as `./gradlew` or
`apps/web/mvnw`; an absolute path asks.

## Settings

Each is `allow` by default; choose `ask` to review every request.

| Setting | Covers |
| --- | --- |
| `package_publishing` | `mvn deploy` and `release:perform`, Gradle `publish` tasks. Publishing to the local Maven repository never asks |
| `package_execution` | A Maven plugin named by its coordinates, such as `org.example:plugin:1.0:run` |

Other language packs use the same names. A build script can publish from any
task, so the first setting covers the usual task names only.

## Asks with any setting

- a file outside the approved folders, or a protected one such as `.env`,
  including class paths, agents, init scripts and `-D` or `-P` values;
- `mvn exec:exec`, `jshell` and `jrunscript`;
- another deployment repository or Gradle distribution;
- `gradle --scan`, which uploads details of the build;
- passwords and tokens on the command line, `-DshowPasswords`, keystore changes
  and signing;
- debuggers, and debugger, management or web server ports open to the network;
- an inline `JAVA_TOOL_OPTIONS`, `_JAVA_OPTIONS`, `JDK_JAVA_OPTIONS` or
  `JDK_JAVAC_OPTIONS` assignment.

Regenerate with `npm run build:pack -- java`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/java/java-action-settings.test.mjs`.
