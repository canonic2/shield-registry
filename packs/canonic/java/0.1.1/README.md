# canonic/java 0.1.1

## Codex CLI approval

Every declared CLI tool and literal launcher alias has an executable prefix.
This changes Codex's approval handoff; command rules, profile decisions, path
checks, settings, MCP permissions and retained fixtures are unchanged.

Shield publishes the Codex executable prefixes `["gradle"]`, `["gradle.bat"]`, `["gradle.cmd"]`, `["gradle.exe"]`, `["gradlew"]`, `["gradlew.bat"]`, `["gradlew.cmd"]`, `["jar"]`, `["jar.exe"]`, `["jarsigner"]`, `["jarsigner.exe"]`, `["java"]`, `["java.exe"]`, `["javac"]`, `["javac.exe"]`, `["javadoc"]`, `["javadoc.exe"]`, `["javap"]`, `["javap.exe"]`, `["javaw"]`, `["javaw.exe"]`, `["jcmd"]`, `["jcmd.exe"]`, `["jconsole"]`, `["jconsole.exe"]`, `["jdb"]`, `["jdb.exe"]`, `["jdeprscan"]`, `["jdeprscan.exe"]`, `["jdeps"]`, `["jdeps.exe"]`, `["jfr"]`, `["jfr.exe"]`, `["jhsdb"]`, `["jhsdb.exe"]`, `["jimage"]`, `["jimage.exe"]`, `["jinfo"]`, `["jinfo.exe"]`, `["jlink"]`, `["jlink.exe"]`, `["jmap"]`, `["jmap.exe"]`, `["jmod"]`, `["jmod.exe"]`, `["jnativescan"]`, `["jnativescan.exe"]`, `["jpackage"]`, `["jpackage.exe"]`, `["jps"]`, `["jps.exe"]`, `["jrunscript"]`, `["jrunscript.exe"]`, `["jshell"]`, `["jshell.exe"]`, `["jstack"]`, `["jstack.exe"]`, `["jstat"]`, `["jstat.exe"]`, `["jstatd"]`, `["jstatd.exe"]`, `["jwebserver"]`, `["jwebserver.exe"]`, `["keytool"]`, `["keytool.exe"]`, `["mvn"]`, `["mvn.bat"]`, `["mvn.cmd"]`, `["mvn.exe"]`, `["mvnd"]`, `["mvnd.bat"]`, `["mvnd.cmd"]`, `["mvnd.exe"]`, `["mvnw"]`, `["mvnw.bat"]`, `["mvnw.cmd"]`, `["rmiregistry"]`, `["rmiregistry.exe"]`, `["serialver"]`, `["serialver.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Prefixes use literal basenames and existing reviewed `~/` executable paths.
Absolute paths and project-relative launcher paths retain their existing host
approval behavior. Command execution still follows the pack's policy, including
its reviews, refusals and any separate execution-trust settings.

Requires Shield `>=0.85.0, <1.0.0` with the declared capabilities.
See [0.1.0](../0.1.0/README.md) for the complete tool policy.

Regenerate with `npm run build:pack -- java`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/cli-prefix-coverage.test.mjs`.
