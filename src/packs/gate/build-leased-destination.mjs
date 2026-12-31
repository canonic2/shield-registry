// Gate 0.4.3 extends Gate 0.4.2 for leased pushes with an explicit destination:
// - CLI `gate push` with `--force-with-lease` and `--destination <branch>` now
//   allows omitting the local source branch or passing `HEAD`, following
//   `force_pushes`, while keeping protected, ambiguous, malformed, or unnamed
//   targets at Ask.
// - MCP `push` with `force_with_lease` now requires a non-empty `remote`,
//   rejects colons or whitespace in `destination_branch` (even when `branch`
//   is also provided), and preserves 0.4.1's handling of pushing `HEAD` or
//   `main` onto a named feature `destination_branch`.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, protectedBranch} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases} from './leased-destination-cases.mjs';

export const previous = packDirectory('gate', '0.4.2');
export const version = '0.4.3';
export const directory = packDirectory('gate', version);

const protectedRef = String.raw`\+?(?:[^:]*:)?(?:${protectedBranch}|HEAD|@)`;
const protectedOrEmpty = `|${protectedRef}`;
const reserved = String.raw`|\+?(?:${protectedBranch}|@)|.*:.*|.*\s.*`;
const destinationBad = String.raw`${reserved}|\+?HEAD`;
const destination = {not: {regex: destinationBad}};
const nonEmptyRemote = {text: {regex: String.raw`\S+`}};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  // CLI: allow `gate push ... REMOTE [HEAD|BRANCH] --destination DEST --force-with-lease OID`
  // while keeping two-operand positional leased pushes and tightening `--destination`.
  const cli = findEntry(pack.rules, 'push-force-with-lease');
  const positional = cli.requirements.arguments;
  positional.values.find(option => option.name === '--destination').match = structuredClone(destination);
  const explicit = structuredClone(positional);
  explicit.require_all = ['--destination'];
  explicit.operands = {min: 1, max: 2, match: {not: {regex: reserved}}};
  pack.preconditions.push({
    id: 'leased-push-target',
    conditions: structuredClone(cli.conditions),
    requires_any: [{arguments: positional}, {arguments: explicit}],
    on_unmet: {
      decision: 'ask',
      message: 'A leased push can rewrite remote history. Name the remote and a destination branch other than main or master, or request approval.',
    },
  });
  delete cli.requirements.arguments;
  cli.on_unmet.message = 'Choose a project inside the approved write folders and outside protected folders.';

  // MCP: require a non-empty remote and reject colons or whitespace in
  // `destination_branch` even when `branch` is also set.
  const destinationRule = findEntry(pack.rules, 'mcp-push-force-with-lease-destination');
  destinationRule.conditions.fields['/destination_branch'] = {text: {regex: destinationBad}};
  const destinationBoundary = findEntry(pack.preconditions, 'mcp-push-force-with-lease-destination-project-boundary');
  destinationBoundary.conditions.fields['/destination_branch'] = {text: {regex: destinationBad}};

  const target = findEntry(pack.preconditions, 'mcp-push-force-with-lease-target');
  target.requires_any = [
    {fields: {'/remote': structuredClone(nonEmptyRemote), '/destination_branch': {text: structuredClone(destination)}}},
    {fields: {'/remote': structuredClone(nonEmptyRemote), '/branch': {text: {not: {regex: protectedOrEmpty}}}}},
  ];
  target.on_unmet = {
    decision: 'ask',
    message: 'A leased push can rewrite remote history. Name the remote and a branch or destination_branch other than main or master, or request approval.',
  };

  return pack;
}

export const caseFiles = async () => [...await caseDocuments(previous), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/gate ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Gate 0.47.0.

## Leased pushes with an explicit destination

To push the checked-out branch to a different remote branch from the CLI, name
the remote and \`--destination\`. For example, \`gate push -r acme origin
--destination review --force-with-lease OID\` (or with \`HEAD\` as the source
branch) targets \`origin/review\`. These pushes follow \`force_pushes\`, which
defaults to \`allow\`. Choose \`ask\` to review them.

\`--destination\` and MCP \`destination_branch\` reject \`main\`, \`master\`, \`HEAD\`,
\`@\`, refspecs containing \`:\`, and empty or whitespace values (even when a
source branch is also named). MCP leased pushes also require a non-empty
\`remote\`, while keeping 0.4.1's handling of pushing \`HEAD\` or \`main\` onto a
named feature \`destination_branch\`.

${executablePrefixGuide(['gate'])}

Everything else carries forward from [0.4.2](../0.4.2/README.md).

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-leased-destination.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), guide: guide(),
});
