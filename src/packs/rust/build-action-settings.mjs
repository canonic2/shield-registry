// Rust 0.3.0: let settings decide whether installing Cargo tools and publishing
// crates ask, and allow `cargo clean`, whose target folder is already checked.
// Cargo's fallback asks, so each default needs its own Allow.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('rust', '0.2.15');
export const version = '0.3.0';
export const directory = packDirectory('rust', version);
export const settings = pickSettings('tool_installs', 'package_publishing');

// Cargo directly, through `+TOOLCHAIN` and `rustup run`, and each again for
// the executables a project names in its settings.
const families = operation => ['', 'toolchain-', 'rustup-run-', 'local-', 'local-toolchain-', 'local-rustup-run-']
  .flatMap(prefix => ['', '-target-file'].map(suffix => `${prefix}cargo-${operation}${suffix}`));
const installs = families('install');
const cleans = families('clean');
const dryRuns = families('publish-dry');
const publishId = id => id.replace('publish-dry', 'publish');

export const changedRules = [...installs, ...cleans];
export const changedGates = [];
export const addedRules = [...installs.map(id => `${id}-allowed`), ...dryRuns.map(publishId)];
export const addedGates = [];

const withoutDryRun = ({require_all: required, ...grammar}) => {
  const rest = required.filter(name => name !== '--dry-run');
  return {...grammar, ...(rest.length ? {require_all: rest} : {})};
};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  Object.assign(pack.settings, settings);
  const {rules} = pack;
  const added = [];
  for (const id of installs) added.push({...structuredClone(findEntry(rules, id)), id: `${id}-allowed`,
    when: allows('tool_installs'), decision: 'allow', reason: 'Install Cargo tools for this user account.'});
  for (const id of dryRuns) {
    const rule = structuredClone(findEntry(rules, id));
    rule.conditions.arguments = withoutDryRun(rule.conditions.arguments);
    rule.requirements.argument_paths.grammar = withoutDryRun(rule.requirements.argument_paths.grammar);
    added.push({...rule, id: publishId(id), when: allows('package_publishing'), decision: 'allow',
      reason: 'Publish the crate to the default registry.',
      on_unmet: {decision: 'ask', message: 'Publish a crate inside the approved folders.'}});
  }
  for (const id of cleans) Object.assign(findEntry(rules, id),
    {decision: 'allow', reason: 'Delete build output in the project\'s target directory.'});
  reviewWhen(rules, 'tool_installs', installs);
  rules.push(...added);
  return pack;
}

/** The command index with the new rules beside the ones they came from. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) {
    const own = new Set(command.rule_ids);
    command.rule_ids.push(...installs.filter(id => own.has(id)).map(id => `${id}-allowed`),
      ...dryRuns.filter(id => own.has(id)).map(publishId));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# Rust permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Two settings decide whether common Cargo actions ask. Each is \`allow\` by
default; choose \`ask\` to review every request, as 0.2.15 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`tool_installs\` | \`cargo install\` from the default registry or a project folder | \`--git\`, \`--index\`, \`--registry\`, \`--config\`, and \`cargo uninstall\` |
| \`package_publishing\` | \`cargo publish\` | \`--registry\`, \`--index\`, \`--token\`, a crate outside the approved folders, \`cargo yank\` |

They also cover \`cargo +TOOLCHAIN\` and \`rustup run TOOLCHAIN cargo\`, and have
the same names in the Go, Node and Python packs. Installing a crate runs its
build script. A published version can be yanked but not replaced.

\`cargo clean\` no longer asks, since its target folder must already be inside
the approved write folders. Outside them it is refused, as before.

Everything else carries forward from [0.2.15](../0.2.15/README.md).

Regenerate with \`npm run build:pack -- rust\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
