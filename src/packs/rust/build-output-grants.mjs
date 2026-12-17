// Rust 0.2.15: running a Cargo build output still asks, and the Ask now tells
// the agent how to offer one bounded session grant for a batch of such runs
// (issue #104). The decision can't become Allow: executable location checks
// support only Ask and Deny, and a pack must not trust every build output.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, conversionText, writeRelease} from '../shared/build-format-2.mjs';
import {format2CaseFiles, format2Pack} from '../shared/pack-format-2.mjs';

export const version = '0.2.15';
export const previous = packDirectory('rust', '0.2.14');
export const candidate = packDirectory('rust', version);

export const guidance = {message: 'For repeated runs of this build, offer the user one session grant with session_grant_propose. '
  + 'List each exact command, cleanup included, with its literal arguments and the project as cwd. '
  + 'Explicit-access projects use rule_add changes and pin assignments such as a data root with command_environment; '
  + 'a rebuild at this path stays covered. Legacy projects use scope with executable_blake3, for commands without assignments.'};

export async function rustOutputGrantsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const rules = pack.rules.filter(rule => rule.id === 'project-build-output');
  if (rules.length !== 1 || rules[0].decision !== 'ask' || rules[0].guidance) throw Error('project-build-output changed');
  rules[0].guidance = guidance;
  // Pack format 2 for Shield 0.87.0: each rule keeps its Recommended decision.
  return format2Pack(pack);
}

/** The retained fixtures, in format 2. */
export const caseFiles = async () => format2CaseFiles(await caseDocuments(previous));

const environment = {
  RUST_MIN_STACK: {exact: '16777216'},
  TESTRUN_DATA_ROOT: {exact: '/tmp/acme-qa'},
};
const grantRule = (id, values) => ({
  id, decision: 'allow',
  conditions: {
    domain: 'argv',
    executable: '/workspace/acme/packages/testrun/target/debug/testrun',
    arguments: {kind: 'exact', values},
    cwd: {exact: {root: 'project'}},
  },
  requirements: {command_environment: environment},
  on_unmet: {decision: 'ask'},
});
/** The guide's example proposal. Tests run its rules through Shield. */
export const exampleGrant = {
  duration_seconds: 7200,
  reason: 'Run the Acme QA suite on one device, then clean up.',
  changes: [
    grantRule('qa-suite', ['--json', 'suite', 'run', '--root', '/tmp/acme-project', '--report-dir', '/tmp/acme-report']),
    grantRule('qa-disconnect', ['--json', 'disconnect', '--target', 'device:ACME']),
    grantRule('qa-manager-stop', ['--json', 'manager', 'stop']),
  ].map(rule => ({kind: 'rule_add', rule})),
};

export const guide = pack => `# Rust permissions ${version}

${conversionText(pack)}
Running a Cargo build output, such as \`target/debug/acme\`, still asks. The Ask
now tells the agent to offer one session grant when it will run the same build
several times, for example for a QA suite and its cleanup. The
user reviews the whole batch once, and the grant ends with the conversation or
when it expires. No decision changes from 0.2.14.

## Grant a batch of QA runs

In a project with explicit access policy, the agent calls
\`session_grant_propose\` with one rule for each exact command:

\`\`\`json
${JSON.stringify(exampleGrant, null, 2)}
\`\`\`

After the user accepts, those three commands run without another prompt, with
or without \`env\` in front. Another binary, target, argument, folder or data
root still asks.

The grant names the binary by its path, not its contents, so a rebuild at that
path stays covered until the grant ends. Keep \`duration_seconds\` short and
revoke the grant when the batch is done.

In a project with legacy policy, the agent uses \`scope\` instead and adds
\`executable_blake3\` to each command, which needs Shield 0.86.0 or later. A
rebuilt binary then asks again. This form covers only commands without
environment assignments, so the commands above, which set \`TESTRUN_DATA_ROOT\`,
still ask each time.

See [0.2.14](../0.2.14/README.md) for the complete tool policy.

Regenerate with \`npm run build:pack -- rust\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-output-grants.test.mjs\`.
`;

export async function build() {
  const pack = await rustOutputGrantsPack();
  await writeRelease(candidate, previous, {pack, cases: await caseFiles(), guide: guide(pack)});
}

if (isMain(import.meta.url)) await build();
