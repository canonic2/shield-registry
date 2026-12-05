import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';

export const version = '0.11.10';
export const previous = packDirectory('github', '0.11.9');
export const destination = packDirectory('github', version);
export const deleteLabelCasesFile = 'cases-6.json';

export async function githubDeleteLabelPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const scope = pack.preconditions.find(gate => gate.id === 'cli-api-scope');
  const admission = scope.requires_any.find(branch => branch.graphql?.operation === 'mutation').graphql;
  const mutationRules = pack.rules.filter(rule => rule.id.startsWith('graphql-mutation-'));
  for (const graphql of [admission, ...mutationRules.map(rule => rule.conditions.graphql)]) {
    if (graphql.root_fields.includes('deleteIssueComment')) graphql.root_fields.push('deleteLabel');
    // Mixed operations share a selection grammar and use the strictest matching rule.
    const { mutation, deletePayload } = graphql.selection.states;
    mutation.fields.deleteLabel = structuredClone(mutation.fields.deleteIssueComment);
    deletePayload.types.push('DeleteLabelPayload');
  }
  return pack;
}

export function githubDeleteLabelCases() {
  const deletion = 'deleteLabel(input:{id:"LA_x"}) { clientMutationId }';
  const requests = [
    ['delete-label', `mutation { ${deletion} }`, true],
    ['mixed-with-routine', `mutation { resolveReviewThread(input:{threadId:"PRRT_a"}) { thread { id } } ${deletion} }`, true],
    ['malformed', `mutation { ${deletion}`, false],
    ['missing-id', 'mutation { deleteLabel(input:{clientMutationId:"claim"}) { clientMutationId } }', false],
    ['extra-input', 'mutation { deleteLabel(input:{id:"LA_x", name:"claim"}) { clientMutationId } }', false],
    ['unlisted-payload-field', 'mutation { deleteLabel(input:{id:"LA_x"}) { label { id } } }', false],
    ['unlisted-mutation', 'mutation { deleteRepository(input:{id:"R_x"}) { clientMutationId } }', false],
    ['mixed-with-unlisted', `mutation { ${deletion} deleteRepository(input:{id:"R_x"}) { clientMutationId } }`, false],
  ];
  const settings = [
    ['unscoped', {}],
    ['scoped', { repository: ['acme/web'] }],
    ['scoped-ask', { repository: ['acme/web'], repository_writes: 'ask' }],
    ['scoped-profile', { repository: ['acme/web'], repository_writes: 'profile' }],
  ];
  return {
    schema_version: 1,
    cases: settings.flatMap(([mode, variables]) => ['loose', 'recommended', 'strict'].flatMap(profile =>
      requests.map(([name, query, admitted]) => ({
        name: `${mode}-${name}-${profile}`,
        profile,
        variables,
        argv: ['gh', 'api', 'graphql', '-f', `query=${query}`],
        expected: admitted ? (profile === 'strict' ? 'deny' : 'ask') : (mode === 'unscoped' ? 'ask' : 'deny'),
      })))),
  };
}

const guide = `# canonic/github ${version}

Requires Shield \`>=0.66.0, <1.0.0\`.

Admits the GitHub GraphQL \`deleteLabel\` mutation through \`gh api graphql\`.
It requires a label node ID in \`input.id\` and supports the \`clientMutationId\`
payload field. Deleting a label removes it from every issue and pull request
that uses it. Loose and Recommended ask for approval. Strict denies the request.

See [0.11.9](../0.11.9/README.md) for actionlint and
[0.11.7](../0.11.7/README.md) for other GitHub CLI and MCP permissions.

Generate with \`node scripts/build-github-delete-label.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-delete-label.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubDeleteLabelPack()) + '\n');
  await writeFile(new URL(deleteLabelCasesFile, destination), JSON.stringify(githubDeleteLabelCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
