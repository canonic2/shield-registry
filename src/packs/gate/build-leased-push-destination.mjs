// Gate 0.4.1:
// - issue #178: check `destination_branch` when deciding which remote branch a
//   Gate MCP leased push targets, so omitting `branch` (or pushing HEAD or main
//   to a feature `destination_branch`) does not ask for `/branch`.
// - Gate 0.47.0: review `gate update` (downloads and replaces the installed
//   executable) while allowing `gate update --check` and built-in help.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases, settingCases} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('gate', '0.4.0');
export const version = '0.4.1';
export const directory = packDirectory('gate', version);

const protectedRef = String.raw`\+?(?:[^:]*:)?(?:(?:(?:refs/)?heads/)?(?:main|master)|HEAD|@)`;
const protectedOrEmpty = `|${protectedRef}`;
const protectedRefspecTarget = String.raw`\+?[^:]*:(?:(?:(?:refs/)?heads/)?(?:main|master)|HEAD|@)`;
const leasedCondition = {
  domain: 'mcp',
  server: 'gate',
  tool: 'push',
  fields: {'/force_with_lease': {text: {not: {exact: ''}}}},
};
const gateLeading = {flags: ['--json'], values: ['--project', '-C', '--config'], interleaved: true};
const updateCheckGrammar = {
  kind: 'options',
  leading: gateLeading,
  prefix: ['update'],
  flags: ['--check', '--json'],
  values: ['--project', '-C', '--config'],
  operands: false,
  require_any: ['--check'],
};
export const newCliRules = ['update-help', 'update-help-short', 'update-check'];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  // Move the branch check to a precondition that accepts either a named
  // non-protected destination_branch or a named non-protected branch.
  const leased = findEntry(pack.rules, 'mcp-push-force-with-lease');
  delete leased.requirements;
  delete leased.on_unmet;

  // Reject protected, ambiguous (HEAD/@) or empty destination_branch values
  // even when `branch` names a feature branch.
  const destination = findEntry(pack.rules, 'mcp-push-force-with-lease-destination');
  destination.conditions.fields['/destination_branch'] = {text: {regex: protectedOrEmpty}};
  const destinationBoundary = findEntry(pack.preconditions, 'mcp-push-force-with-lease-destination-project-boundary');
  destinationBoundary.conditions.fields['/destination_branch'] = {text: {regex: protectedOrEmpty}};

  pack.rules.push({
    id: 'mcp-push-force-with-lease-refspec',
    conditions: {
      ...structuredClone(leasedCondition),
      fields: {
        ...structuredClone(leasedCondition.fields),
        '/branch': {text: {regex: protectedRefspecTarget}},
      },
    },
    decision: 'ask',
    reason: 'Replace main, master or an unresolved remote branch with rewritten history.',
  });

  pack.preconditions.push({
    id: 'mcp-push-force-with-lease-target',
    conditions: structuredClone(leasedCondition),
    requires_any: [
      {fields: {'/destination_branch': {text: {not: {regex: protectedOrEmpty}}}}},
      {fields: {'/branch': {text: {not: {regex: protectedOrEmpty}}}}},
    ],
    on_unmet: {
      decision: 'ask',
      message: 'A leased push rewrites a remote branch: name a branch or destination_branch other than main or master, or approve this call.',
    },
  });

  // Gate 0.47.0: `gate update` downloads a release and replaces the installed
  // executable in place, so require review unless running `--check` or help.
  // A precondition overrides `unlisted` (Allow) so unknown options also ask.
  const executable = structuredClone(findEntry(pack.rules, 'version').conditions.executable);
  pack.rules.push(
    {
      id: 'update-help',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'exact', values: ['update', '--help']}},
      decision: 'allow',
      reason: 'Print built-in help for a command.',
    },
    {
      id: 'update-help-short',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'exact', values: ['update', '-h']}},
      decision: 'allow',
      reason: 'Print built-in help for a command.',
    },
    {
      id: 'update-check',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: structuredClone(updateCheckGrammar)},
      decision: 'allow',
      reason: 'Check whether a newer stable Gate release is available without changing the installation.',
    },
  );
  pack.preconditions.push({
    id: 'update-install',
    conditions: {
      domain: 'argv',
      executable,
      arguments: {kind: 'prefix', leading: structuredClone(gateLeading), values: ['update']},
    },
    requires_any: [
      {arguments: {kind: 'exact', values: ['update', '--help']}},
      {arguments: {kind: 'exact', values: ['update', '-h']}},
      {arguments: structuredClone(updateCheckGrammar)},
    ],
    on_unmet: {
      decision: 'ask',
      message: 'Download and replace the installed Gate executable.',
    },
  });

  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(command => command.name === 'gate').rule_ids.push(...newCliRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

const oid = '0123456789abcdef0123456789abcdef01234567';
const outside = '/outside/other';
const binding = {gate: {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'}, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};
const mcp = args => ({mcp: binding, input: {kind: 'mcp', server: 'gate', tool: 'push', arguments: args, original_input: {}}});
const lease = {repo: 'acme', remote: 'origin', force_with_lease: oid};

export const cases = settingCases('leased-destination', ['force_pushes'], {
  follows: [
    ['destination-only', mcp({...lease, destination_branch: 'feature-x'}), 'force_pushes'],
    ['destination-only-nested', mcp({...lease, destination_branch: 'feat/issue-178'}), 'force_pushes'],
    ['destination-from-head', mcp({...lease, branch: 'HEAD', destination_branch: 'feature-x'}), 'force_pushes'],
    ['destination-from-main', mcp({...lease, branch: 'main', destination_branch: 'feature-x'}), 'force_pushes'],
    ['branch-and-destination', mcp({...lease, branch: 'feature-x', destination_branch: 'review'}), 'force_pushes'],
    ['branch-only', mcp({...lease, branch: 'feature-x'}), 'force_pushes'],
  ],
  always: [
    ['destination-only-main', mcp({...lease, destination_branch: 'main'}), 'ask'],
    ['destination-only-master', mcp({...lease, destination_branch: 'master'}), 'ask'],
    ['destination-only-refs-main', mcp({...lease, destination_branch: 'refs/heads/main'}), 'ask'],
    ['destination-only-heads-master', mcp({...lease, destination_branch: 'heads/master'}), 'ask'],
    ['destination-only-head', mcp({...lease, destination_branch: 'HEAD'}), 'ask'],
    ['destination-only-at', mcp({...lease, destination_branch: '@'}), 'ask'],
    ['destination-only-empty', mcp({...lease, destination_branch: ''}), 'ask'],
    ['destination-only-malformed', mcp({...lease, destination_branch: 42}), 'ask'],
    ['destination-only-outside', mcp({...lease, destination_branch: 'feature-x', project: outside}), 'ask'],
    ['branch-and-destination-head', mcp({...lease, branch: 'feature-x', destination_branch: 'HEAD'}), 'ask'],
    ['branch-and-destination-empty', mcp({...lease, branch: 'feature-x', destination_branch: ''}), 'ask'],
    ['branch-and-destination-main', mcp({...lease, branch: 'feature-x', destination_branch: 'main'}), 'ask'],
    ['refspec-main-and-destination', mcp({...lease, branch: 'feature-x:main', destination_branch: 'feature-x'}), 'ask'],
    ['neither-branch-nor-destination', mcp(lease), 'ask'],
    ['empty-branch-only', mcp({...lease, branch: ''}), 'ask'],
  ],
});

export const updateCases = {
  schema_version: 2,
  cases: [
    {name: 'gate-update-install-asks', argv: ['gate', 'update'], expected: 'ask'},
    {name: 'gate-update-install-json-asks', argv: ['gate', 'update', '--json'], expected: 'ask'},
    {name: 'gate-update-install-leading-json-asks', argv: ['gate', '--json', 'update'], expected: 'ask'},
    {name: 'gate-update-install-leading-project-asks', argv: ['gate', '-C', '.', 'update'], expected: 'ask'},
    {name: 'gate-update-install-usr-local-asks', argv: ['/usr/local/bin/gate', 'update'], expected: 'ask'},
    {name: 'gate-update-install-outside-project-asks', argv: ['gate', '-C', outside, 'update'], expected: 'ask'},
    {name: 'gate-update-check-allows', argv: ['gate', 'update', '--check'], expected: 'allow'},
    {name: 'gate-update-check-json-allows', argv: ['gate', 'update', '--check', '--json'], expected: 'allow'},
    {name: 'gate-update-leading-json-check-allows', argv: ['gate', '--json', 'update', '--check'], expected: 'allow'},
    {name: 'gate-update-leading-project-check-allows', argv: ['gate', '-C', '.', 'update', '--check'], expected: 'allow'},
    {name: 'gate-update-usr-local-check-allows', argv: ['/usr/local/bin/gate', 'update', '--check'], expected: 'allow'},
    {name: 'gate-update-check-outside-project-asks', argv: ['gate', '-C', outside, 'update', '--check'], expected: 'ask'},
    {name: 'gate-update-help-allows', argv: ['gate', 'update', '--help'], expected: 'allow'},
    {name: 'gate-update-help-short-allows', argv: ['gate', 'update', '-h'], expected: 'allow'},
    {name: 'gate-help-update-allows', argv: ['gate', 'help', 'update'], expected: 'allow'},
    {name: 'gate-update-check-unknown-flag-asks', argv: ['gate', 'update', '--check', '--force'], expected: 'ask'},
    {name: 'gate-update-check-operand-asks', argv: ['gate', 'update', '--check', 'extra'], expected: 'ask'},
  ],
};

export const caseFiles = async () => [...await retainedCases(previous, []), cases, updateCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/gate ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

A Gate MCP \`push\` with \`force_with_lease\` now checks \`destination_branch\` as
well as \`branch\` when deciding which remote branch is rewritten. Naming a
feature branch in \`destination_branch\` without passing \`branch\` (or while
pushing \`HEAD\` or \`main\` onto that feature branch) now follows \`force_pushes\`
instead of asking for \`branch\`.

Protected and unresolved remote targets—\`main\`, \`master\`, \`heads/main\`,
\`refs/heads/main\`, \`HEAD\`, \`@\`, empty values, refspecs targeting those
branches, calls that name neither \`branch\` nor \`destination_branch\`, and calls
outside approved project roots—still ask with either value of \`force_pushes\`.

Reviewed against Gate 0.47.0: \`gate update\` asks before downloading and
replacing the installed Gate executable. \`gate update --check\` (with optional
\`--json\`, \`--project\`, \`-C\` or \`--config\`) and built-in help (\`--help\`, \`-h\`,
\`gate help update\`) are allowed; unknown options or operands on \`gate update\`
still ask.

${executablePrefixGuide(['gate'])}

Everything else carries forward from [0.4.0](../0.4.0/README.md).

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-leased-push-destination.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    guide: guide(),
    commands: await commandIndex(),
  });
}

if (isMain(import.meta.url)) await build();
