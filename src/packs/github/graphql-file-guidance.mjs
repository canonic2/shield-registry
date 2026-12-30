// GitHub 0.11.33 addition for issue #177: explain why `gh api graphql` with
// `--input` or `@file` asks and point to the inline `-f query='...'` form that
// Shield can verify.
import {findEntry} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';

export const graphqlFileRules = ['review-api-graphql-file', 'review-api-graphql-input'];

const guidance = {
  message: "Shield cannot check a GraphQL query read from a file (--input or @file). Pass the query inline with -f query='...' so Shield can verify it, or approve this request.",
  alternatives: [
    "gh api graphql -f query='query { ... }'",
    "gh api graphql -f query='mutation { ... }'",
  ],
};

export function addGraphqlFileGuidance(pack) {
  const executable = structuredClone(findEntry(pack.rules, 'review-api').conditions.executable);
  const endpoint = {one_of: ['graphql', '/graphql']};
  pack.rules.push(
    {
      id: 'review-api-graphql-file',
      decision: 'ask',
      reason: 'Shield cannot check a GraphQL query read from a file.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(executable),
        arguments: {
          kind: 'risk_tokens',
          prefix: ['api', endpoint],
          any_of: [
            '--input',
            regex('--input=(?s:.*)'),
            regex('(?:-F|--field=)?query=@(?s:.*)'),
            regex('(?:-F|--field=)[A-Za-z0-9_.-]+=@(?s:.*)'),
          ],
        },
      },
      guidance: structuredClone(guidance),
    },
    {
      id: 'review-api-graphql-input',
      decision: 'ask',
      reason: 'Shield cannot check a GraphQL query read from a file.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(executable),
        arguments: {
          kind: 'options',
          leading: {
            flags: ['--paginate', '--slurp', '--silent', '-i', '--include'],
            values: ['-X', '--method', '-H', '--header', '--hostname', '-R', '--repo'],
            interleaved: true,
          },
          prefix: ['api', endpoint],
          flags: [],
          values: ['--input'],
          operands: true,
          unknown_options: 'skip',
          require_all: ['--input'],
        },
      },
      guidance: structuredClone(guidance),
    },
  );
}

const inlineMutation = 'mutation { resolveReviewThread(input: {threadId: "PRRT_1"}) { thread { isResolved } } }';
const inlineMention = 'mutation($body: String!) { addComment(input: {subjectId: "IC_1", body: $body}) { commentEdge { node { id } } } }';

const rows = [
  ['input', ['graphql', '--input', 'resolve.json'], 'ask'],
  ['input-equals', ['graphql', '--input=resolve.json'], 'ask'],
  ['input-slash', ['/graphql', '--input', 'resolve.json'], 'ask'],
  ['input-leading-method', ['-X', 'POST', 'graphql', '--input', 'resolve.json'], 'ask'],
  ['query-file', ['graphql', '-F', 'query=@resolve.graphql'], 'ask'],
  ['query-file-long', ['graphql', '--field', 'query=@resolve.graphql'], 'ask'],
  ['query-file-attached', ['graphql', '-Fquery=@resolve.graphql'], 'ask'],
  ['field-file-attached', ['graphql', '--field=variables=@vars.json'], 'ask'],
  ['inline-mutation', ['graphql', '-f', `query=${inlineMutation}`], 'allow'],
  ['inline-raw-at-value', ['graphql', '-f', `query=${inlineMention}`, '-f', 'body=@alice please review'], 'allow'],
];

export const graphqlFileCases = rows.flatMap(([name, args, expected]) => [
  {name: `graphql-file-${name}`, argv: ['gh', 'api', ...args], expected},
  {name: `graphql-file-${name}-shell`, ...shell('gh api ' + args.map(arg => /[\s{}@="]/.test(arg) ? `'${arg}'` : arg).join(' ')), expected},
]);
