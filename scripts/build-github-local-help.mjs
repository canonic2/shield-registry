import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { githubCases0116 } from './build-github-graphql-cases.mjs';
import { destination0116 as previous, githubGuide0116, githubPack0116 } from './build-github-graphql-pack.mjs';
import { splitCaseFiles } from './fixture-files.mjs';
import { githubLocalHelpCases } from './github-local-help-cases.mjs';
import { githubRepositoryCaseCases } from './github-repository-case-cases.mjs';
import { githubPrReadyCases } from './github-pr-ready-cases.mjs';

export const version = '0.11.7';
export const destination = new URL(`../packs/canonic/github/${version}/`, import.meta.url);
const helpFlag = { one_of: ['--help', '-h'] };
const only = (...prefix) => ({ kind: 'sequence', prefix, rest: { kind: 'none' } });

export function githubLocalHelpPack() {
  const pack = githubPack0116();
  pack.version = version;
  pack.description += ' Local help for issue edit and api needs no repository. Codex host access for tracker reads.';
  pack.capabilities.push('agent-outputs-v1');
  for (const [id, resource, command] of [
    ['issue-pr-list', ['issue', 'pr'], 'list'],
    ['issue-pr-view', ['issue', 'pr'], 'view'],
    ['read-options', 'label', 'list'],
  ]) {
    const rule = pack.rules.find(item => item.id === id);
    rule.agents = { codex: { prefixes: [['gh', resource, command]] } };
  }
  const gate = id => pack.preconditions.find(item => item.id === id);
  gate('cli-repository').on_unmet.message =
    'Shield matches -R/--repo against the GitHub repository setting case-sensitively. Copy the exact OWNER/REPO spelling from that setting, including letter case, then retry.';
  const scope = gate('cli-scope');
  const issueEdit = only('issue', 'edit', helpFlag);
  const api = only('api', helpFlag);
  const helpTopics = [only('help', 'issue', 'edit'), only('help', 'api')];
  for (const [id, args] of [
    ['issue-edit-help', issueEdit], ['api-help', api],
    ['help-topic-issue-edit', helpTopics[0]], ['help-topic-api', helpTopics[1]],
  ]) {
    pack.rules.push({ id, conditions: { ...scope.conditions, arguments: args },
      decision: { loose: 'allow', recommended: 'allow', strict: 'allow' },
      reason: 'Print local GitHub CLI usage.' });
  }

  // The general scope gate is at its alternative limit. Route help through
  // the existing transport branch and check the exact topic in its own gate.
  const transports = scope.requires_any.find(({ arguments: args }) =>
    args?.kind === 'prefix' && args.values[0]?.one_of?.includes('search'));
  transports.arguments.values[0].one_of.push('help');
  const local = scope.requires_any.find(({ arguments: args }) =>
    args?.kind === 'sequence' && args.prefix[0]?.one_of?.includes('--version'));
  local.arguments.prefix[0].one_of = local.arguments.prefix[0].one_of.filter(word => word !== 'help');
  pack.preconditions.splice(pack.preconditions.indexOf(scope) + 1, 0, {
    id: 'cli-help-scope', when: scope.when,
    conditions: { ...scope.conditions, arguments: { kind: 'prefix', values: ['help'] } },
    requires_any: [only('help'), ...helpTopics].map(arguments_ => ({ arguments: arguments_ })),
    on_unmet: scope.on_unmet,
  });
  gate('cli-repository-required').requires_any.push({ arguments: issueEdit });
  for (const id of ['cli-graphql-scope', 'cli-api-scope']) gate(id).requires_any.push({ arguments: api });

  // Share the general prefix slot while checking the exact operation separately.
  const view = scope.requires_any.find(({ arguments: args }) =>
    args?.kind === 'prefix' && args.values[1]?.one_of?.includes('checks'));
  const [resources, actions] = view.arguments.values;
  actions.one_of.push('ready');
  const repoOptions = ['-R', '--repo'];
  const repo = repoOptions.map(name => ({ name, match: { var: 'repository' } }));
  const change = pack.rules.find(rule => rule.id === 'issue-pr-change');
  const ready = { kind: 'options', prefix: ['pr', 'ready'],
    leading: { flags: [], values: repo, interleaved: true },
    flags: ['--undo'], values: repo, operands: change.conditions.arguments.operands,
    require_any: repoOptions };
  pack.preconditions.push({
    id: 'cli-pr-ready-scope', when: scope.when,
    conditions: { ...scope.conditions, arguments: {
      ...view.arguments, values: [resources, 'ready'],
    } },
    requires_any: [{ arguments: ready }],
    on_unmet: { decision: 'deny',
      message: 'For gh pr ready, pass one numeric pull request ID and name a listed repository with -R or --repo. Use --undo to convert the pull request to a draft.' },
  });
  pack.rules.push({
    id: 'pr-ready', conditions: { ...change.conditions, arguments: ready },
    decision: change.decision,
    reason: 'Mark a numbered pull request ready for review or convert it to draft in a listed repository.',
  });
  return pack;
}

export async function githubLocalHelpGuide() {
  return (await githubGuide0116()).replace('Version 0.11.6', `Version ${version}`)
    .replace('Generate with `node scripts/build-github-graphql-pack.mjs` and\n`node scripts/build-github-graphql-cases.mjs`',
      'Generate with `node scripts/build-github-local-help.mjs`')
    .replace('scripts/github-graphql-pack.test.mjs', 'scripts/github-local-help.test.mjs')
    .replace('## Format read output', `## Change pull request readiness

Use \`gh pr ready 162 -R acme/app\` to mark a numbered draft ready for review
in a listed repository. Add \`--undo\` to convert it back to a draft.
Loose and Recommended allow both forms. Strict asks.

## Repository spelling

Use the exact letter case from the GitHub repository setting in \`-R\` and
\`--repo\`. Shield checks that spelling case-sensitively. If a remote URL uses
different capitalization, copy the spelling from the setting.

For a listed repository, \`gh api repos/OWNER/REPO/actions/jobs/JOB_ID/logs\`
downloads job logs through the existing plain GET permission. Explicit
\`-X GET\` also works.

## Local help

With repository scope enabled, \`gh issue edit --help\` and \`gh api --help\`
print usage without a repository or endpoint. The short \`-h\` flag and the
exact topic forms \`gh help issue edit\` and \`gh help api\` also work. Commands
with additional arguments are evaluated under the usual operation and scope rules.

## Codex host access for tracker reads

Shield publishes Codex prefixes for \`gh issue list\`, \`gh issue view\`,
\`gh pr list\`, and \`gh pr view\`. Loose and Recommended also publish a prefix
for \`gh label list\`. Put repository options after the subcommand, for example
\`gh issue view 23 -R acme/app\`. Codex can run these reads outside its sandbox
without a separate network approval. Shield still checks repository scope and
arguments, and can refuse forms that need approval (such as environment-reading
output expressions) when Codex would skip its prompt.

## Format read output`);
}

export function githubLocalHelpArtifacts() {
  const pack = githubLocalHelpPack();
  return [
    ['pack.yml', pack],
    ['commands.json', { schema_version: 1, commands: [{ name: 'gh',
      rule_ids: pack.rules.filter(rule => rule.conditions.domain === 'argv').map(rule => rule.id) }] }],
    ...splitCaseFiles({ schema_version: 1, cases: [
      ...githubCases0116(), ...githubLocalHelpCases(), ...githubRepositoryCaseCases(), ...githubPrReadyCases(),
    ] }),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const [name, document] of githubLocalHelpArtifacts())
    await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), await githubLocalHelpGuide());
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', destination));
}
